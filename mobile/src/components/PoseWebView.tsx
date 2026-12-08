/**
 * Runs Google MediaPipe Pose Landmarker (with segmentation mask) inside a hidden WebView,
 * ON THE PHONE. No AI is built here: we use the existing MediaPipe model.
 * Returns landmarks + per-row silhouette extents for shared/measurements.ts.
 *
 * MVP loads the MediaPipe WASM + model from CDN on first use (~30 MB, then cached by the WebView).
 * For production, bundle them as app assets (see docs/ROADMAP.md).
 */
import React, { forwardRef, useCallback, useImperativeHandle, useRef } from 'react';
import { View } from 'react-native';
import { WebView, WebViewMessageEvent } from 'react-native-webview';
import type { PoseResult } from '../shared/measurements';

export interface PoseHandle {
  analyse: (base64Jpeg: string) => Promise<PoseResult>;
}

const VISION = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
const MODEL =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_heavy/float16/1/pose_landmarker_heavy.task';

const HTML = `<!doctype html><html><body><script type="module">
import { PoseLandmarker, FilesetResolver } from "${VISION}/vision_bundle.mjs";
const post = (o) => window.ReactNativeWebView.postMessage(JSON.stringify(o));
let landmarker = null;
async function make(delegate) {
  const fileset = await FilesetResolver.forVisionTasks("${VISION}/wasm");
  return PoseLandmarker.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: "${MODEL}", delegate: delegate },
    runningMode: "IMAGE", numPoses: 1, outputSegmentationMasks: true
  });
}
try {
  try { landmarker = await make("GPU"); } catch (e) { landmarker = await make("CPU"); }
  post({ type: "ready" });
} catch (e) { post({ type: "fatal", message: String(e) }); }

window.analyse = async function (id, b64) {
  try {
    const img = new Image();
    img.src = "data:image/jpeg;base64," + b64;
    await img.decode();
    const res = landmarker.detect(img);
    if (!res.landmarks || !res.landmarks.length) { post({ type: "result", id: id, error: "We couldn't find a person in the photo." }); return; }
    const lm = res.landmarks[0].map(function (p) { return { x: p.x, y: p.y, v: p.visibility }; });
    const mask = res.segmentationMasks[0];
    const w = mask.width, h = mask.height, d = mask.getAsFloat32Array();
    const T = 0.5;
    let top = -1, bottom = -1;
    for (let y = 0; y < h; y++) {
      let any = false;
      for (let x = 0; x < w; x += 2) { if (d[y * w + x] > T) { any = true; break; } }
      if (any) { if (top < 0) top = y; bottom = y; }
    }
    // torso centre line: mid-shoulder (top) -> mid-hip (bottom), extended
    const sx = (lm[11].x + lm[12].x) / 2 * w, sy = (lm[11].y + lm[12].y) / 2 * h;
    const hx = (lm[23].x + lm[24].x) / 2 * w, hy = (lm[23].y + lm[24].y) / 2 * h;
    const rows = [];
    for (let y = 0; y < h; y++) {
      if (y < top || y > bottom) { rows.push([-1, -1]); continue; }
      const t = hy === sy ? 0 : Math.max(0, Math.min(1.6, (y - sy) / (hy - sy)));
      let cx = Math.round(sx + (hx - sx) * Math.min(t, 1));
      let found = d[y * w + cx] > T;
      for (let k = 1; !found && k < w * 0.12; k++) {
        if (cx + k < w && d[y * w + cx + k] > T) { cx = cx + k; found = true; }
        else if (cx - k >= 0 && d[y * w + cx - k] > T) { cx = cx - k; found = true; }
      }
      if (!found) { rows.push([-1, -1]); continue; }
      let l = cx, r = cx;
      while (l > 0 && d[y * w + l - 1] > T) l--;
      while (r < w - 1 && d[y * w + r + 1] > T) r++;
      rows.push([l, r]);
    }
    mask.close();
    post({ type: "result", id: id, result: { width: w, height: h, landmarks: lm, rows: rows, top: top, bottom: bottom } });
  } catch (e) { post({ type: "result", id: id, error: String(e) }); }
};
</script></body></html>`;

export const PoseWebView = forwardRef<PoseHandle>((_, ref) => {
  const web = useRef<WebView>(null);
  const readyResolvers = useRef<(() => void)[]>([]);
  const isReady = useRef(false);
  const failed = useRef<string | null>(null);
  const pending = useRef(new Map<number, { ok: (r: PoseResult) => void; err: (e: Error) => void }>());
  const nextId = useRef(1);

  const onMessage = useCallback((e: WebViewMessageEvent) => {
    const msg = JSON.parse(e.nativeEvent.data);
    if (msg.type === 'ready') {
      isReady.current = true;
      readyResolvers.current.splice(0).forEach((r) => r());
    } else if (msg.type === 'fatal') {
      failed.current = msg.message;
      readyResolvers.current.splice(0).forEach((r) => r());
    } else if (msg.type === 'result') {
      const p = pending.current.get(msg.id);
      pending.current.delete(msg.id);
      if (!p) return;
      if (msg.error) p.err(new Error(msg.error));
      else p.ok(msg.result as PoseResult);
    }
  }, []);

  useImperativeHandle(ref, () => ({
    analyse: async (b64: string) => {
      if (!isReady.current && !failed.current) await new Promise<void>((r) => readyResolvers.current.push(r));
      if (failed.current) throw new Error('The body-scan engine could not start. Check your internet connection and try again.');
      const id = nextId.current++;
      return new Promise<PoseResult>((ok, err) => {
        pending.current.set(id, { ok, err });
        web.current?.injectJavaScript(`window.analyse(${id}, ${JSON.stringify(b64)}); true;`);
      });
    },
  }));

  return (
    <View pointerEvents="none" style={{ position: 'absolute', width: 1, height: 1, opacity: 0 }}>
      <WebView
        ref={web}
        originWhitelist={['*']}
        source={{ html: HTML, baseUrl: 'https://localhost/' }}
        javaScriptEnabled
        onMessage={onMessage}
        mixedContentMode="always"
      />
    </View>
  );
});
