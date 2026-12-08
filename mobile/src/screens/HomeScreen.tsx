import React, { useEffect } from 'react';
import { ScrollView, View } from 'react-native';
import { supabase } from '../lib/supabase';
import { useStore } from '../state/store';
import { Button, H1, P, Screen } from '../components/ui';

export default function HomeScreen({ navigation }: { navigation: any }) {
  const { measurements, set } = useStore();

  useEffect(() => {
    (async () => {
      const { data } = await supabase.from('measurements').select('*').order('created_at', { ascending: false }).limit(1);
      const m = data?.[0];
      if (m) {
        set({
          measurementId: m.id,
          heightCm: Number(m.height),
          measurements: {
            height: +m.height, shoulder: +m.shoulder, bust: +m.bust, waist: +m.waist, hip: +m.hip,
            arm_length: +m.arm_length, back_length: +m.back_length, waist_to_knee: +m.waist_to_knee, waist_to_floor: +m.waist_to_floor,
          },
        });
      }
    })();
  }, [set]);

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ padding: 24 }}>
        <H1>{measurements ? 'Welcome back' : "Let's get your measurements"}</H1>
        <P muted>
          {measurements
            ? 'Your measurements are saved. Pick a dress, or scan again if your body has changed.'
            : 'It takes about 2 minutes: two photos, then you can check and adjust every number.'}
        </P>
        <View style={{ height: 12 }} />
        {measurements && <Button title="Choose a dress" onPress={() => navigation.navigate('Catalogue')} />}
        <Button
          kind={measurements ? 'ghost' : 'primary'}
          title={measurements ? 'Scan my body again' : 'Start body scan'}
          onPress={() => navigation.navigate('ScanIntro')}
        />
        <Button kind="ghost" title="My orders" onPress={() => navigation.navigate('Orders')} />
        <Button kind="ghost" title="Sign out" onPress={() => supabase.auth.signOut()} />
      </ScrollView>
    </Screen>
  );
}
