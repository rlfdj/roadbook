/** Personal records, milestones and race equivalents, all calculated from recorded activities. */
import { addDays, diffDays, weekStart } from './dates';
import { RACE_KM, RACE_NAME, isRun, type Activity, type ISODate, type Plan, type RaceDist } from './types';

export interface Best { dist: RaceDist; sec: number; date: ISODate; exact: boolean; activityId: string }
/** Fastest time at each distance. From splits when they exist (measured), otherwise scaled from a run within 3% of the distance. */
export function bests(as: Activity[]): Partial<Record<RaceDist, Best>> {
  const out: Partial<Record<RaceDist, Best>> = {};
  for (const a of as.filter(x => isRun(x.type) && x.km && !x.distanceEstimated)) for (const d of Object.keys(RACE_KM) as RaceDist[]) {
    const km = RACE_KM[d]; let sec: number | undefined; let exact = false; const t = a.movingSec && a.type !== 'race' ? a.movingSec : a.sec;
    if (a.splits && a.splits.length >= Math.floor(km)) { const n = Math.floor(km); for (let i = 0; i + n <= a.splits.length; i++) { const w = a.splits.slice(i, i + n); const dist = w.reduce((s, x) => s + x.km, 0), tm = w.reduce((s, x) => s + x.sec, 0); if (dist >= n * 0.98) { const v = tm * (km / dist); if (sec === undefined || v < sec) { sec = v; exact = km === n; } } } }
    if (sec === undefined && a.km! >= km * 0.99 && a.km! <= km * 1.03) { sec = t * (km / a.km!); exact = Math.abs(a.km! - km) < 0.05; }
    if (sec !== undefined && sec > km * 150 && (!out[d] || sec < out[d]!.sec)) out[d] = { dist: d, sec, date: a.date, exact, activityId: a.id };
  }
  return out;
}
/** Best recent effort to set training paces from: races and tests first, within 120 days. */
export function paceBasis(as: Activity[], today: ISODate) {
  const c = as.filter(a => (a.type === 'race' || a.type === 'assessment') && a.km && a.km >= 2.9 && a.sec > 0 && diffDays(a.date, today) <= 120 && !a.distanceEstimated).sort((a, b) => b.date.localeCompare(a.date))[0];
  if (!c) return undefined;
  // Check-ins contain a warm-up; use the hardest contiguous splits when present.
  if (c.type === 'assessment' && c.splits && c.km! > 4) { const n = c.km! >= 7 ? 5 : 3; let best = Infinity; for (let i = 0; i + n <= c.splits.length; i++) best = Math.min(best, c.splits.slice(i, i + n).reduce((s, x) => s + x.sec, 0)); if (best < Infinity) return { km: n, sec: best, label: `your ${n} km check-in` }; }
  return { km: c.km!, sec: c.sec, label: c.type === 'race' ? 'your latest race' : 'your latest check-in' };
}

export interface Milestone { id: string; title: string; detail: string; date?: ISODate; group: 'distance' | 'consistency' | 'support' | 'record' }
export function milestones(as: Activity[], plan: Plan | undefined, today: ISODate): Milestone[] {
  const s = [...as].sort((a, b) => a.start.localeCompare(b.start)); const runs = s.filter(a => isRun(a.type)); const out: Milestone[] = [];
  const cont = runs.find(a => a.type !== 'walkrun' && a.sec >= 1200) ?? undefined;
  out.push({ id: 'first', title: 'First session recorded', detail: 'Any workout counts.', date: s[0]?.date, group: 'consistency' });
  out.push({ id: 'continuous', title: '20 minutes of continuous running', detail: 'Recorded as a run rather than a walk-run.', date: cont?.date, group: 'distance' });
  for (const d of ['5k', '10k', 'half', 'marathon'] as RaceDist[]) out.push({ id: `first-${d}`, title: `First ${d === 'half' ? 'half marathon' : d === 'marathon' ? 'marathon' : RACE_NAME[d]}`, detail: `A single run of at least ${RACE_KM[d] >= 21 ? RACE_KM[d].toFixed(1) : RACE_KM[d]} km.`, date: runs.find(a => (a.km ?? 0) >= RACE_KM[d] - (RACE_KM[d] > 20 ? 0.1 : 0.02))?.date, group: 'distance' });
  // weeks where at least 75% of the plan was done; recovery weeks count the same
  if (plan) {
    let streak = 0; let four: ISODate | undefined, twelve: ISODate | undefined, rec: ISODate | undefined; const phases = new Map<string, { done: number; all: number; end: ISODate }>();
    for (const w of plan.weeks) { const end = addDays(w.start, 6); if (end >= today) break; const x = plan.sessions.filter(q => weekStart(q.date) === w.start && q.type !== 'rest' && !q.optional); if (!x.length) continue; const ok = x.filter(q => q.status === 'done').length / x.length >= 0.75; streak = ok ? streak + 1 : 0; if (streak === 4 && !four) four = end; if (streak === 12 && !twelve) twelve = end; if (w.recovery && ok && !rec) { const km = runs.filter(a => a.date >= w.start && a.date <= end).reduce((a, b) => a + (b.km ?? 0), 0); if (km <= w.km * 1.1) rec = end; }
      const key = `${w.index - w.phaseWeek}-${w.phase}`; const p = phases.get(key) ?? { done: 0, all: 0, end }; p.all++; if (ok) p.done++; p.end = end; phases.set(key, p); }
    out.push({ id: 'w4', title: 'Four steady weeks', detail: 'At least three quarters of planned sessions done, four weeks in a row.', date: four, group: 'consistency' }, { id: 'w12', title: 'Twelve steady weeks', detail: 'The same, for twelve weeks.', date: twelve, group: 'consistency' }, { id: 'rec', title: 'A recovery week done properly', detail: 'Sessions done, and no extra kilometres added.', date: rec, group: 'support' });
    const ph = [...phases].find(([k, v]) => { const w = plan.weeks.find(x => `${x.index - x.phaseWeek}-${x.phase}` === k)!; return v.all >= w.phaseLen && w.phaseLen >= 3 && v.done / v.all >= 0.7; }); out.push({ id: 'phase', title: 'First training phase completed', detail: 'A full phase with most weeks on plan.', date: ph?.[1].end, group: 'consistency' });
  }
  const nth = (t: string, n: number) => s.filter(a => a.type === t)[n - 1]?.date;
  out.push({ id: 's10', title: 'Ten strength sessions', detail: 'The habit that protects the running.', date: nth('strength', 10), group: 'support' }, { id: 's40', title: 'Forty strength sessions', detail: 'Most of a year of support work.', date: nth('strength', 40), group: 'support' }, { id: 'm10', title: 'Ten mobility routines', detail: 'Warm-ups inside runs are not counted.', date: nth('mobility', 10), group: 'support' });
  out.push({ id: 'fuel', title: 'Five long runs with fuelling recorded', detail: 'Practice for race day.', date: s.filter(a => a.fuel && (a.fuel.carbsG || a.fuel.fluidMl))[4]?.date, group: 'support' });
  return out;
}
export const totals = (as: Activity[]) => { const r = as.filter(a => isRun(a.type)); return { km: r.reduce((a, b) => a + (b.km ?? 0), 0), sec: r.reduce((a, b) => a + b.sec, 0), allSec: as.reduce((a, b) => a + b.sec, 0), runs: r.length, longest: r.reduce<Activity | undefined>((m, a) => ((a.km ?? 0) > (m?.km ?? 0) ? a : m), undefined), strength: as.filter(a => a.type === 'strength').length, mobility: as.filter(a => a.type === 'mobility').length }; };
