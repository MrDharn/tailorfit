import { create } from 'zustand';
import type { Measurements } from '../shared/measurements';
import type { DressOptions } from '../shared/pricing';
import type { Design, Fabric } from '../lib/types';
import { SKIN_TONES } from '../lib/theme';

interface State {
  heightCm: number | null;
  /** What the AI produced (kept so we can record which fields she edited). */
  ai: Measurements | null;
  warnings: string[];
  /** Saved measurements row. */
  measurements: Measurements | null;
  measurementId: string | null;
  skin: string;
  design: Design | null;
  fabric: Fabric | null;
  options: DressOptions;
  set: (p: Partial<Omit<State, 'set'>>) => void;
}

export const useStore = create<State>((set) => ({
  heightCm: null,
  ai: null,
  warnings: [],
  measurements: null,
  measurementId: null,
  skin: SKIN_TONES[2],
  design: null,
  fabric: null,
  options: { length: 'knee', sleeve: 'short', fit: 'regular' },
  set: (p) => set(p),
}));
