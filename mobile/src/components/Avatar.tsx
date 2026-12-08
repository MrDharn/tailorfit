/**
 * 2D body avatar drawn from HER measurements (not a stock model), with the chosen dress
 * drawn on top. Front view, illustrative: widths come from girth / 2.7 (average body
 * depth-to-width ratio); lengths come straight from her measurements.
 */
import React from 'react';
import Svg, { Path, Circle, Line } from 'react-native-svg';
import type { Measurements } from '../shared/measurements';
import type { DressOptions } from '../shared/pricing';
import type { Design } from '../lib/types';

type P = [number, number];
const W = 300;
const VH = 600;

/** Catmull-Rom -> cubic bezier through points. */
function smooth(pts: P[]): string {
  if (pts.length < 2) return '';
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] ?? p2;
    const c1: P = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2: P = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${c1[0]},${c1[1]} ${c2[0]},${c2[1]} ${p2[0]},${p2[1]}`;
  }
  return d;
}
const mirror = (pts: P[]): P[] => pts.map(([x, y]) => [W - x, y] as P).reverse();

/** Closed shape from the left-side outline (top -> bottom) mirrored to the right. */
function closed(left: P[]): string {
  const right = mirror(left);
  const l = smooth(left);
  const r = smooth(right).replace(/^M[^C]*/, '');
  return `${l} L${right[0][0]},${right[0][1]} ${r} Z`;
}

export const Avatar: React.FC<{
  m: Measurements;
  design: Pick<Design, 'silhouette' | 'neckline'>;
  options: DressOptions;
  fabricColor: string;
  skin: string;
  size?: number;
}> = ({ m, design, options, fabricColor, skin, size = 420 }) => {
  const S = 540 / m.height; // px per cm
  const cx = W / 2;
  const top = 30;
  const Y = (cmFromTop: number) => top + cmFromTop * S;
  const hw = (girth: number, ease = 0) => ((girth + ease) / 2.7 / 2) * S; // half width px

  // vertical landmarks (cm from top of head)
  const waistC = m.height - m.waist_to_floor;
  const shoulderC = waistC - (m.back_length - 3);
  const bustC = shoulderC + (waistC - shoulderC) * 0.38;
  const hipC = waistC + 20;
  const kneeC = waistC + m.waist_to_knee;
  const floorC = m.height;
  const neckC = shoulderC - 4;

  const ease = { fitted: 0, regular: 4, relaxed: 10 }[options.fit];
  const shoulderHalf = (m.shoulder / 2) * S;
  const bustH = hw(m.bust);
  const waistH = hw(m.waist);
  const hipH = hw(m.hip);

  // ---- body -----------------------------------------------------------------
  const body: P[] = [
    [cx - 9 * S * 0.6, Y(neckC)],
    [cx - shoulderHalf, Y(shoulderC)],
    [cx - bustH, Y(bustC)],
    [cx - waistH, Y(waistC)],
    [cx - hipH, Y(hipC)],
    [cx - hipH * 0.78, Y(hipC + (kneeC - hipC) * 0.45)],
    [cx - hipH * 0.5, Y(kneeC)],
    [cx - hipH * 0.34, Y(floorC - 6)],
    [cx - hipH * 0.3, Y(floorC)],
  ];

  // arms hang ~12 degrees away from the body
  const ang = (12 * Math.PI) / 180;
  const armLenPx = m.arm_length * S;
  const sP: P = [cx - shoulderHalf, Y(shoulderC) + 4];
  const wrist: P = [sP[0] - Math.sin(ang) * armLenPx, sP[1] + Math.cos(ang) * armLenPx];
  const along = (t: number): P => [sP[0] + (wrist[0] - sP[0]) * t, sP[1] + (wrist[1] - sP[1]) * t];

  // ---- dress ----------------------------------------------------------------
  const lowerHem = {
    mini: waistC + m.waist_to_knee * 0.62,
    knee: kneeC,
    midi: kneeC + (floorC - kneeC) * 0.45,
    maxi: floorC - 3,
  }[options.length];
  const hemY = Y(lowerHem);
  const dB = hw(m.bust, ease), dW = hw(m.waist, ease * 0.6), dH = hw(m.hip, ease);
  const neckDip = { round: 8, v: 17, square: 9, boat: 3 }[design.neckline];
  const neckHalf = { round: 8, v: 9, square: 11, boat: shoulderHalf / S - 4 }[design.neckline] * S;

  let hemHalf = dH;
  let kneeHalf = dH;
  switch (design.silhouette) {
    case 'sheath': hemHalf = dH * 0.9; kneeHalf = dH * 0.95; break;
    case 'mermaid': kneeHalf = dH * 0.9; hemHalf = dH * (1.35 + (options.fit === 'relaxed' ? 0.1 : 0)); break;
    case 'wrap': hemHalf = dH * 1.55; kneeHalf = dH * 1.25; break;
    case 'empire': hemHalf = dH * 1.5; kneeHalf = dH * 1.2; break;
    default: hemHalf = dH * 1.65; kneeHalf = dH * 1.3; // aline
  }
  const frac = (y: number) => (y - Y(hipC)) / Math.max(1, hemY - Y(hipC));
  const halfAt = (y: number) => (design.silhouette === 'mermaid'
    ? (frac(y) < 0.55 ? dH - (dH - kneeHalf) * (frac(y) / 0.55) : kneeHalf + (hemHalf - kneeHalf) * ((frac(y) - 0.55) / 0.45))
    : dH + (hemHalf - dH) * Math.max(0, frac(y)));
  const midY = Y(hipC) + (hemY - Y(hipC)) * 0.5;
  const waistSeam = design.silhouette === 'empire' ? Y(bustC) + 10 : Y(waistC);
  const dressLeft: P[] = [
    [cx - neckHalf, Y(shoulderC) + 1],
    [cx - shoulderHalf + 4, Y(shoulderC) + 3],
    [cx - dB, Y(bustC)],
    [cx - (design.silhouette === 'empire' ? dB * 0.95 : dW), waistSeam],
    [cx - dH, Y(hipC)],
    [cx - halfAt(midY), midY],
    [cx - hemHalf, hemY],
  ];
  // neckline traced from the RIGHT neck point back to the LEFT one (the path then closes)
  const ny = Y(shoulderC) + 1;
  const neckBack = design.neckline === 'v'
    ? `L${cx},${Y(shoulderC) + neckDip * S} L${cx - neckHalf},${ny}`
    : design.neckline === 'square'
      ? `L${cx + neckHalf},${Y(shoulderC) + neckDip * S} L${cx - neckHalf},${Y(shoulderC) + neckDip * S} L${cx - neckHalf},${ny}`
      : `Q${cx},${Y(shoulderC) + neckDip * S * 2} ${cx - neckHalf},${ny}`;

  const dress = (() => {
    const right = mirror(dressLeft);
    const l = smooth(dressLeft);
    const r = smooth(right).replace(/^M[^C]*/, '');
    return `${l} L${right[0][0]},${right[0][1]} ${r} ${neckBack} Z`;
  })();

  const sleeveT = { sleeveless: 0, short: 0.38, elbow: 0.52, long: 1 }[options.sleeve];
  const sleeveW = ({ fitted: 10, regular: 12.5, relaxed: 16 }[options.fit]) * S;

  return (
    <Svg width={size * (W / VH)} height={size} viewBox={`0 0 ${W} ${VH}`}>
      {/* arms */}
      {[1, -1].map((side) => {
        const mx = (p: P): P => (side === 1 ? p : [W - p[0], p[1]]);
        const a = mx(sP), w = mx(wrist);
        return <Line key={side} x1={a[0]} y1={a[1]} x2={w[0]} y2={w[1]} stroke={skin} strokeWidth={9 * S} strokeLinecap="round" />;
      })}
      {/* head + neck */}
      <Circle cx={cx} cy={Y(m.height / 15)} r={(m.height / 15) * S * 0.95} fill={skin} />
      <Line x1={cx} y1={Y(m.height / 8)} x2={cx} y2={Y(shoulderC)} stroke={skin} strokeWidth={9 * S} />
      {/* body */}
      <Path d={closed(body)} fill={skin} />
      {/* sleeves */}
      {sleeveT > 0 && [1, -1].map((side) => {
        const mx = (p: P): P => (side === 1 ? p : [W - p[0], p[1]]);
        const a = mx(sP), e = mx(along(sleeveT));
        return <Line key={`sl${side}`} x1={a[0]} y1={a[1]} x2={e[0]} y2={e[1]} stroke={fabricColor} strokeWidth={sleeveW} strokeLinecap="butt" />;
      })}
      {/* dress */}
      <Path d={dress} fill={fabricColor} stroke="rgba(0,0,0,0.18)" strokeWidth={1} />
      {design.silhouette === 'wrap' && (
        <Line x1={cx} y1={Y(shoulderC) + neckDip * S} x2={cx + dW * 0.8} y2={Y(waistC)} stroke="rgba(0,0,0,0.25)" strokeWidth={1.5} />
      )}
    </Svg>
  );
};
