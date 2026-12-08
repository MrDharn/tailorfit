// Creates an order + Stripe PaymentIntent. The PRICE IS COMPUTED HERE from the database,
// never taken from the phone. The order stays 'pending_payment' (invisible to the designer)
// until stripe-webhook confirms payment.
import { createClient } from 'npm:@supabase/supabase-js@2';
import Stripe from 'npm:stripe@17';
import { corsHeaders, json } from '../_shared/cors.ts';
import { priceDress, type DressOptions } from '../_shared/pricing.ts';

const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY')!, { httpClient: Stripe.createFetchHttpClient() });
const CURRENCY = (Deno.env.get('CURRENCY') ?? 'usd').toLowerCase();

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const authHeader = req.headers.get('Authorization') ?? '';
    const url = Deno.env.get('SUPABASE_URL')!;
    const asUser = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: authHeader } } });
    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

    const { data: auth } = await asUser.auth.getUser();
    const user = auth.user;
    if (!user) return json({ error: 'Not signed in' }, 401);

    const { designId, fabricId, options, measurementId, shipping, notes } = (await req.json()) as {
      designId: string; fabricId: string; options: DressOptions; measurementId: string;
      shipping: Record<string, string>; notes?: string;
    };

    // RLS guarantees the measurement belongs to this customer
    const [{ data: design }, { data: fabric }, { data: m }, { data: profile }] = await Promise.all([
      asUser.from('designs').select('*').eq('id', designId).eq('active', true).single(),
      asUser.from('fabrics').select('*').eq('id', fabricId).eq('active', true).eq('in_stock', true).single(),
      asUser.from('measurements').select('*').eq('id', measurementId).single(),
      admin.from('profiles').select('*').eq('id', user.id).single(),
    ]);
    if (!design || !fabric || !m) return json({ error: 'Design, fabric or measurements not found' }, 400);

    // option validation against what the designer allows for this design
    if (!design.lengths.includes(options.length) || !design.sleeves.includes(options.sleeve) || !design.fits.includes(options.fit))
      return json({ error: 'That option is not available for this design' }, 400);
    if (design.fabric_ids.length && !design.fabric_ids.includes(fabric.id))
      return json({ error: 'That fabric is not available for this design' }, 400);
    for (const k of ['name', 'phone', 'line1', 'city', 'country']) {
      if (!shipping?.[k]?.trim()) return json({ error: `Missing shipping field: ${k}` }, 400);
    }

    const price = priceDress(design, fabric, options, m);
    if (price.total_cents < 50) return json({ error: 'Invalid price' }, 400);

    // Stripe customer (needed for the ephemeral key used by PaymentSheet)
    let customerId = profile?.stripe_customer_id as string | null;
    if (!customerId) {
      const c = await stripe.customers.create({ email: user.email, name: shipping.name, metadata: { user_id: user.id } });
      customerId = c.id;
      await admin.from('profiles').update({ stripe_customer_id: customerId }).eq('id', user.id);
    }
    const ephemeralKey = await stripe.ephemeralKeys.create({ customer: customerId }, { apiVersion: '2024-06-20' });

    const { data: order, error: orderErr } = await admin.from('orders').insert({
      user_id: user.id,
      design_id: design.id,
      fabric_id: fabric.id,
      design_snapshot: { id: design.id, name: design.name, silhouette: design.silhouette, neckline: design.neckline, image_url: design.image_url },
      fabric_snapshot: { id: fabric.id, name: fabric.name, color_hex: fabric.color_hex, image_url: fabric.image_url },
      options,
      measurements_snapshot: {
        height: m.height, shoulder: m.shoulder, bust: m.bust, waist: m.waist, hip: m.hip,
        arm_length: m.arm_length, back_length: m.back_length, waist_to_knee: m.waist_to_knee, waist_to_floor: m.waist_to_floor,
      },
      edited_fields: m.edited_fields,
      fabric_metres: price.metres,
      price_cents: price.total_cents,
      currency: CURRENCY,
      customer_name: shipping.name,
      customer_email: user.email,
      shipping,
      notes: notes ?? null,
    }).select('id, order_no').single();
    if (orderErr || !order) return json({ error: orderErr?.message ?? 'Could not create order' }, 500);

    const intent = await stripe.paymentIntents.create({
      amount: price.total_cents,
      currency: CURRENCY,
      customer: customerId,
      automatic_payment_methods: { enabled: true }, // includes Apple Pay / Google Pay in PaymentSheet
      metadata: { order_id: order.id, user_id: user.id },
      description: `Order #${order.order_no} - ${design.name}`,
    });
    await admin.from('orders').update({ stripe_payment_intent_id: intent.id }).eq('id', order.id);

    return json({
      orderId: order.id,
      orderNo: order.order_no,
      priceCents: price.total_cents,
      currency: CURRENCY,
      paymentIntentClientSecret: intent.client_secret,
      ephemeralKeySecret: ephemeralKey.secret,
      customerId,
      publishableKey: Deno.env.get('STRIPE_PUBLISHABLE_KEY'),
    });
  } catch (e) {
    console.error(e);
    return json({ error: (e as Error).message }, 500);
  }
});
