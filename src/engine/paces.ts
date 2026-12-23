/** Pace model: Daniels & Gilbert (1979) oxygen-cost equations, Riegel (1981) race equivalence. */
import { RACE_KM, type Profile, type SessionType } from './types';

export const KM_PER_MI = 1.609344;
const vo2 = (mPerMin: number) => -4.6 + 0.182258 * mPerMin + 0.000104 * mPerMin ** 2;
const share = (min: number) => 0.8 + 0.1894393 * Math.exp(-0.012778 * min) + 0.2989558 * Math.exp(-0.1932605 * min);
/** Fitness index from a race result. */
export const vdot = (km: number, sec: number) => vo2((km * 1000) / (sec / 60)) / share(sec / 60);
/** Velocity (m/min) that costs a given fraction of the fitness index. */
const velocity = (v: number) => (-0.182258 + Math.sqrt(0.182258 ** 2 + 4 * 0.000104 * (v + 4.6))) / (2 * 0.000104);
export const paceAt = (vd: number, frac: number) => (1000 / velocity(vd * frac)) * 60;
/** Race time (s) at a fitness index, by bisection. */
export function raceTime(vd: number, km: number): number {
  let lo = km * 120, hi = km * 1200;
  for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (vdot(km, mid) > vd) lo = mid; else hi = mid; }
  return (lo + hi) / 2;
}
export const riegel = (km1: number, sec1: number, km2: number, k = 1.06) => sec1 * (km2 / km1) ** k;

/** Race prediction as a range. Riegel holds up to the half marathon, but Vickers & Vertosick (2016) found it at
 *  least 10 minutes too fast at the marathon for half of recreational runners, so the slow end uses a larger
 *  exponent when weekly mileage is low. */
export function predict(km1: number, sec1: number, km2: number, weeklyKm = 0): { fast: number; likely: number; slow: number } {
  const base = riegel(km1, sec1, km2);
  if (km2 <= 22 || km2 <= km1) return { fast: base * 0.985, likely: base, slow: base * 1.04 };
  const k = weeklyKm >= 80 ? 1.07 : weeklyKm >= 60 ? 1.09 : weeklyKm >= 40 ? 1.12 : 1.15;
  const likely = riegel(km1, sec1, km2, k);
  return { fast: base, likely, slow: riegel(km1, sec1, km2, k + 0.03) };
}

export interface PaceModel { vdot: number; measured: boolean; basis: string;
  recovery: [number, number]; easy: [number, number]; long: [number, number]; mp: [number, number]; tempo: [number, number]; threshold: [number, number]; interval: [number, number]; stride: [number, number] }

const DEFAULT_VDOT = { starting: 28, building: 34, established: 41 };
/** Without a race result the paces are level-based estimates and the interface says so. */
export function paceModel(p: Pick<Profile, 'level' | 'assessment'>, best?: { km: number; sec: number; label: string }): PaceModel {
  const r = best ?? (p.assessment.recentRace ? { km: RACE_KM[p.assessment.recentRace.dist], sec: p.assessment.recentRace.sec, label: 'the race result you entered' } : undefined);
  const measured = !!r;
  const vd = r ? Math.min(80, Math.max(18, vdot(r.km, r.sec))) : DEFAULT_VDOT[p.level];
  const rng = (hi: number, lo: number): [number, number] => [Math.round(paceAt(vd, hi) / 5) * 5, Math.round(paceAt(vd, lo) / 5) * 5];
  return { vdot: vd, measured, basis: r ? `Based on ${r.label}` : 'Estimated from your level. Enter a race or test result for paces of your own.',
    recovery: rng(0.66, 0.57), easy: rng(0.72, 0.62), long: rng(0.74, 0.63), mp: rng(0.81, 0.77), tempo: rng(0.86, 0.82), threshold: rng(0.885, 0.86), interval: rng(0.99, 0.95), stride: rng(1.08, 1.02) };
}
export function paceFor(m: PaceModel, t: SessionType): [number, number] | undefined {
  switch (t) {
    case 'recovery': return m.recovery; case 'easy': case 'walkrun': return m.easy; case 'long': case 'progression': return m.long;
    case 'mp': return m.mp; case 'tempo': return m.tempo; case 'threshold': return m.threshold; case 'interval': case 'hills': return m.interval; case 'fartlek': return m.threshold;
    default: return undefined;
  }
}
export const mid = (p: [number, number]) => (p[0] + p[1]) / 2;

/** Zones by heart-rate reserve when resting HR is known (Karvonen), otherwise by share of maximum. */
export function hrZones(maxHr: number, rest?: number) {
  const z: [string, number, number][] = rest ? [['Recovery', 0.5, 0.6], ['Easy', 0.6, 0.72], ['Steady', 0.72, 0.8], ['Threshold', 0.8, 0.9], ['Interval', 0.9, 1]]
    : [['Recovery', 0.6, 0.7], ['Easy', 0.7, 0.79], ['Steady', 0.79, 0.86], ['Threshold', 0.86, 0.92], ['Interval', 0.92, 1]];
  const f = (x: number) => Math.round(rest ? rest + x * (maxHr - rest) : x * maxHr);
  return z.map(([name, a, b]) => ({ name, lo: f(a), hi: f(b) }));
}
/** Tanaka et al. (2001). Standard error is about 7–10 beats, so it is only ever shown as an estimate. */
export const estMaxHr = (age: number) => Math.round(208 - 0.7 * age);

export const fmtPace = (secPerKm: number, units: 'km' | 'mi' = 'km') => {
  if (!Number.isFinite(secPerKm) || secPerKm <= 0) return '–';
  const s = Math.round(units === 'mi' ? secPerKm * KM_PER_MI : secPerKm);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
export const fmtTime = (sec: number, forceHours = false) => {
  const s = Math.max(0, Math.round(sec)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  return h || forceHours ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`;
};
export const fmtDur = (min: number) => { const m = Math.round(min); return m < 60 ? `${m} min` : m % 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}` : `${m / 60} h`; };
/** Accepts 45, 45:30, 1:45:30. Two-part values read as mm:ss unless `hm`. */
export function parseTime(s: string, hm = false): number | undefined {
  const t = s.trim(); if (!/^\d{1,3}(:\d{1,2}){0,2}$/.test(t)) return undefined;
  const p = t.split(':').map(Number);
  if (p.slice(1).some(x => x > 59)) return undefined;
  if (p.length === 3) return p[0] * 3600 + p[1] * 60 + p[2];
  if (p.length === 2) return hm ? p[0] * 3600 + p[1] * 60 : p[0] * 60 + p[1];
  return p[0] * 60;
}
