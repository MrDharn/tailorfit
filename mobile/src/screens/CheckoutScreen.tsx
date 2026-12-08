import React, { useState } from 'react';
import { Alert, ScrollView, Text, View } from 'react-native';
import { useStripe } from '@stripe/stripe-react-native';
import { supabase } from '../lib/supabase';
import { useStore } from '../state/store';
import { Button, Field, H1, Screen } from '../components/ui';
import { formatMoney, priceDress } from '../shared/pricing';
import { C } from '../lib/theme';

const COUNTRY = process.env.EXPO_PUBLIC_MERCHANT_COUNTRY ?? 'US'; // country of YOUR Stripe account

export default function CheckoutScreen({ navigation }: { navigation: any }) {
  const { design, fabric, options, measurements, measurementId } = useStore();
  const { initPaymentSheet, presentPaymentSheet } = useStripe();
  const [f, setF] = useState({ name: '', phone: '', line1: '', line2: '', city: '', state: '', country: '' });
  const [busy, setBusy] = useState(false);
  const up = (k: keyof typeof f) => (t: string) => setF((x) => ({ ...x, [k]: t }));

  if (!design || !fabric || !measurements || !measurementId) return <Screen><Text style={{ padding: 24 }}>Nothing to check out yet.</Text></Screen>;
  const price = priceDress(design, fabric, options, measurements);
  const ready = f.name && f.phone && f.line1 && f.city && f.country;

  async function pay() {
    setBusy(true);
    try {
      const { data, error } = await supabase.functions.invoke('create-order', {
        body: { designId: design!.id, fabricId: fabric!.id, options, measurementId, shipping: f },
      });
      if (error) throw new Error((await (error as any).context?.json?.().catch(() => null))?.error ?? error.message);
      if (data?.error) throw new Error(data.error);

      const init = await initPaymentSheet({
        merchantDisplayName: 'TailorFit',
        customerId: data.customerId,
        customerEphemeralKeySecret: data.ephemeralKeySecret,
        paymentIntentClientSecret: data.paymentIntentClientSecret,
        applePay: { merchantCountryCode: COUNTRY },
        googlePay: { merchantCountryCode: COUNTRY, testEnv: __DEV__ },
        returnURL: 'tailorfit://stripe-redirect',
        defaultBillingDetails: { name: f.name, phone: f.phone },
      });
      if (init.error) throw new Error(init.error.message);

      const res = await presentPaymentSheet();
      if (res.error) {
        if (res.error.code !== 'Canceled') Alert.alert('Payment failed', res.error.message);
        return;
      }
      navigation.reset({ index: 0, routes: [{ name: 'Confirm', params: { orderNo: data.orderNo } }] });
    } catch (e) {
      Alert.alert('Could not start payment', (e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ padding: 20 }} keyboardShouldPersistTaps="handled">
        <H1>Delivery details</H1>
        <Field label="Full name" value={f.name} onChangeText={up('name')} autoCapitalize="words" />
        <Field label="Phone" value={f.phone} onChangeText={up('phone')} keyboardType="phone-pad" hint="For the courier and fitting questions" />
        <Field label="Address" value={f.line1} onChangeText={up('line1')} />
        <Field label="Apartment / landmark (optional)" value={f.line2} onChangeText={up('line2')} />
        <Field label="City" value={f.city} onChangeText={up('city')} />
        <Field label="State / region" value={f.state} onChangeText={up('state')} />
        <Field label="Country" value={f.country} onChangeText={up('country')} />

        <View style={{ backgroundColor: C.card, borderRadius: 14, padding: 14, borderWidth: 1, borderColor: C.line, marginVertical: 10 }}>
          <Text style={{ fontWeight: '700', color: C.ink }}>{design.name}</Text>
          <Text style={{ color: C.muted, textTransform: 'capitalize' }}>
            {options.length} · {options.sleeve} sleeve · {options.fit} fit · {fabric.name}
          </Text>
          <Text style={{ fontSize: 22, fontWeight: '800', color: C.ink, marginTop: 6 }}>{formatMoney(price.total_cents)}</Text>
          <Text style={{ fontSize: 12, color: C.muted }}>Made to your measurements, so custom orders can't be returned for size.</Text>
        </View>
        <Button title={`Pay ${formatMoney(price.total_cents)}`} onPress={pay} loading={busy} disabled={!ready} />
      </ScrollView>
    </Screen>
  );
}
