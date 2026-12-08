import React, { useCallback, useEffect, useState } from 'react';
import { FlatList, Text, View } from 'react-native';
import { supabase } from '../lib/supabase';
import type { OrderRow } from '../lib/types';
import { formatMoney } from '../shared/pricing';
import { Screen } from '../components/ui';
import { C } from '../lib/theme';

const STEPS = ['new', 'cutting', 'sewing', 'shipped'] as const;
const LABEL: Record<string, string> = { new: 'Received', cutting: 'Cutting', sewing: 'Sewing', shipped: 'Shipped' };

export default function OrdersScreen() {
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setRefreshing(true);
    const { data } = await supabase
      .from('orders')
      .select('id, order_no, status, design_snapshot, fabric_snapshot, price_cents, currency, created_at')
      .neq('status', 'pending_payment')
      .order('created_at', { ascending: false });
    setOrders((data ?? []) as OrderRow[]);
    setRefreshing(false);
  }, []);
  useEffect(() => { load(); }, [load]);

  return (
    <Screen>
      <FlatList
        data={orders}
        keyExtractor={(o) => o.id}
        refreshing={refreshing}
        onRefresh={load}
        contentContainerStyle={{ padding: 16 }}
        ListEmptyComponent={<Text style={{ color: C.muted, padding: 24 }}>No orders yet.</Text>}
        renderItem={({ item: o }) => {
          const idx = STEPS.indexOf(o.status as (typeof STEPS)[number]);
          return (
            <View style={{ backgroundColor: C.card, borderRadius: 14, padding: 14, marginBottom: 12, borderWidth: 1, borderColor: C.line }}>
              <Text style={{ fontWeight: '700', color: C.ink }}>#{o.order_no} · {o.design_snapshot.name}</Text>
              <Text style={{ color: C.muted }}>{o.fabric_snapshot.name} · {formatMoney(o.price_cents, o.currency)}</Text>
              {o.status === 'cancelled' ? (
                <Text style={{ color: C.danger, marginTop: 8 }}>Cancelled</Text>
              ) : (
                <View style={{ flexDirection: 'row', marginTop: 10 }}>
                  {STEPS.map((s, i) => (
                    <View key={s} style={{ flex: 1, alignItems: 'center' }}>
                      <View style={{ height: 6, alignSelf: 'stretch', backgroundColor: i <= idx ? C.ok : C.line, marginHorizontal: 2, borderRadius: 3 }} />
                      <Text style={{ fontSize: 11, marginTop: 4, color: i <= idx ? C.ink : C.muted }}>{LABEL[s]}</Text>
                    </View>
                  ))}
                </View>
              )}
            </View>
          );
        }}
      />
    </Screen>
  );
}
