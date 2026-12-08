import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, TextInputProps, View, ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { C } from '../lib/theme';

export const Screen: React.FC<{ children: React.ReactNode; style?: ViewStyle }> = ({ children, style }) => (
  <SafeAreaView style={[{ flex: 1, backgroundColor: C.bg }, style]} edges={['bottom', 'left', 'right']}>
    {children}
  </SafeAreaView>
);

export const H1: React.FC<{ children: React.ReactNode }> = ({ children }) => <Text style={s.h1}>{children}</Text>;
export const P: React.FC<{ children: React.ReactNode; muted?: boolean }> = ({ children, muted }) => (
  <Text style={[s.p, muted && { color: C.muted }]}>{children}</Text>
);

export const Button: React.FC<{
  title: string;
  onPress: () => void;
  kind?: 'primary' | 'ghost';
  loading?: boolean;
  disabled?: boolean;
}> = ({ title, onPress, kind = 'primary', loading, disabled }) => (
  <Pressable
    accessibilityRole="button"
    onPress={onPress}
    disabled={disabled || loading}
    style={[s.btn, kind === 'ghost' && s.btnGhost, (disabled || loading) && { opacity: 0.5 }]}
  >
    {loading ? <ActivityIndicator color={kind === 'ghost' ? C.primary : '#fff'} /> : (
      <Text style={[s.btnText, kind === 'ghost' && { color: C.primary }]}>{title}</Text>
    )}
  </Pressable>
);

export const Field: React.FC<TextInputProps & { label: string; suffix?: string; hint?: string; edited?: boolean }> = ({
  label, suffix, hint, edited, style, ...rest
}) => (
  <View style={{ marginBottom: 14 }}>
    <Text style={s.label}>{label}{edited ? '  (edited)' : ''}</Text>
    <View style={s.inputRow}>
      <TextInput placeholderTextColor="#B5A8AD" style={[s.input, style]} {...rest} />
      {suffix ? <Text style={s.suffix}>{suffix}</Text> : null}
    </View>
    {hint ? <Text style={s.hint}>{hint}</Text> : null}
  </View>
);

export const Chip: React.FC<{ label: string; active: boolean; onPress: () => void }> = ({ label, active, onPress }) => (
  <Pressable onPress={onPress} style={[s.chip, active && s.chipActive]} accessibilityRole="button" accessibilityState={{ selected: active }}>
    <Text style={[s.chipText, active && { color: '#fff' }]}>{label}</Text>
  </Pressable>
);

const s = StyleSheet.create({
  h1: { fontSize: 26, fontWeight: '700', color: C.ink, marginBottom: 8 },
  p: { fontSize: 16, color: C.ink, lineHeight: 23, marginBottom: 10 },
  btn: { backgroundColor: C.primary, paddingVertical: 15, borderRadius: 14, alignItems: 'center', marginVertical: 6 },
  btnGhost: { backgroundColor: 'transparent', borderWidth: 1.5, borderColor: C.primary },
  btnText: { color: '#fff', fontSize: 17, fontWeight: '600' },
  label: { fontSize: 14, fontWeight: '600', color: C.ink, marginBottom: 6 },
  inputRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: C.card, borderRadius: 12, borderWidth: 1, borderColor: C.line },
  input: { flex: 1, paddingHorizontal: 14, paddingVertical: 12, fontSize: 17, color: C.ink },
  suffix: { paddingRight: 14, color: C.muted, fontSize: 16 },
  hint: { fontSize: 12, color: C.muted, marginTop: 4 },
  chip: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 22, borderWidth: 1.5, borderColor: C.primary, marginRight: 8, marginBottom: 8 },
  chipActive: { backgroundColor: C.primary },
  chipText: { color: C.primary, fontWeight: '600', textTransform: 'capitalize' },
});
