import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { supabase } from '../lib/supabase';
import { useStore } from '../state/store';
import type { Fabric } from '../lib/types';
import { Avatar } from '../components/Avatar';
import { Button, Chip, Screen } from '../components/ui';
import { formatMoney, priceDress } from '../shared/pricing';
import { C, SKIN_TONES } from '../lib/theme';

const Label = ({ children }: { children: string }) => (
  <Text style={{ fontWeight: '700', color: C.ink, marginTop: 14, marginBottom: 8 }}>{children}</Text>
);

export default function StudioScreen({ navigation }: { navigation: any }) {
  const { design, measurements, options, fabric, skin, set } = useStore();
  const [fabrics, setFabrics] = useState<Fabric[] | null>(null);

  useEffect(() => {
    supabase.from('fabrics').select('*').eq('active', true).eq('in_stock', true).order('name')
      .then(({ data }) => {
        const all = (data ?? []) as Fabric[];
        const allowed = design!.fabric_ids.length ? all.filter((f) => design!.fabric_ids.includes(f.id)) : all;
        setFabrics(allowed);
        if (!useStore.getState().fabric && allowed[0]) set({ fabric: allowed[0] });
      });
  }, [design, set]);

  const price = useMemo(
    () => (design && fabric && measurements ? priceDress(design, fabric, options, measurements) : null),
    [design, fabric, measurements, options],
  );

  if (!design || !measurements) return <Screen><Text style={{ padding: 24 }}>Pick a design first.</Text></Screen>;
  if (!fabrics) return <Screen><ActivityIndicator style={{ marginTop: 40 }} color={C.primary} /></Screen>;

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 120 }}>
        <Text style={{ fontSize: 22, fontWeight: '700', color: C.ink }}>{design.name}</Text>
        <View style={{ alignItems: 'center', marginVertical: 8 }}>
          <Avatar m={measurements} design={design} options={options} fabricColor={fabric?.color_hex ?? '#888'} skin={skin} size={400} />
          <Text style={{ fontSize: 11, color: C.muted }}>Drawn from your measurements. Your real dress is cut to them exactly.</Text>
        </View>

        <View style={{ flexDirection: 'row', justifyContent: 'center', marginBottom: 4 }}>
          {SKIN_TONES.map((t) => (
            <Pressable key={t} onPress={() => set({ skin: t })} accessibilityLabel="Skin tone"
              style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: t, marginHorizontal: 5, borderWidth: skin === t ? 3 : 1, borderColor: skin === t ? C.primary : C.line }} />
          ))}
        </View>

        <Label>Length</Label>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {design.lengths.map((l) => <Chip key={l} label={l} active={options.length === l} onPress={() => set({ options: { ...options, length: l } })} />)}
        </View>
        <Label>Sleeve</Label>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {design.sleeves.map((l) => <Chip key={l} label={l} active={options.sleeve === l} onPress={() => set({ options: { ...options, sleeve: l } })} />)}
        </View>
        <Label>Fit</Label>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {design.fits.map((l) => <Chip key={l} label={l} active={options.fit === l} onPress={() => set({ options: { ...options, fit: l } })} />)}
        </View>

        <Label>Fabric</Label>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          {fabrics.map((f) => (
            <Pressable key={f.id} onPress={() => set({ fabric: f })} style={{ alignItems: 'center', marginRight: 14, width: 84 }}>
              <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: f.color_hex, borderWidth: fabric?.id === f.id ? 3 : 1, borderColor: fabric?.id === f.id ? C.primary : C.line }} />
              <Text numberOfLines={2} style={{ fontSize: 11, textAlign: 'center', marginTop: 4, color: C.ink }}>{f.name}</Text>
              <Text style={{ fontSize: 11, color: C.muted }}>{formatMoney(f.price_per_metre_cents)}/m</Text>
            </Pressable>
          ))}
        </ScrollView>

        {price && (
          <View style={{ marginTop: 18, backgroundColor: C.card, borderRadius: 14, padding: 14, borderWidth: 1, borderColor: C.line }}>
            {price.lines.map((l) => (
              <View key={l.label} style={{ flexDirection: 'row', justifyContent: 'space-between', marginVertical: 2 }}>
                <Text style={{ color: C.muted, textTransform: 'capitalize' }}>{l.label}</Text>
                <Text style={{ color: C.ink }}>{formatMoney(l.cents)}</Text>
              </View>
            ))}
          </View>
        )}
      </ScrollView>

      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: 16, backgroundColor: C.bg, borderTopWidth: 1, borderColor: C.line }}>
        <Text style={{ fontSize: 13, color: C.muted }}>Total</Text>
        <Text style={{ fontSize: 24, fontWeight: '800', color: C.ink }}>{price ? formatMoney(price.total_cents) : '…'}</Text>
        <Button title="Continue to checkout" disabled={!price} onPress={() => navigation.navigate('Checkout')} />
      </View>
    </Screen>
  );
}
