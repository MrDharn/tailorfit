/**
 * Body measurements from two photos (front + side).
 *
 * Input comes from MediaPipe Pose Landmarker (33 landmarks + segmentation mask),
 * run inside the WebView on the phone. This file is pure math so it can be unit
 * tested without a phone. All outputs are in centimetres.
 *
 * Method (standard "silhouette + ellipse" approach):
 *  1. Scale: the customer types her height; silhouette top->bottom in pixels gives cm/px.
 *  2. Levels: bust, waist and hip are located along the shoulder->hip line using the
 *     silhouette (widest/deepest/narrowest rows), not fixed fractions.
 *  3. Girth: width (front photo) and depth (side photo) at that level form an ellipse;
 *     its perimeter is the circumference. CALIBRATION multiplies each girth so that
 *     results can be tuned against real tape measurements (see docs/ROADMAP.md).
 */

export interface Pt {
  x: number; // normalised 0..1
  y: number; // normalised 0..1
  v?: number; // visibility 0..1
}

export interface PoseResult {
  width: number; // image/mask width in px
  height: number; // image/mask height in px
  landmarks: Pt[]; // 33 MediaPipe landmarks
  /** Per mask row: [left,right] px of the body run that contains the torso centre line, or [-1,-1]. */
  rows: [number, number][];
  top: number; // first mask row containing the person
  bottom: number; // last mask row containing the person
}

export interface Measurements {
  height: number;
  shoulder: number;
  bust: number;
  waist: number;
  hip: number;
  arm_length: number;
  back_length: number; // nape to waist
  waist_to_knee: number;
  waist_to_floor: number;
}

export type MeasurementKey = keyof Measurements;

export const MEASUREMENT_FIELDS: {
  key: MeasurementKey;
  label: string;
  hint: string;
  min: number;
  max: number;
}[] = [
  { key: 'height', label: 'Height', hint: 'Floor to top of head', min: 120, max: 220 },
  { key: 'shoulder', label: 'Shoulder width', hint: 'Across the back, shoulder point to shoulder point', min: 28, max: 60 },
  { key: 'bust', label: 'Bust', hint: 'Around the fullest part of your bust', min: 70, max: 190 },
  { key: 'waist', label: 'Waist', hint: 'Around your natural waist (narrowest part)', min: 55, max: 180 },
  { key: 'hip', label: 'Hip', hint: 'Around the fullest part of your hips', min: 75, max: 200 },
  { key: 'arm_length', label: 'Arm length', hint: 'Shoulder point to wrist, arm slightly bent', min: 40, max: 80 },
  { key: 'back_length', label: 'Nape to waist', hint: 'Base of neck down your back to your waist', min: 30, max: 55 },
  { key: 'waist_to_knee', label: 'Waist to knee', hint: 'Waist to the middle of your knee', min: 45, max: 80 },
  { key: 'waist_to_floor', label: 'Waist to floor', hint: 'Waist straight down to the floor', min: 85, max: 130 },
];

/** Tune these from real tape-measure validation. 1 / 0 = no correction. */
export interface Calibration {
  bustK: number;
  waistK: number;
  hipK: number;
  shoulderOffsetCm: number;
  napeOffsetCm: number;
}
export const DEFAULT_CALIBRATION: Calibration = {
  bustK: 1,
  waistK: 1,
  hipK: 1,
  shoulderOffsetCm: 0,
  napeOffsetCm: 3,
};

export const LM = {
  nose: 0,
  lSh: 11,
  rSh: 12,
  lEl: 13,
  rEl: 14,
  lWr: 15,
  rWr: 16,
  lHip: 23,
  rHip: 24,
  lKnee: 25,
  rKnee: 26,
} as const;

/** Ramanujan's approximation of an ellipse perimeter. a,b = semi-axes. */
export function ellipsePerimeter(a: number, b: number): number {
  const h = ((a - b) / (a + b)) ** 2;
  return Math.PI * (a + b) * (1 + (3 * h) / (10 + Math.sqrt(4 - 3 * h)));
}

const round05 = (n: number) => Math.round(n * 2) / 2;
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

function px(p: Pt, r: PoseResult) {
  return { x: p.x * r.width, y: p.y * r.height };
}
const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

/** Smoothed body-run width (px) around row y. */
function widthAt(r: PoseResult, y: number): number {
  const ws: number[] = [];
  for (let k = -2; k <= 2; k++) {
    const row = r.rows[Math.round(y) + k];
    if (row && row[0] >= 0 && row[1] > row[0]) ws.push(row[1] - row[0]);
  }
  return ws.length ? mean(ws) : 0;
}

interface Levels {
  shY: number;
  torso: number;
  cm: number; // cm per px
}
function levels(r: PoseResult, heightCm: number): Levels {
  const sh = mean([r.landmarks[LM.lSh].y, r.landmarks[LM.rSh].y]) * r.height;
  const hip = mean([r.landmarks[LM.lHip].y, r.landmarks[LM.rHip].y]) * r.height;
  return { shY: sh, torso: hip - sh, cm: heightCm / Math.max(1, r.bottom - r.top) };
}

function argBest(from: number, to: number, f: (x: number) => number, mode: 'max' | 'min') {
  let best = from;
  let bestV = f(from);
  for (let x = from; x <= to + 1e-9; x += 0.01) {
    const v = f(x);
    if ((mode === 'max' && v > bestV) || (mode === 'min' && v < bestV)) {
      best = x;
      bestV = v;
    }
  }
  return best;
}

export interface MeasureOutput {
  measurements: Measurements;
  warnings: string[];
}

export function computeMeasurements(
  front: PoseResult,
  side: PoseResult,
  heightCm: number,
  cal: Calibration = DEFAULT_CALIBRATION,
): MeasureOutput {
  const warnings: string[] = [];
  const F = levels(front, heightCm);
  const S = levels(side, heightCm);

  // ---- quality checks -------------------------------------------------------
  const need: [number, string][] = [
    [LM.lSh, 'shoulders'],
    [LM.rSh, 'shoulders'],
    [LM.lHip, 'hips'],
    [LM.rHip, 'hips'],
    [LM.lKnee, 'knees'],
  ];
  const seen = new Set<string>();
  for (const [i, name] of need) {
    if ((front.landmarks[i]?.v ?? 1) < 0.5 && !seen.has(name)) {
      seen.add(name);
      warnings.push(`We couldn't see your ${name} clearly in the front photo. Please retake it in better light.`);
    }
  }
  for (const [r, label] of [[front, 'front'], [side, 'side']] as [PoseResult, string][]) {
    const frac = (r.bottom - r.top) / r.height;
    if (frac < 0.6) warnings.push(`Step closer: your whole body should fill most of the ${label} photo.`);
    if (frac > 0.97 || r.top <= 1 || r.bottom >= r.height - 2)
      warnings.push(`Step back: your head or feet are cut off in the ${label} photo.`);
  }
  const tilt = Math.abs(front.landmarks[LM.lSh].y - front.landmarks[LM.rSh].y) * front.height / Math.max(1, front.bottom - front.top);
  if (tilt > 0.03) warnings.push('Stand straight and face the camera in the front photo (shoulders look tilted).');
  const frontShoulderPx = Math.abs(front.landmarks[LM.lSh].x - front.landmarks[LM.rSh].x) * front.width;
  const sideShoulderPx = Math.abs(side.landmarks[LM.lSh].x - side.landmarks[LM.rSh].x) * side.width;
  if (sideShoulderPx > 0.45 * frontShoulderPx) warnings.push('Turn fully sideways in the side photo.');

  // ---- levels along shoulder -> hip-joint line --------------------------------
  const yF = (f: number) => F.shY + f * F.torso;
  const yS = (f: number) => S.shY + f * S.torso;
  const depthAt = (f: number) => widthAt(side, yS(f));
  const widthF = (f: number) => widthAt(front, yF(f));

  const fBust = argBest(0.15, 0.45, depthAt, 'max');
  const fWaist = argBest(0.5, 0.85, widthF, 'min');
  const fHip = argBest(0.95, 1.45, widthF, 'max');
  // glutes often peak at a slightly different height than hip width: take fullest depth near fHip
  const fHipDepth = argBest(Math.max(0.9, fHip - 0.1), fHip + 0.1, depthAt, 'max');

  const girth = (wPx: number, dPx: number, k: number) =>
    ellipsePerimeter((wPx * F.cm) / 2, (dPx * S.cm) / 2) * k;

  const bust = girth(widthF(fBust), depthAt(fBust), cal.bustK);
  const waist = girth(widthF(fWaist), depthAt(fWaist), cal.waistK);
  const hip = girth(widthF(fHip), depthAt(fHipDepth), cal.hipK);

  // ---- lengths ---------------------------------------------------------------
  const fl = front.landmarks;
  const shoulder = Math.abs(fl[LM.lSh].x - fl[LM.rSh].x) * front.width * F.cm + cal.shoulderOffsetCm;

  const armSide = (sh: number, el: number, wr: number) =>
    (dist(px(fl[sh], front), px(fl[el], front)) + dist(px(fl[el], front), px(fl[wr], front))) * F.cm;
  const lVis = Math.min(fl[LM.lWr].v ?? 1, fl[LM.lEl].v ?? 1);
  const rVis = Math.min(fl[LM.rWr].v ?? 1, fl[LM.rEl].v ?? 1);
  const lArm = armSide(LM.lSh, LM.lEl, LM.lWr);
  const rArm = armSide(LM.rSh, LM.rEl, LM.rWr);
  const arm_length = lVis > 0.5 && rVis > 0.5 ? (lArm + rArm) / 2 : lVis >= rVis ? lArm : rArm;
  if (Math.max(lVis, rVis) < 0.5) warnings.push("We couldn't see your arms. Hold them slightly away from your body.");

  const waistY = yF(fWaist);
  const kneeY = mean([fl[LM.lKnee].y, fl[LM.rKnee].y]) * front.height;
  const back_length = (waistY - F.shY) * F.cm + cal.napeOffsetCm;
  const waist_to_knee = (kneeY - waistY) * F.cm;
  const waist_to_floor = (front.bottom - waistY) * F.cm;

  const measurements: Measurements = {
    height: heightCm,
    shoulder: round05(shoulder),
    bust: round05(bust),
    waist: round05(waist),
    hip: round05(hip),
    arm_length: round05(arm_length),
    back_length: round05(back_length),
    waist_to_knee: round05(waist_to_knee),
    waist_to_floor: round05(waist_to_floor),
  };

  for (const f of MEASUREMENT_FIELDS) {
    const v = measurements[f.key];
    if (!(v >= f.min && v <= f.max)) {
      warnings.push(`${f.label} (${v} cm) looks unusual. Please check it or retake your photos.`);
    }
  }
  return { measurements, warnings };
}
