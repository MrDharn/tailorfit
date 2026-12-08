import React, { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Image, Pressable, Text, View } from 'react-native';
import { supabase } from '../lib/supabase';
import { useStore } from '../state/store';
import type { Design } from '../lib/types';
import { formatMoney } from '../shared/pricing';
import { Screen } from '../components/ui';
import { C } from '../lib/theme';

export default function CatalogueScreen({ navigation }: { navigation: any }) {
  const [designs, setDesigns] = useState<Design[] | null>(null);
  const { set, options } = useStore();

  useEffect(() => {
    supabase.from('designs').select('*').eq('active', true).order('created_at', { ascending: false })
      .then(({ data }) => setDesigns((data ?? []) as Design[]));
  }, []);

  function pick(d: Design) {
    const first = <T,>(allowed: T[], prefer: T): T => (allowed.includes(prefer) ? prefer : allowed[0]);
    set({
      design: d,
      fabric: null,
      options: {
        length: first(d.lengths, options.length),
        sleeve: first(d.sleeves, options.sleeve),
        fit: first(d.fits, options.fit),
      },
    });
    navigation.navigate('Studio');
  }

  if (!designs) return <Screen><ActivityIndicator style={{ marginTop: 40 }} color={C.primary} /></Screen>;

  return (
    <Screen>
      <FlatList
        data={designs}
        keyExtractor={(d) => d.id}
        numColumns={2}
        contentContainerStyle={{ padding: 12 }}
        ListEmptyComponent={<Text style={{ padding: 24, color: C.muted }}>No designs yet. Check back soon.</Text>}
        renderItem={({ item }) => (
          <Pressable onPress={() => pick(item)} style={{ flex: 1, margin: 6, backgroundColor: C.card, borderRadius: 16, overflow: 'hidden', borderWidth: 1, borderColor: C.line }}>
            {item.image_url ? (
              <Image source={{ uri: item.image_url }} style={{ height: 190, width: '100%' }} />
            ) : (
              <View style={{ height: 190, backgroundColor: '#F2E6DC', alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: C.muted, textTransform: 'capitalize' }}>{item.silhouette}</Text>
              </View>
            )}
            <View style={{ padding: 10 }}>
              <Text style={{ fontWeight: '700', color: C.ink }}>{item.name}</Text>
              <Text style={{ color: C.muted, marginTop: 2 }}>from {formatMoney(item.base_price_cents)}</Text>
            </View>
          </Pressable>
        )}
      />
    </Screen>
  );
}
