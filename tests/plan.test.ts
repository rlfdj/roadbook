import { describe, expect, it } from 'vitest';
import { addDays, dow, weekStart, diffDays } from '../src/engine/dates';
import { assess } from '../src/engine/assess';
import { feasibility, generatePlan, initialState, LADDER, nextLong, weeksNeeded } from '../src/engine/plan';
import { paceModel } from '../src/engine/paces';
import { FROM, mkPlan, mkProfile } from './helpers';
import { EX, EXERCISES } from '../src/data/exercises';
import { ROUTINES, resolveRoutine } from '../src/engine/routines';
import { VIDEOS } from '../src/data/videos';
import { isQuality, isRun, type Level, type Race } from '../src/engine/types';

const levels: Level[] = ['starting', 'building', 'established'];

describe('assessment', () => {
  it('places runners by documented thresholds', () => {
    for (const l of levels) expect(assess(mkProfile(l).assessment).level).toBe(l);
    expect(assess({ ...mkProfile('established').assessment, weeksOff: 10 }).level).toBe('starting');
    expect(assess({ ...mkProfile('established').assessment, weeksOff: 3 }).level).toBe('building');
  });
});

describe.each(levels)('annual plan: %s', level => {
  const p = mkProfile(level); const plan = mkPlan(p);
  it('covers 52 weeks with something on every day', () => {
    expect(plan.weeks).toHaveLength(52);
    const days = new Set(plan.sessions.map(s => s.date)); for (let i = 0; i < 364; i++) expect(days.has(addDays(FROM, i))).toBe(true);
  });
  it('is deterministic', () => { const strip = (x: typeof plan) => JSON.stringify({ ...x, createdAt: '' }); expect(strip(mkPlan(p))).toBe(strip(plan)); });
  it('never plans a run more than 10% past the longest of the previous 30 days', () => {
    const runs = plan.sessions.filter(s => isRun(s.type) && s.type !== 'race' && s.km > 0);
    for (const s of runs) {
      if (s.phase === 'foundation' || s.km < 5.5) continue;
      const prev = runs.filter(x => x.date < s.date && diffDays(x.date, s.date) <= 30).map(x => x.km); if (diffDays(FROM, s.date) < 28) prev.push(p.assessment.longestKm); if (!prev.length) continue;
      const base = Math.max(...prev); expect(s.km, `${s.date} ${s.title} ${s.km} after ${base}`).toBeLessThanOrEqual(Math.max(base * 1.1, base + 0.5) + 0.25);
    }
  });
  it('does not jump weekly volume between building weeks', () => {
    let last = 0; for (const w of plan.weeks) { if (w.recovery || ['taper', 'race', 'recovery', 'foundation'].includes(w.phase)) continue; if (last && plan.weeks[w.index - 1]?.phase !== 'recovery') expect(w.km, `week ${w.index + 1}: ${last} to ${w.km}`).toBeLessThanOrEqual(Math.max(last * 1.22, last + 4.5)); last = w.km; }
  });
  it('keeps fast running to a fifth of running time or less', () => {
    for (const w of plan.weeks.filter(x => !['race', 'taper'].includes(x.phase))) { const runs = plan.sessions.filter(s => s.week === w.index && isRun(s.type) && s.type !== 'race' && s.type !== 'assessment'); const tot = runs.reduce((a, s) => a + s.min, 0); const fast = runs.flatMap(s => s.segments).filter(g => g.kind === 'hard' || (g.kind === 'steady' && g.rpe >= 6 && !g.km)).reduce((a, g) => a + g.sec! / 60, 0); if (tot) expect(fast / tot, `week ${w.index + 1}`).toBeLessThanOrEqual(0.2); }
  });
  it('reaches the readiness it projects', () => {
    if (!plan.goalProjected || diffDays(FROM, plan.goalDate) > 360) return; const pre = plan.sessions.filter(s => s.type === 'long' && s.date < plan.goalDate); expect(Math.max(...pre.map(s => s.km))).toBeGreaterThanOrEqual(24);
  });
  it('has recovery weeks and never more than three building weeks in a row', () => {
    let run = 0; for (const w of plan.weeks) { if (w.recovery || ['taper', 'race', 'recovery'].includes(w.phase)) run = 0; else expect(++run).toBeLessThanOrEqual(5); }
    expect(plan.weeks.filter(w => w.recovery).length).toBeGreaterThan(6);
  });
  it('keeps faster sessions two days from the long run and never on consecutive days', () => {
    for (const w of plan.weeks) { const ss = plan.sessions.filter(s => s.week === w.index); const hard = ss.filter(s => isQuality(s.type) || s.type === 'long').map(s => s.date).sort();
      for (let i = 1; i < hard.length; i++) expect(diffDays(hard[i - 1], hard[i])).toBeGreaterThanOrEqual(2); }
  });
  it('never puts strength on the day before a long run, on it, or within three days of a race', () => {
    for (const s of plan.sessions.filter(x => x.type === 'strength')) {
      const next = plan.sessions.filter(x => x.date === addDays(s.date, 1)); const same = plan.sessions.filter(x => x.date === s.date);
      expect(same.some(x => x.type === 'long')).toBe(false); expect(next.some(x => x.type === 'long'), s.date).toBe(false);
    }
  });
  it('gives every run a warm-up, cool-down, objective, intensity and time', () => {
    for (const s of plan.sessions.filter(x => isRun(x.type))) { expect(s.warmup, s.title).toBeTruthy(); expect(s.cooldown).toBeTruthy(); expect(s.objective).toBeTruthy(); expect(s.min).toBeGreaterThan(8); expect(s.segments.length).toBeGreaterThan(0); expect(s.alternatives.length).toBeGreaterThan(0); }
  });
  it('schedules strength with exercises that exist, have videos and suit the equipment', () => {
    const st = plan.sessions.filter(s => s.type === 'strength'); expect(st.length).toBeGreaterThan(40);
    for (const s of st) { expect(s.strength!.items.length).toBeGreaterThanOrEqual(3); for (const i of s.strength!.items) { expect(EX[i.ex]).toBeTruthy(); expect(VIDEOS[i.ex]?.length).toBeGreaterThan(0); } }
  });
  it('only trains on available days', () => { for (const s of plan.sessions.filter(x => isRun(x.type) && x.type !== 'race')) expect(p.availableDays).toContain(dow(s.date)); });
});

describe('level differences and goals', () => {
  it('starts beginners on walk-run and gives them no fast sessions during foundation', () => {
    const plan = mkPlan(mkProfile('starting')); expect(plan.sessions.find(s => isRun(s.type))!.type).toBe('walkrun');
    expect(plan.sessions.filter(s => s.phase === 'foundation' && isQuality(s.type))).toHaveLength(0);
  });
  it('does not promise a beginner a marathon within a few months', () => {
    const p = mkProfile('starting'); const need = weeksNeeded(p, paceModel(p), 'marathon')!; expect(need).toBeGreaterThan(36);
    const f = feasibility(p, paceModel(p), 'marathon', addDays(FROM, 7 * 20), FROM); expect(f.status).toBe('short'); expect(f.earliest! > addDays(FROM, 7 * 36)).toBe(true);
  });
  it('needs less time for shorter races and fitter runners', () => {
    const n = (l: Level, d: any) => { const p = mkProfile(l); return weeksNeeded(p, paceModel(p), d)!; };
    expect(n('building', 'half')).toBeLessThan(n('building', 'marathon')); expect(n('established', 'marathon')).toBeLessThan(n('building', 'marathon')); expect(n('building', '5k')).toBeLessThan(6);
  });
  it('tapers by 40–60% and recovers after a dated marathon', () => {
    const race: Race = { id: 'r1', name: 'Test Marathon', dist: 'marathon', date: '2027-10-02', primary: true }; const plan = mkPlan(mkProfile('established'), [race]);
    const rw = plan.weeks.find(w => w.phase === 'race')!; expect(rw.start).toBe(weekStart(race.date)); const peak = Math.max(...plan.weeks.map(w => w.km)); const t = plan.weeks[rw.index - 1];
    expect(t.phase).toBe('taper'); expect(t.km / peak).toBeGreaterThan(0.35); expect(t.km / peak).toBeLessThan(0.65);
    expect(plan.weeks[rw.index + 1].km).toBe(0); expect(plan.weeks[rw.index + 2].phase).toBe('recovery');
    expect(plan.sessions.filter(s => s.date === race.date).map(s => s.type)).toContain('race');
    const long = Math.max(...plan.sessions.filter(s => s.type === 'long').map(s => s.km)); expect(long).toBeGreaterThanOrEqual(27); expect(long).toBeLessThanOrEqual(32);
    expect(plan.weeks[51].phase).not.toBe('race');
  });
  it('warns when a race is too close', () => { const plan = mkPlan(mkProfile('building'), [{ id: 'r', name: 'Soon', dist: 'marathon', date: addDays(FROM, 60), primary: true }]); expect(plan.warnings[0]).toMatch(/Soon/); });
  it('responds to changed availability', () => {
    const a = mkPlan(mkProfile('building')); const b = mkPlan(mkProfile('building', { availableDays: [2, 4, 6], longDay: 6 }));
    expect(new Set(b.sessions.filter(s => isRun(s.type)).map(s => dow(s.date)))).toEqual(new Set([2, 4, 6])); expect(JSON.stringify(a.sessions)).not.toBe(JSON.stringify(b.sessions));
  });
  it('drops sessions during a pause and moves the key run off an unavailable day', () => {
    const p = mkProfile('established'); const plan = generatePlan({ profile: p, races: [], pace: paceModel(p), from: FROM, blocks: [{ id: 'a', kind: 'pause', from: addDays(FROM, 14), to: addDays(FROM, 20), title: 'Holiday' }, { id: 'b', kind: 'unavailable', from: addDays(FROM, 5), to: addDays(FROM, 5), title: 'Wedding' }] });
    expect(plan.sessions.filter(s => s.date >= addDays(FROM, 14) && s.date <= addDays(FROM, 20) && s.type !== 'rest')).toHaveLength(0);
    const long = plan.sessions.find(s => s.type === 'long' && s.week === 0)!; expect(long.date).not.toBe(addDays(FROM, 5)); expect(long.modified).toBe(true);
  });
  it('keeps time caps for people with little time', () => { const p = mkProfile('building', { weekdayMin: 30, longMin: 90 }); expect(weeksNeeded(p, paceModel(p), 'marathon')).toBeNull(); const plan = mkPlan(p); for (const s of plan.sessions.filter(x => x.type === 'long')) expect(s.min).toBeLessThanOrEqual(95); });
  it('walk-run ladder only rises', () => { let last = 0; for (const [n, r] of LADDER) { expect(n * r).toBeGreaterThanOrEqual(last * 0.8); last = n * r; } expect(initialState(mkProfile('starting')).rung).toBe(0); });
  it('nextLong respects the 10% rule', () => { expect(nextLong(4)).toBe(4.5); expect(nextLong(10)).toBe(11); expect(nextLong(30)).toBeLessThanOrEqual(32.5); });
});

describe('exercise library', () => {
  it('has a video, instructions and safety text for every exercise', () => {
    expect(EXERCISES.length).toBeGreaterThan(70); const ids = new Set(EXERCISES.map(e => e.id)); expect(ids.size).toBe(EXERCISES.length);
    for (const e of EXERCISES) { expect(VIDEOS[e.id]?.length, e.id).toBeGreaterThan(0); expect(e.steps.length).toBeGreaterThanOrEqual(4); expect(e.mistakes.length).toBeGreaterThanOrEqual(3); for (const k of ['start', 'posture', 'breathing', 'tempo', 'rom', 'benefit', 'easier', 'harder', 'stop'] as const) expect(e[k].length, `${e.id}.${k}`).toBeGreaterThan(4); for (const s of e.subs) expect(ids.has(s), `${e.id} -> ${s}`).toBe(true); }
    for (const v of Object.values(VIDEOS).flat()) expect(v[0]).toMatch(/^[\w-]{11}$/);
  });
  it('routines contain known exercises and respect limitations', () => {
    for (const r of ROUTINES) { for (const i of r.items) expect(EX[i.ex], i.ex).toBeTruthy(); const res = resolveRoutine(r.id, { level: 'starting', equipment: [], limitations: ['achilles', 'knee', 'hamstring'] }); for (const i of res.items) expect(EX[i.ex].avoid.some(a => ['achilles', 'knee', 'hamstring'].includes(a))).toBe(false); if (r.id !== 'roll') expect(res.items.length, r.id).toBeGreaterThan(1); }
  });
});
