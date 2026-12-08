import React, { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { supabase } from '../lib/supabase';
import { Button, Field, H1, P, Screen } from '../components/ui';

export default function AuthScreen() {
  const [mode, setMode] = useState<'in' | 'up'>('up');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    try {
      if (mode === 'up') {
        const { data, error } = await supabase.auth.signUp({ email: email.trim(), password, options: { data: { full_name: name.trim() } } });
        if (error) throw error;
        if (!data.session) Alert.alert('Check your email', 'Tap the link we sent you to confirm your account, then sign in.');
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
      }
    } catch (e) {
      Alert.alert('Oops', (e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: 24, paddingTop: 80 }} keyboardShouldPersistTaps="handled">
          <H1>Dresses made for your body</H1>
          <P muted>Take two photos, pick a design, and we sew it to your exact measurements.</P>
          <View style={{ height: 16 }} />
          {mode === 'up' && <Field label="Your name" value={name} onChangeText={setName} autoCapitalize="words" />}
          <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" />
          <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry />
          <Button title={mode === 'up' ? 'Create account' : 'Sign in'} onPress={submit} loading={busy} disabled={!email || password.length < 6} />
          <Button kind="ghost" title={mode === 'up' ? 'I already have an account' : 'Create a new account'} onPress={() => setMode(mode === 'up' ? 'in' : 'up')} />
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
