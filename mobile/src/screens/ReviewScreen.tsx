import React, { useState } from 'react';
import { Alert, ScrollView, Text, View } from 'react-native';
import { supabase } from '../lib/supabase';
import { useStore } from '../state/store';
import { MEASUREMENT_FIELDS, MeasurementKey, Measurements } from '../shared/measurements';
import { Button, Field, H1, P, Screen } from '../components/ui';
import { C } from '../lib/theme';

export default function ReviewScreen({ navigation, route }: { navigation: any; route: any }) {
  const { ai, warnings, heightCm, set } = useStore();
  const manual = !!route.params?.manual || !ai;
  const [vals, setVals] = useState<Record<string, string>>(() => {
    const init: Record<string, string> = {};
    for (const f of MEASUREMENT_FIELDS) init[f.key] = ai ? String(ai[f.key]) : f.key === 'height' ? String(heightCm ?? '') : '';
    return init;
  });
  const [busy, setBusy] = useState(false);

  const num = (k: string) => parseFloat((vals[k] ?? '').replace(',', '.'));
  const problems = MEASUREMENT_FIELDS.filter((f) => !(num(f.key) >= f.min && num(f.key) <= f.max));
  const edited = (k: MeasurementKey) => !!ai && Math.abs(num(k) - ai[k]) > 0.01;

  async function save() {
    setBusy(true);
    try {
      const { data: u } = await supabase.auth.getUser();
      const row: Record<string, unknown> = {
        user_id: u.user!.id,
        edited_fields: manual ? MEASUREMENT_FIELDS.map((f) => f.key) : MEASUREMENT_FIELDS.filter((f) => edited(f.key)).map((f) => f.key),
        source: manual ? 'manual' : 'ai',
      };
      const m = {} as Measurements;
      for (const f of MEASUREMENT_FIELDS) { m[f.key] = num(f.key); row[f.key] = num(f.key); }
      const { data, error } = await supabase.from('measurements').insert(row).select('id').single();
      if (error) throw error;
      set({ measurements: m, measurementId: data.id });
      navigation.navigate('Catalogue');
    } catch (e) {
      Alert.alert('Could not save', (e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ padding: 24 }} keyboardShouldPersistTaps="handled">
        <H1>{manual ? 'Enter your measurements' : 'Check your measurements'}</H1>
        <P muted>
          {manual
            ? 'Use a soft tape measure and write them in centimetres.'
            : 'These came from your photos. If you have a tape measure, compare a few and fix any that are off. Your edits are used exactly as you type them.'}
        </P>

        {warnings.length > 0 && (
          <View style={{ backgroundColor: '#FDECEA', padding: 12, borderRadius: 12, marginBottom: 14 }}>
            {warnings.map((w, i) => (
              <Text key={i} style={{ color: C.danger, marginBottom: 4 }}>• {w}</Text>
            ))}
            <Button kind="ghost" title="Retake photos" onPress={() => navigation.replace('Capture')} />
          </View>
        )}

        {MEASUREMENT_FIELDS.map((f) => (
          <Field
            key={f.key}
            label={f.label}
            suffix="cm"
            hint={f.hint}
            value={vals[f.key]}
            onChangeText={(t) => setVals((v) => ({ ...v, [f.key]: t }))}
            keyboardType="decimal-pad"
            edited={edited(f.key)}
          />
        ))}

        {problems.length > 0 && (
          <Text style={{ color: C.danger, marginBottom: 8 }}>
            Please check: {problems.map((p) => p.label).join(', ')} (expected {problems[0].min}–{problems[0].max} cm for {problems[0].label}).
          </Text>
        )}
        <Button title="Save and choose a dress" onPress={save} loading={busy} disabled={problems.length > 0} />
      </ScrollView>
    </Screen>
  );
}
