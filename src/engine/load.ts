/** Training load and consistency figures. Session load = minutes × RPE (Foster et al., 2001). */
import { addDays, diffDays, weekStart } from './dates';
import { isRun, isQuality, type Activity, type ISODate, type Plan, type PlannedSession, type SessionType } from './types';

const DEFAULT_RPE: Partial<Record<SessionType, number>> = { walk: 2, walkrun: 4, easy: 3, recovery: 2, long: 4, tempo: 7, threshold: 7, interval: 8, fartlek: 6, hills: 8, progression: 5, mp: 6, race: 8, assessment: 8, strength: 5, mobility: 1, cross: 4 };
export const loadOf = (a: Activity) => (a.sec / 60) * (a.rpe ?? DEFAULT_RPE[a.type] ?? 3);
export const runKm = (a: Activity) => (isRun(a.type) ? a.km ?? 0 : 0);
export const between = (as: Activity[], from: ISODate, to: ISODate) => as.filter(a => a.date >= from && a.date <= to);
export const longestRun = (as: Activity[], from: ISODate, to: ISODate) => Math.max(0, ...between(as, from, to).map(runKm));

export interface LoadView { last7: number; prior: number; ratio?: number; km7: number; kmPrior: number; estimated: number }
export function loadView(as: Activity[], day: ISODate): LoadView {
  const w = between(as, addDays(day, -6), day), p = between(as, addDays(day, -27), addDays(day, -7));
  const sum = (x: Activity[]) => x.reduce((a, b) => a + loadOf(b), 0); const prior = sum(p) / 3; const first = as.length ? as.reduce((m, a) => (a.date < m ? a.date : m), day) : day;
  return { last7: Math.round(sum(w)), prior: Math.round(prior), ratio: prior > 60 && diffDays(first, day) >= 21 ? sum(w) / prior : undefined, km7: w.reduce((a, b) => a + runKm(b), 0), kmPrior: p.reduce((a, b) => a + runKm(b), 0) / 3, estimated: w.filter(a => a.rpe === undefined && a.type !== 'mobility').length };
}
export type DayStatus = 'done' | 'modified-done' | 'missed' | 'skipped' | 'today' | 'upcoming' | 'rest';
export const statusOf = (s: PlannedSession, today: ISODate): DayStatus => s.status === 'done' ? (s.modified ? 'modified-done' : 'done') : s.status === 'skipped' ? 'skipped' : s.type === 'rest' ? 'rest' : s.date < today ? 'missed' : s.date === today ? 'today' : 'upcoming';

export function completion(plan: Plan, from: ISODate, to: ISODate) {
  const s = plan.sessions.filter(x => x.date >= from && x.date <= to && x.type !== 'rest' && !x.optional); const done = s.filter(x => x.status === 'done');
  const runs = s.filter(x => isRun(x.type)); return { planned: s.length, done: done.length, share: s.length ? done.length / s.length : undefined, runsPlanned: runs.length, runsDone: runs.filter(x => x.status === 'done').length, keyMissed: runs.filter(x => x.key && x.status !== 'done') };
}
export interface WeekStat { start: ISODate; km: number; min: number; longest: number; runs: number; strength: number; mobility: number; load: number; plannedKm?: number; easyMin: number; hardMin: number }
export function weekly(as: Activity[], plan: Plan | undefined, from: ISODate, to: ISODate): WeekStat[] {
  const out: WeekStat[] = []; const by = new Map<string, Activity[]>(); for (const a of as) { const k = weekStart(a.date); by.get(k)?.push(a) ?? by.set(k, [a]); }
  const pk = new Map(plan?.weeks.map(w => [w.start, w.km]));
  for (let w = weekStart(from); w <= to; w = addDays(w, 7)) {
    const x = by.get(w) ?? []; const r = x.filter(a => isRun(a.type)); const hard = r.filter(isHard).reduce((a, b) => a + b.sec / 60, 0);
    out.push({ start: w, km: r.reduce((a, b) => a + (b.km ?? 0), 0), min: x.reduce((a, b) => a + b.sec / 60, 0), longest: Math.max(0, ...r.map(a => a.km ?? 0)), runs: r.length, strength: x.filter(a => a.type === 'strength').length, mobility: x.filter(a => a.type === 'mobility').length, load: x.reduce((a, b) => a + loadOf(b), 0), plannedKm: pk.get(w), easyMin: r.reduce((a, b) => a + b.sec / 60, 0) - hard, hardMin: hard });
  }
  return out;
}
export const isHard = (a: Activity) => (a.rpe !== undefined ? a.rpe >= 6 : isQuality(a.type) || a.type === 'race' || a.type === 'assessment');
