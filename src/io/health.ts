/**
 * Apple Health export reader. Works on a stream of text, so a multi-gigabyte export.xml never has to fit in memory.
 * Overlap rule: iPhone and Watch both count steps. Counts are placed in 15-minute slots per source and the larger source wins
 * in each slot, which avoids adding the same walk twice.
 */
import { localDate } from '../engine/dates';
import type { SessionType } from '../engine/types';
import { attrs } from './xml';

export interface HWorkout { type: SessionType; activity: string; start: number; end: number; tz: number; sec: number; km?: number; avgHr?: number; maxHr?: number; kcal?: number; elev?: number; steps?: number; indoor?: boolean; source: string; watch: boolean; route?: string; dup?: boolean }
export interface HDay { date: string; steps?: number; km?: number; sleepMin?: number; restHr?: number; hrv?: number; vo2?: number }
export interface HResult { workouts: HWorkout[]; days: HDay[]; sources: string[]; records: number; duplicates: number; bad: number; from?: string; to?: string }

const KIND: Record<string, SessionType> = { Running: 'easy', Walking: 'walk', Hiking: 'walk', TraditionalStrengthTraining: 'strength', FunctionalStrengthTraining: 'strength', CoreTraining: 'strength', Yoga: 'mobility', Flexibility: 'mobility', Pilates: 'mobility', MindAndBody: 'mobility', Cooldown: 'mobility', PreparationAndRecovery: 'mobility' };
const SLOT = 900000;
/** "2026-05-01 07:12:33 +0400" → instant and offset. Hand-written because Date.parse is slow and inconsistent across browsers. */
export function hDate(s: string): { t: number; tz: number } | undefined { if (!s || s.length < 25) return undefined; const n = (a: number, b: number) => Number(s.slice(a, b)); const tz = (s[20] === '-' ? -1 : 1) * (n(21, 23) * 60 + n(23, 25)); const t = Date.UTC(n(0, 4), n(5, 7) - 1, n(8, 10), n(11, 13), n(14, 16), n(17, 19)) - tz * 60000; return Number.isNaN(t) ? undefined : { t, tz }; }
const Q = 'HKQuantityTypeIdentifier'; const WANT: Record<string, string> = { [Q + 'StepCount']: 'steps', [Q + 'DistanceWalkingRunning']: 'dist', [Q + 'HeartRate']: 'hr', [Q + 'RestingHeartRate']: 'rest', [Q + 'HeartRateVariabilitySDNN']: 'hrv', [Q + 'VO2Max']: 'vo2', HKCategoryTypeIdentifierSleepAnalysis: 'sleep' };

export class HealthParser {
  private buf = ''; private w?: HWorkout & { hrStat?: boolean }; private workouts: HWorkout[] = []; private slots = { steps: new Map<string, Map<string, number>>(), dist: new Map<string, Map<string, number>>() };
  private hr = new Map<number, [number, number, number]>(); private day = new Map<string, HDay & { n?: Record<string, number> }>(); private sleep = new Map<string, Map<string, [number, number][]>>(); private src = new Set<string>(); private inRoute = false; records = 0; bad = 0;
  constructor(private since = 0) {}
  feed(chunk: string) {
    const b = this.buf + chunk; let i = 0;
    for (;;) { const s = b.indexOf('<', i); if (s < 0) { i = b.length; break; } const e = b.indexOf('>', s); if (e < 0) { i = s; break; } const c = b.charCodeAt(s + 1); if (c === 82 /* R */ && b.startsWith('Record ', s + 1)) this.record(b, s, e); else if (c === 87 || c === 47 || c === 77 || c === 70) this.tag(b.slice(s, e + 1)); i = e + 1; }
    this.buf = b.slice(i); if (this.buf.length > 5_000_000) throw new Error('This file does not look like an Apple Health export.');
  }
  private record(b: string, s: number, e: number) {
    const ti = b.indexOf('type="', s); if (ti < 0 || ti > e) return; const kind = WANT[b.slice(ti + 6, b.indexOf('"', ti + 6))]; if (!kind) return; const a = attrs(b.slice(s, e)); const st = hDate(a.startDate), en = hDate(a.endDate); if (!st || !en) { this.bad++; return; } if (en.t < this.since) return; this.records++; const src = a.sourceName ?? 'Unknown'; this.src.add(src); const v = Number(a.value);
    if (kind === 'sleep') { if (!/Asleep/.test(a.value)) return; const d = localDate(en.t, en.tz); const m = this.sleep.get(d) ?? this.sleep.set(d, new Map()).get(d)!; (m.get(src) ?? m.set(src, []).get(src)!).push([st.t, en.t]); return; }
    if (!Number.isFinite(v)) { this.bad++; return; }
    if (kind === 'hr') { const k = Math.floor(st.t / 60000); const x = this.hr.get(k); if (x) { x[0] += v; x[1]++; if (v > x[2]) x[2] = v; } else this.hr.set(k, [v, 1, v]); return; }
    if (kind === 'steps' || kind === 'dist') { if (v < 0) return; const val = kind === 'dist' ? v * (a.unit === 'mi' ? 1.609344 : a.unit === 'm' ? 0.001 : 1) : v; const map = this.slots[kind]; const m = map.get(src) ?? map.set(src, new Map()).get(src)!; const off = st.tz * 60000; const t0 = st.t + off, t1 = Math.max(en.t + off, t0 + 1); const span = t1 - t0; for (let q = Math.floor(t0 / SLOT); q * SLOT < t1; q++) { const ov = Math.min(t1, (q + 1) * SLOT) - Math.max(t0, q * SLOT); const key = String(q); m.set(key, (m.get(key) ?? 0) + (val * ov) / span); } return; }
    const d = localDate(st.t, st.tz); const r = this.day.get(d) ?? this.day.set(d, { date: d, n: {} }).get(d)!; const f = kind === 'rest' ? 'restHr' : (kind as 'hrv' | 'vo2'); const n = (r.n![f] = (r.n![f] ?? 0) + 1); r[f] = ((r[f] ?? 0) * (n - 1) + v) / n;
  }
  private tag(t: string) {
    if (t.startsWith('<Workout ')) { const a = attrs(t); const s = hDate(a.startDate), e = hDate(a.endDate); if (!s || !e) { this.bad++; this.w = undefined; return; } const act = (a.workoutActivityType ?? '').replace('HKWorkoutActivityType', ''); const du = Number(a.duration); const f = a.durationUnit === 's' ? 1 : a.durationUnit === 'hr' ? 3600 : 60; const td = Number(a.totalDistance);
      this.w = { type: KIND[act] ?? 'cross', activity: act, start: s.t, end: e.t, tz: s.tz, sec: Math.round(du > 0 ? du * f : (e.t - s.t) / 1000), source: a.sourceName ?? 'Unknown', watch: /watch/i.test((a.device ?? '') + (a.sourceName ?? '')), km: td > 0 ? td * (a.totalDistanceUnit === 'mi' ? 1.609344 : a.totalDistanceUnit === 'm' ? 0.001 : 1) : undefined, kcal: Number(a.totalEnergyBurned) || undefined }; if (t.endsWith('/>')) this.close(); return; }
    const w = this.w; if (!w) return;
    if (t.startsWith('<WorkoutStatistics ')) { const a = attrs(t); const sum = Number(a.sum); if (/DistanceWalkingRunning/.test(a.type) && sum > 0) w.km = sum * (a.unit === 'mi' ? 1.609344 : a.unit === 'm' ? 0.001 : 1); else if (/HeartRate$/.test(a.type)) { w.avgHr = Math.round(Number(a.average)) || undefined; w.maxHr = Math.round(Number(a.maximum)) || undefined; } else if (/StepCount/.test(a.type) && sum > 0) w.steps = sum; else if (/ActiveEnergyBurned/.test(a.type) && sum > 0) w.kcal = Math.round(sum); }
    else if (t.startsWith('<MetadataEntry ')) { const a = attrs(t); if (a.key === 'HKIndoorWorkout') w.indoor = a.value === '1'; else if (a.key === 'HKElevationAscended') { const m = /([\d.]+)\s*(cm|m|ft)?/.exec(a.value); if (m) w.elev = Math.round(Number(m[1]) * (m[2] === 'cm' ? 0.01 : m[2] === 'ft' ? 0.3048 : 1)); } }
    else if (t.startsWith('<WorkoutRoute')) this.inRoute = true; else if (this.inRoute && t.startsWith('<FileReference ')) w.route = attrs(t).path; else if (t === '</WorkoutRoute>') this.inRoute = false; else if (t === '</Workout>') this.close();
  }
  private close() { const w = this.w!; this.w = undefined; if (w.end >= this.since && w.sec >= 60) { this.workouts.push(w); this.src.add(w.source); } }
  finish(): HResult {
    for (const w of this.workouts) if (!w.avgHr) { let s = 0, n = 0, m = 0; for (let k = Math.floor(w.start / 60000); k <= w.end / 60000; k++) { const x = this.hr.get(k); if (x) { s += x[0]; n += x[1]; m = Math.max(m, x[2]); } } if (n >= 3) { w.avgHr = Math.round(s / n); w.maxHr = Math.round(m); } }
    let duplicates = 0; const W = this.workouts.sort((a, b) => a.start - b.start); for (let i = 0; i < W.length; i++) for (let j = i + 1; j < W.length && W[j].start < W[i].end; j++) { if (W[i].dup || W[j].dup) continue; if (overlap(W[i], W[j]) >= 0.5 && same(W[i], W[j])) { (rank(W[i]) >= rank(W[j]) ? W[j] : W[i]).dup = true; duplicates++; } }
    const get = (d: string) => this.day.get(d) ?? this.day.set(d, { date: d }).get(d)!;
    for (const k of ['steps', 'dist'] as const) { const best = new Map<string, number>(); for (const m of this.slots[k].values()) for (const [q, v] of m) if (v > (best.get(q) ?? 0)) best.set(q, v); const per = new Map<string, number>(); for (const [q, v] of best) { const d = new Date(Number(q) * SLOT).toISOString().slice(0, 10); per.set(d, (per.get(d) ?? 0) + v); } for (const [d, v] of per) { if (k === 'steps') get(d).steps = Math.round(v); else get(d).km = Math.round(v * 100) / 100; } }
    for (const [d, m] of this.sleep) { let best = 0; for (const iv of m.values()) { iv.sort((a, b) => a[0] - b[0]); let t = 0, end = 0; for (const [a, b] of iv) { const s = Math.max(a, end); if (b > s) { t += b - s; end = b; } } best = Math.max(best, t); } if (best) get(d).sleepMin = Math.round(best / 60000); }
    const days = [...this.day.values()].map(({ n: _n, ...x }: any) => { for (const f of ['restHr', 'hrv', 'vo2'] as const) if (x[f]) x[f] = Math.round(x[f] * (f === 'vo2' ? 10 : 1)) / (f === 'vo2' ? 10 : 1); return x as HDay; }).sort((a, b) => a.date.localeCompare(b.date));
    return { workouts: W.filter(w => !w.dup), days, sources: [...this.src], records: this.records, duplicates, bad: this.bad, from: days[0]?.date, to: days[days.length - 1]?.date };
  }
}
export const overlap = (a: { start: number; end: number }, b: { start: number; end: number }) => Math.max(0, Math.min(a.end, b.end) - Math.max(a.start, b.start)) / Math.max(1, Math.min(a.end - a.start, b.end - b.start));
const same = (a: HWorkout, b: HWorkout) => a.type === b.type || (['easy', 'walk'].includes(a.type) && ['easy', 'walk'].includes(b.type));
const rank = (w: HWorkout) => (w.watch ? 4 : 0) + (w.avgHr ? 2 : 0) + (w.route ? 1 : 0) + Math.min(0.9, w.sec / 36000);
