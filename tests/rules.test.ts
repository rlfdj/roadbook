import { describe, expect, it } from 'vitest';
import { addDays, localDate, dow, weekStart, isDate, diffDays } from '../src/engine/dates';
import { coach, applyOp, diffSessions, fitnessNow } from '../src/engine/coach';
import { readiness, easeSession, type CheckInput } from '../src/engine/readiness';
import { heatIndexC, assessConditions, bestWindow } from '../src/engine/heat';
import { paceModel, predict, raceTime, vdot, parseTime, fmtTime, fmtPace, hrZones } from '../src/engine/paces';
import { raceSplits, fuelPlan, timeline } from '../src/engine/race';
import { bests, milestones } from '../src/engine/progress';
import { generatePlan } from '../src/engine/plan';
import { mkPlan, mkProfile } from './helpers';
import type { Activity, CheckIn, Plan, Profile } from '../src/engine/types';

const FROM = '2026-12-28'; const ok: CheckInput = { date: FROM, sleep: 4, energy: 4, soreness: 2, stress: 2, fatigue: 2, motivation: 4, pain: 0, gait: false, illness: 'none', redFlags: [] };
let n = 0; const act = (date: string, o: Partial<Activity> = {}): Activity => ({ id: 'a' + n++, type: 'easy', start: date + 'T02:00:00.000Z', tz: 240, date, sec: 2400, km: 6, source: 'manual', rpe: 3, ...o });
const doAll = (plan: Plan, to: string) => { const as: Activity[] = []; for (const s of plan.sessions) if (s.date < to && s.type !== 'rest' && !s.optional) { s.status = 'done'; as.push(act(s.date, { type: s.type, km: s.km || undefined, sec: s.min * 60, sessionId: s.id })); } return as; };
const input = (p: Profile, plan: Plan, today: string, o = {}) => ({ today, profile: p, plan, activities: [] as Activity[], checkins: [] as CheckIn[], pains: [], stats: [], races: [], blocks: [], pace: paceModel(p), ...o });

describe('dates', () => {
  it('uses the activity offset, not the device', () => { expect(localDate(new Date('2026-12-27T21:30:00Z'), 240)).toBe('2026-12-28'); expect(localDate(new Date('2026-12-27T21:30:00Z'), 0)).toBe('2026-12-27'); });
  it('week maths', () => { expect(dow('2026-12-28')).toBe(0); expect(weekStart('2027-01-03')).toBe('2026-12-28'); expect(addDays('2028-02-28', 1)).toBe('2028-02-29'); expect(isDate('2027-02-30')).toBe(false); expect(diffDays('2026-03-28', '2026-03-30')).toBe(2); });
});
describe('readiness', () => {
  const plan = mkPlan(mkProfile('established')); const fast = plan.sessions.find(s => s.type === 'fartlek' || s.type === 'threshold')!; const long = plan.sessions.find(s => s.type === 'long')!;
  it('passes a good day', () => expect(readiness(ok, fast).verdict).toBe('go'));
  it('red flags override everything', () => { const r = readiness({ ...ok, redFlags: ['Chest pain, pressure or tightness'] }, fast); expect(r.verdict).toBe('stop'); expect(r.doThis).toMatch(/998/); });
  it('fever and limping stop running', () => { expect(readiness({ ...ok, illness: 'chest-fever' }, long).verdict).toBe('skip'); expect(readiness({ ...ok, gait: true, pain: 2 }, long).verdict).toBe('skip'); });
  it('low scores postpone hard sessions and shorten easy ones', () => { const bad = { ...ok, sleep: 1, energy: 1, soreness: 5, fatigue: 5, stress: 5, motivation: 1 }; expect(readiness(bad, fast).verdict).toBe('postpone'); expect(readiness(bad, plan.sessions.find(s => s.type === 'easy')).verdict).toBe('modify'); });
  it('eases a session without touching the original', () => { const e = easeSession(fast, 'modify'); expect(e.type).toBe('easy'); expect(fast.type).not.toBe('easy'); expect(easeSession(long, 'modify').km).toBeLessThan(long.km); });
});
describe('coach', () => {
  it('says continue when training goes well', () => { const p = mkProfile('building'); const plan = mkPlan(p); const today = addDays(FROM, 35); const r = coach(input(p, plan, today, { activities: doAll(plan, today) })); expect(r.map(x => x.title)).toContain('Continue as planned'); });
  it('red flags silence all other advice', () => { const p = mkProfile('building'); const plan = mkPlan(p); const r = coach(input(p, plan, addDays(FROM, 20), { checkins: [{ ...ok, date: addDays(FROM, 19), redFlags: ['Fainting, or feeling close to it'], score: 80, verdict: 'stop' }] })); expect(r).toHaveLength(1); expect(r[0].level).toBe('stop'); });
  it('restarts conservatively after a break and never adds missed distance', () => { const p = mkProfile('established'); const plan = mkPlan(p); const as = doAll(plan, addDays(FROM, 21)); const today = addDays(FROM, 38); const r = coach(input(p, plan, today, { activities: as })); const g = r.find(x => x.action?.op.kind === 'regenerate')!; expect(g).toBeTruthy(); const st = fitnessNow({ today, plan, activities: as, profile: p })!; const np = generatePlan({ profile: p, races: [], blocks: [], pace: paceModel(p), from: today, state: st, resume: (g.action!.op as any).resume }); expect(np.weeks[0].km).toBeLessThan(plan.weeks[2].km); });
  it('repeats a week after poor completion', () => { const p = mkProfile('building'); const plan = mkPlan(p); const today = addDays(FROM, 14); const as = doAll(plan, addDays(FROM, 11)).filter(a => a.date < addDays(FROM, 7) || a.type !== 'strength'); plan.sessions.filter(s => s.date >= addDays(FROM, 7) && (s.type === 'strength' || s.date === addDays(FROM, 7))).forEach(s => { s.status = 'planned'; }); expect(coach(input(p, plan, today, { activities: as })).some(x => x.action?.op.kind === 'repeat-week')).toBe(true); });
  it('trims a long run that would be a spike', () => { const p = mkProfile('established'); const plan = mkPlan(p); const today = addDays(FROM, 14); const as = [1, 3, 8, 10, 12].map(d => act(addDays(FROM, d), { km: 7 })); const r = coach(input(p, plan, today, { activities: as })); const t = r.find(x => x.action?.op.kind === 'trim-long')!; expect(t).toBeTruthy(); const after = applyOp(t.action!.op, plan); const d = diffSessions(plan.sessions, after); expect(d).toHaveLength(1); expect(d[0].after.km).toBeLessThanOrEqual(7.7); });
  it('flags repeated pain and hard easy runs', () => { const p = mkProfile('building'); const plan = mkPlan(p); const today = addDays(FROM, 12); const pains = [1, 4, 8].map(d => ({ id: 'p' + d, date: addDays(FROM, d), area: 'shin' as const, score: 3, when: 'during' as const, gait: false })); expect(coach(input(p, plan, today, { pains })).some(x => x.id.startsWith('painrep'))).toBe(true); const as = [1, 3, 5, 8, 10].map(d => act(addDays(FROM, d), { rpe: 7 })); expect(coach(input(p, plan, today, { activities: as })).some(x => x.id.startsWith('easyhard'))).toBe(true); });
  it('ease-week drops intensity and volume only in the window', () => { const plan = mkPlan(mkProfile('established')); const a = applyOp({ kind: 'ease-week', from: FROM, factor: 0.7, dropQuality: true }, plan); const wk = a.filter(s => s.date <= addDays(FROM, 6)); expect(wk.some(s => ['fartlek', 'hills', 'threshold'].includes(s.type))).toBe(false); expect(a.filter(s => s.date > addDays(FROM, 6))).toEqual(plan.sessions.filter(s => s.date > addDays(FROM, 6))); });
  it('continues the walk-run ladder from what was done', () => { const p = mkProfile('starting'); const plan = mkPlan(p); const today = addDays(FROM, 16); const as = doAll(plan, today); expect(fitnessNow({ today, plan, activities: as, profile: p })!.rung).toBe(2); });
});
describe('heat', () => {
  it('matches NWS heat index table values', () => { expect(heatIndexC(32.2, 70)).toBeCloseTo(41.1, 0); expect(Math.abs(heatIndexC(37.8, 40) - 42.8)).toBeLessThan(0.7); expect(heatIndexC(20, 50)).toBeLessThan(21); });
  it('bands a UAE summer afternoon as not outdoors and a winter morning as good', () => { expect(assessConditions({ tempC: 42, rh: 45, sun: true, uv: 10 }).band).toBe('avoid'); expect(assessConditions({ tempC: 17, rh: 57, aqi: 72 }).band).toBe('good'); expect(assessConditions({ tempC: 20, rh: 40, aqi: 170 }).band).toBe('avoid'); });
  it('finds the coolest window', () => { const hours = Array.from({ length: 24 }, (_, h) => ({ time: `2027-05-10T${String(h).padStart(2, '0')}:00`, tempC: 28 + 10 * Math.sin(((h - 8) / 24) * 2 * Math.PI), rh: 50, sun: h > 6 && h < 18, uv: h > 9 && h < 15 ? 9 : 1 })); const w = bestWindow(hours, 60)!; expect(Number(w.from.time.slice(11, 13))).toBeLessThan(7); });
});
describe('paces and calculators', () => {
  it('reproduces published VDOT values', () => { expect(Math.abs(vdot(5, 1197) - 50)).toBeLessThan(0.4); expect(Math.abs(raceTime(50, 10) - 2481)).toBeLessThan(12); expect(Math.abs(raceTime(50, 42.195) - 11449)).toBeLessThan(60); });
  it('orders training paces from slow to fast', () => { const m = paceModel(mkProfile('established')); expect(m.measured).toBe(true); const mid = (x: [number, number]) => (x[0] + x[1]) / 2; expect(mid(m.easy)).toBeGreaterThan(mid(m.mp)); expect(mid(m.mp)).toBeGreaterThan(mid(m.threshold)); expect(mid(m.threshold)).toBeGreaterThan(mid(m.interval)); });
  it('predicts a marathon as a range slower than Riegel', () => { const p = predict(21.0975, 6600, 42.195, 40); expect(p.likely).toBeGreaterThan(p.fast + 300); expect(p.slow).toBeGreaterThan(p.likely); });
  it('splits add up exactly', () => { for (const s of ['even', 'negative', 'cautious'] as const) { const x = raceSplits(42.195, 4 * 3600, s); expect(x).toHaveLength(43); expect(x[42].total).toBeCloseTo(14400, 3); } const neg = raceSplits(10, 3000, 'negative'); expect(neg[0].sec).toBeGreaterThan(neg[9].sec); });
  it('fuel plan and timeline', () => { expect(fuelPlan('5k', 1500, 60).stops).toHaveLength(0); const f = fuelPlan('marathon', 4 * 3600, 60); expect(f.stops.length).toBeGreaterThan(5); expect(f.total / 4).toBeGreaterThan(40); expect(timeline('06:00', 'marathon')[0].at).toBe('03:00'); });
  it('parses and formats', () => { expect(parseTime('1:45:30')).toBe(6330); expect(parseTime('25:30')).toBe(1530); expect(parseTime('4:00', true)).toBe(14400); expect(parseTime('4:75')).toBeUndefined(); expect(parseTime('abc')).toBeUndefined(); expect(fmtTime(6330)).toBe('1:45:30'); expect(fmtPace(330)).toBe('5:30'); expect(fmtPace(330, 'mi')).toBe('8:51'); expect(hrZones(190, 60)[1].lo).toBe(138); });
});
describe('records and milestones', () => {
  it('uses splits for records and ignores estimated distance', () => { const splits = Array.from({ length: 10 }, (_, i) => ({ km: 1, sec: i < 5 ? 330 : 300 })); const b = bests([act(FROM, { km: 10, sec: 3150, splits }), act(FROM, { km: 5, sec: 600, distanceEstimated: true })]); expect(b['5k']!.sec).toBe(1500); expect(b['10k']!.sec).toBe(3150); });
  it('awards nothing without data', () => { expect(milestones([], undefined, FROM).filter(m => m.date)).toHaveLength(0); expect(milestones([act(FROM, { km: 10.1, sec: 3600 })], undefined, FROM).filter(m => m.date).map(m => m.id)).toEqual(['first', 'continuous', 'first-5k', 'first-10k']); });
});
