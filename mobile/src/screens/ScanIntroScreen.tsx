import React, { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useStore } from '../state/store';
import { Button, Field, H1, P, Screen } from '../components/ui';
import { C } from '../lib/theme';

const TIPS = [
  'Wear fitted clothes (leggings and a close-fitting top, or underwear). Loose clothes add centimetres.',
  'Prop your phone upright on a shelf or chair at about chest height, about 2.5 metres away.',
  'Stand in front of a plain wall in good light. Your whole body, head to feet, must be in the photo.',
  'Photo 1 (front): face the camera, arms about 30° away from your body, feet shoulder-width apart.',
  'Photo 2 (side): turn fully sideways, arms straight out in front of you at shoulder height.',
  'You get a 10-second timer for each photo.',
];

export default function ScanIntroScreen({ navigation }: { navigation: any }) {
  const { heightCm, set } = useStore();
  const [h, setH] = useState(heightCm ? String(heightCm) : '');
  const hv = parseFloat(h.replace(',', '.'));
  const valid = hv >= 120 && hv <= 220;

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ padding: 24 }} keyboardShouldPersistTaps="handled">
        <H1>Before we start</H1>
        <Field
          label="Your height"
          suffix="cm"
          value={h}
          onChangeText={setH}
          keyboardType="decimal-pad"
          hint="We use your height to work out all your measurements. Be exact: 1 cm off here shifts everything."
          placeholder="e.g. 168"
        />
        {TIPS.map((t, i) => (
          <View key={i} style={{ flexDirection: 'row', marginBottom: 8 }}>
            <Text style={{ color: C.accent, fontSize: 18, marginRight: 8 }}>•</Text>
            <Text style={{ flex: 1, color: C.ink, fontSize: 15, lineHeight: 21 }}>{t}</Text>
          </View>
        ))}
        <P muted>Privacy: your photos are checked on your phone, kept for at most 24 hours, then deleted. Only your measurements are saved.</P>
        <Button
          title="Open camera"
          disabled={!valid}
          onPress={() => {
            set({ heightCm: hv });
            navigation.navigate('Capture');
          }}
        />
        <Button
          kind="ghost"
          title="I'll type my own measurements"
          disabled={!valid}
          onPress={() => {
            set({ heightCm: hv, ai: null, warnings: [] });
            navigation.navigate('Review', { manual: true });
          }}
        />
      </ScrollView>
    </Screen>
  );
}
