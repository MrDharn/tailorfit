// Stripe -> us. Marks the order as paid ('new') so it appears on the designer's dashboard.
// In Stripe: add endpoint https://<ref>.supabase.co/functions/v1/stripe-webhook
// for events payment_intent.succeeded and payment_intent.payment_failed.
import { createClient } from 'npm:@supabase/supabase-js@2';
import Stripe from 'npm:stripe@17';

const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY')!, { httpClient: Stripe.createFetchHttpClient() });
const cryptoProvider = Stripe.createSubtleCryptoProvider();

Deno.serve(async (req) => {
  const sig = req.headers.get('stripe-signature');
  const body = await req.text();
  let event: Stripe.Event;
  try {
    event = await stripe.webhooks.constructEventAsync(body, sig!, Deno.env.get('STRIPE_WEBHOOK_SECRET')!, undefined, cryptoProvider);
  } catch (e) {
    return new Response(`Bad signature: ${(e as Error).message}`, { status: 400 });
  }

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

  if (event.type === 'payment_intent.succeeded') {
    const pi = event.data.object as Stripe.PaymentIntent;
    // idempotent: only moves pending_payment -> new
    await admin.from('orders').update({ status: 'new' }).eq('stripe_payment_intent_id', pi.id).eq('status', 'pending_payment');
  }
  if (event.type === 'payment_intent.payment_failed' || event.type === 'payment_intent.canceled') {
    const pi = event.data.object as Stripe.PaymentIntent;
    await admin.from('orders').update({ status: 'cancelled' }).eq('stripe_payment_intent_id', pi.id).eq('status', 'pending_payment');
  }
  return new Response(JSON.stringify({ received: true }), { headers: { 'Content-Type': 'application/json' } });
});
