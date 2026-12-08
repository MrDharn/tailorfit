// Run: node --experimental-strip-types shared/measurements.test.mjs
// Builds a synthetic body with KNOWN girths and checks the algorithm recovers them.
import assert from 'node:assert/strict';
import { computeMeasurements, ellipsePerimeter } from './measurements.ts';
import { priceDress } from './pricing.ts';

const W = 800, H = 1000, PXCM = 5, CX = 400;
const TOP = 50, BOTTOM = 900, SH_Y = 200, HIP_Y = 450, TORSO = HIP_Y - SH_Y;

// control points along the torso: [fraction, width cm (front view), depth cm (side view)]
const CP = [[0, 40, 20], [0.3, 38, 26], [0.7, 30, 22], [1.2, 44, 30], [1.6, 36, 24]];
function profile(f, idx) {
  if (f <= CP[0][0]) return CP[0][idx];
  for (let i = 1; i < CP.length; i++) {
    if (f <= CP[i][0]) {
      const t = (f - CP[i - 1][0]) / (CP[i][0] - CP[i - 1][0]);
      return CP[i - 1][idx] + t * (CP[i][idx] - CP[i - 1][idx]);
    }
  }
  return 26;
}
function build(idx, shoulderCm) {
  const rows = [];
  for (let y = 0; y < H; y++) {
    if (y < TOP || y > BOTTOM) rows.push([-1, -1]);
    else {
      const f = (y - SH_Y) / TORSO;
      const wcm = y < SH_Y ? 20 : profile(f, idx);
      rows.push([Math.round(CX - (wcm * PXCM) / 2), Math.round(CX + (wcm * PXCM) / 2)]);
    }
  }
  const lm = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, v: 1 }));
  const half = (shoulderCm * PXCM) / 2;
  const set = (i, x, y) => (lm[i] = { x: x / W, y: y / H, v: 1 });
  set(11, CX - half, SH_Y); set(12, CX + half, SH_Y);
  set(13, CX - half - 55, 350); set(14, CX + half + 55, 350);
  set(15, CX - half - 95, 500); set(16, CX + half + 95, 500);
  set(23, CX - 60, HIP_Y); set(24, CX + 60, HIP_Y);
  set(25, CX - 50, 700); set(26, CX + 50, 700);
  return { width: W, height: H, landmarks: lm, rows, top: TOP, bottom: BOTTOM };
}

const front = build(1, 38);
const side = build(2, 0);
const { measurements: m, warnings } = computeMeasurements(front, side, 170);

const truth = {
  bust: ellipsePerimeter(19, 13),
  waist: ellipsePerimeter(15, 11),
  hip: ellipsePerimeter(22, 15),
};
console.log('measured', m);
console.log('truth   ', Object.fromEntries(Object.entries(truth).map(([k, v]) => [k, +v.toFixed(1)])));
console.log('warnings', warnings);

for (const k of ['bust', 'waist', 'hip']) {
  assert.ok(Math.abs(m[k] - truth[k]) <= 1.5, `${k}: ${m[k]} vs ${truth[k].toFixed(1)}`);
}
assert.ok(Math.abs(m.shoulder - 38) <= 1);
assert.ok(Math.abs(m.arm_length - 63) <= 1.5);
assert.ok(Math.abs(m.waist_to_floor - 105) <= 1.5);
assert.equal(warnings.length, 0);

// a cut-off photo must warn
const bad = { ...front, bottom: H - 1 };
assert.ok(computeMeasurements(bad, side, 170).warnings.length > 0);

// pricing: server and app share this; check a few invariants
const design = {
  base_price_cents: 8000,
  metres_by_length: { mini: 1.5, knee: 2, midi: 2.5, maxi: 3.2 },
  length_adjust_cents: { mini: 0, knee: 0, midi: 1000, maxi: 2500 },
  sleeve_adjust_cents: { sleeveless: 0, short: 500, elbow: 800, long: 1200 },
  fit_adjust_cents: { fitted: 1000, regular: 0, relaxed: 0 },
};
const fabric = { price_per_metre_cents: 1500 };
const body = { bust: 100, waist: 90, hip: 120 };
const a = priceDress(design, fabric, { length: 'knee', sleeve: 'short', fit: 'regular' }, body);
const b = priceDress(design, fabric, { length: 'maxi', sleeve: 'long', fit: 'regular' }, body);
assert.ok(b.total_cents > a.total_cents);
assert.equal(a.total_cents, a.lines.reduce((s, l) => s + l.cents, 0));
console.log('price knee/short/regular', a.total_cents, a.metres, 'm');
console.log('ALL OK');
