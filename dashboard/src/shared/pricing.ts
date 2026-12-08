/**
 * Pricing. Used by the app (live price) AND by the create-order edge function
 * (authoritative price). The server never trusts a price sent by the phone.
 *
 * price = design base (labour)
 *       + length / sleeve / fit adjustments
 *       + fabric metres needed x fabric price per metre
 * Metres grow with length, sleeves, relaxed fit and larger body girths.
 */

export type Length = 'mini' | 'knee' | 'midi' | 'maxi';
export type Sleeve = 'sleeveless' | 'short' | 'elbow' | 'long';
export type Fit = 'fitted' | 'regular' | 'relaxed';

export const LENGTHS: Length[] = ['mini', 'knee', 'midi', 'maxi'];
export const SLEEVES: Sleeve[] = ['sleeveless', 'short', 'elbow', 'long'];
export const FITS: Fit[] = ['fitted', 'regular', 'relaxed'];

export interface DressOptions {
  length: Length;
  sleeve: Sleeve;
  fit: Fit;
}

export interface DesignPricing {
  base_price_cents: number;
  metres_by_length: Record<Length, number>;
  length_adjust_cents: Record<Length, number>;
  sleeve_adjust_cents: Record<Sleeve, number>;
  fit_adjust_cents: Record<Fit, number>;
}

export interface FabricPricing {
  price_per_metre_cents: number;
}

export interface PriceLine {
  label: string;
  cents: number;
}

const SLEEVE_METRES: Record<Sleeve, number> = { sleeveless: 0, short: 0.15, elbow: 0.3, long: 0.5 };
const FIT_FACTOR: Record<Fit, number> = { fitted: 0.95, regular: 1, relaxed: 1.15 };

export function metresNeeded(
  d: DesignPricing,
  o: DressOptions,
  body: { bust: number; waist: number; hip: number },
): number {
  const maxGirth = Math.max(body.bust, body.waist, body.hip);
  const extraForSize = Math.max(0, maxGirth - 100) * 0.01; // +1m per 100cm over 100cm girth
  const raw = (d.metres_by_length[o.length] + SLEEVE_METRES[o.sleeve]) * FIT_FACTOR[o.fit] + extraForSize;
  return Math.ceil(raw * 20) / 20; // round up to 0.05 m
}

export function priceDress(
  d: DesignPricing,
  fabric: FabricPricing,
  o: DressOptions,
  body: { bust: number; waist: number; hip: number },
): { total_cents: number; metres: number; lines: PriceLine[] } {
  const metres = metresNeeded(d, o, body);
  const lines: PriceLine[] = [
    { label: 'Design & tailoring', cents: d.base_price_cents },
    { label: `Length: ${o.length}`, cents: d.length_adjust_cents[o.length] ?? 0 },
    { label: `Sleeve: ${o.sleeve}`, cents: d.sleeve_adjust_cents[o.sleeve] ?? 0 },
    { label: `Fit: ${o.fit}`, cents: d.fit_adjust_cents[o.fit] ?? 0 },
    { label: `Fabric (${metres} m)`, cents: Math.round(metres * fabric.price_per_metre_cents) },
  ].filter((l) => l.cents !== 0);
  return { total_cents: lines.reduce((s, l) => s + l.cents, 0), metres, lines };
}

export const formatMoney = (cents: number, currency = 'usd') =>
  new Intl.NumberFormat('en', { style: 'currency', currency: currency.toUpperCase() }).format(cents / 100);
