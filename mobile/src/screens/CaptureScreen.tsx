import React, { useEffect, useRef, useState } from 'react';
import { Alert, Image, StyleSheet, Text, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImageManipulator from 'expo-image-manipulator';
import * as FileSystem from 'expo-file-system';
import { decode } from 'base64-arraybuffer';
import Svg, { Ellipse, Line, Rect } from 'react-native-svg';
import { supabase } from '../lib/supabase';
import { useStore } from '../state/store';
import { computeMeasurements } from '../shared/measurements';
import { PoseHandle, PoseWebView } from '../components/PoseWebView';
import { Button, P, Screen } from '../components/ui';

interface Shot { uri: string; b64: string }
const COUNTDOWN = 10;

export default function CaptureScreen({ navigation }: { navigation: any }) {
  const { heightCm, set } = useStore();
  const cam = useRef<CameraView>(null);
  const pose = useRef<PoseHandle>(null);
  const [perm, askPerm] = useCameraPermissions();
  const [view, setView] = useState<'front' | 'side'>('front');
  const [facing, setFacing] = useState<'front' | 'back'>('front');
  const [shots, setShots] = useState<{ front?: Shot; side?: Shot }>({});
  const [count, setCount] = useState<number | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => () => { if (timer.current) clearInterval(timer.current); }, []);

  if (!perm) return <Screen><View /></Screen>;
  if (!perm.granted) {
    return (
      <Screen style={{ padding: 24, justifyContent: 'center' }}>
        <P>We need the camera to take your two body photos. They are deleted within 24 hours.</P>
        <Button title="Allow camera" onPress={askPerm} />
      </Screen>
    );
  }

  const current = shots[view];

  async function snap() {
    try {
      const pic = await cam.current!.takePictureAsync({ quality: 0.9 });
      const out = await ImageManipulator.manipulateAsync(pic.uri, [{ resize: { height: 1280 } }], {
        compress: 0.8, format: ImageManipulator.SaveFormat.JPEG, base64: true,
      });
      FileSystem.deleteAsync(pic.uri, { idempotent: true }).catch(() => {});
      setShots((s) => ({ ...s, [view]: { uri: out.uri, b64: out.base64! } }));
    } catch (e) {
      Alert.alert('Camera problem', (e as Error).message);
    }
  }

  function startTimer() {
    setCount(COUNTDOWN);
    let n = COUNTDOWN;
    timer.current = setInterval(() => {
      n -= 1;
      setCount(n);
      if (n <= 0) {
        if (timer.current) clearInterval(timer.current);
        setCount(null);
        snap();
      }
    }, 1000);
  }

  async function finish(front: Shot, side: Shot) {
    setBusy('Working out your measurements…');
    try {
      const [F, S] = await Promise.all([pose.current!.analyse(front.b64), pose.current!.analyse(side.b64)]);
      const { measurements, warnings } = computeMeasurements(F, S, heightCm!);
      set({ ai: measurements, warnings });
      await uploadScan(front, side).catch(() => {}); // best effort: photos are not needed to continue
      navigation.replace('Review', { manual: false });
    } catch (e) {
      Alert.alert('We could not read your photos', (e as Error).message, [
        { text: 'Retake', onPress: () => { setShots({}); setView('front'); } },
      ]);
    } finally {
      // remove the local copies no matter what
      FileSystem.deleteAsync(front.uri, { idempotent: true }).catch(() => {});
      FileSystem.deleteAsync(side.uri, { idempotent: true }).catch(() => {});
      setBusy(null);
    }
  }

  const prompt = view === 'front'
    ? 'FRONT: face the camera, arms about 30° away from your body'
    : 'SIDE: turn fully sideways, arms straight out in front of you';

  return (
    <Screen style={{ backgroundColor: '#000' }}>
      <PoseWebView ref={pose} />
      {current ? (
        <Image source={{ uri: current.uri }} style={StyleSheet.absoluteFill} resizeMode="contain" />
      ) : (
        <CameraView ref={cam} style={StyleSheet.absoluteFill} facing={facing} />
      )}

      {!current && (
        <Svg style={StyleSheet.absoluteFill} viewBox="0 0 100 200" preserveAspectRatio="xMidYMid slice" pointerEvents="none">
          <Rect x="0" y="0" width="100" height="200" fill="none" />
          <Ellipse cx="50" cy="26" rx="9" ry="11" stroke="#fff" strokeOpacity={0.7} strokeWidth="0.6" strokeDasharray="2,2" fill="none" />
          <Line x1="50" y1="37" x2="50" y2="120" stroke="#fff" strokeOpacity={0.5} strokeWidth="0.5" strokeDasharray="2,2" />
          <Line x1="10" y1="188" x2="90" y2="188" stroke="#fff" strokeOpacity={0.8} strokeWidth="0.8" />
          <Line x1="10" y1="12" x2="90" y2="12" stroke="#fff" strokeOpacity={0.8} strokeWidth="0.8" />
        </Svg>
      )}

      <View style={s.top}>
        <Text style={s.topText}>{current ? `Check your ${view} photo` : prompt}</Text>
        <Text style={s.topSub}>Photo {view === 'front' ? 1 : 2} of 2 · head and feet must be between the two lines</Text>
      </View>

      {count !== null && <Text style={s.count}>{count}</Text>}

      <View style={s.bottom}>
        {busy ? (
          <Text style={s.topText}>{busy}</Text>
        ) : current ? (
          <>
            <Button
              title={view === 'front' ? 'Looks good, next photo' : 'Looks good, get my measurements'}
              onPress={() => (view === 'front' ? setView('side') : finish(shots.front!, shots.side!))}
            />
            <Button kind="ghost" title="Retake" onPress={() => setShots((x) => ({ ...x, [view]: undefined }))} />
          </>
        ) : count === null ? (
          <>
            <Button title={`Start ${COUNTDOWN}-second timer`} onPress={startTimer} />
            <Button kind="ghost" title={facing === 'front' ? 'Use back camera' : 'Use front camera'} onPress={() => setFacing(facing === 'front' ? 'back' : 'front')} />
          </>
        ) : null}
      </View>
    </Screen>
  );
}

async function uploadScan(front: Shot, side: Shot) {
  const { data } = await supabase.auth.getUser();
  const user = data.user;
  if (!user) return;
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const base = `${user.id}/${id}`;
  const opts = { contentType: 'image/jpeg', upsert: false };
  const a = await supabase.storage.from('scans').upload(`${base}/front.jpg`, decode(front.b64), opts);
  const b = await supabase.storage.from('scans').upload(`${base}/side.jpg`, decode(side.b64), opts);
  if (a.error || b.error) return;
  // expires_at defaults to now() + 24h; the purge-scans function deletes the files
  await supabase.from('scans').insert({ user_id: user.id, front_path: `${base}/front.jpg`, side_path: `${base}/side.jpg` });
}

const s = StyleSheet.create({
  top: { position: 'absolute', top: 12, left: 12, right: 12, backgroundColor: 'rgba(0,0,0,0.55)', padding: 12, borderRadius: 12 },
  topText: { color: '#fff', fontSize: 16, fontWeight: '600', textAlign: 'center' },
  topSub: { color: '#ddd', fontSize: 12, textAlign: 'center', marginTop: 4 },
  count: { position: 'absolute', alignSelf: 'center', top: '40%', fontSize: 120, fontWeight: '800', color: '#fff', textShadowColor: '#000', textShadowRadius: 8 },
  bottom: { position: 'absolute', bottom: 24, left: 20, right: 20, backgroundColor: 'rgba(0,0,0,0.0)' },
});
