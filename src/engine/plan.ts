/**
 * Plan generator. Deterministic: the same inputs always give the same plan.
 * Rules and their sources are written up in docs/TRAINING-ENGINE.md; the names below match that document.
 */
import { addDays, diffDays, dow, month, weekStart } from './dates';
import { paceFor, mid, type PaceModel } from './paces';
import { returnFactor } from './assess';
import { pickRoutines } from './routines';
import { buildStrength } from './strength';
import { isQuality, isRun, RACE_KM, RACE_NAME, type Block, type ISODate, type Level, type Phase, type Plan, type PlannedSession, type PlanWeek, type Profile, type Race, type RaceDist, type Segment, type SessionType } from './types';

export const ENGINE_VERSION = 1;
export const WEEKS = 52;

/** Walk-run ladder: [repeats, run min, walk min]. The last rungs are continuous running. */
export const LADDER: [number, number, number][] = [
  [8, 1, 2], [7, 1.5, 2], [6, 2, 2], [6, 3, 2], [5, 4, 2], [4, 5, 2], [4, 6, 1.5], [3, 8, 2], [3, 10, 1.5], [2, 15, 1], [1, 25, 0], [1, 30, 0],
];
export const ladderStart = (continuousMin: number) => continuousMin >= 20 ? 10 : continuousMin >= 15 ? 9 : continuousMin >= 10 ? 7 : continuousMin >= 8 ? 6 : continuousMin >= 5 ? 4 : continuousMin >= 3 ? 3 : continuousMin >= 2 ? 1 : 0;

const RUNG_KM = (r: number, pace: number) => { const [n, run, walk] = LADDER[Math.max(0, Math.min(r, LADDER.length - 1))]; return round((n * run * 60) / pace + (n * walk) / 11.5); };
const round = (x: number) => Math.round(x * 10) / 10;
const half = (x: number) => Math.floor(x * 2 + 1e-6) / 2;
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

/** Peak weekly volume and long run by goal. A runner already above the weekly figure keeps their own volume. */
export const PEAK: Record<RaceDist, { long: number; vol: Record<Level, number> }> = {
  '5k': { long: 10, vol: { starting: 22, building: 28, established: 42 } },
  '10k': { long: 14, vol: { starting: 27, building: 35, established: 48 } },
  half: { long: 19, vol: { starting: 34, building: 42, established: 56 } },
  marathon: { long: 32, vol: { starting: 48, building: 54, established: 68 } },
};
/** What a runner should have shown before racing the distance. */
export const READY: Record<RaceDist, { long: number; vol: number }> = { '5k': { long: 4, vol: 10 }, '10k': { long: 8, vol: 17 }, half: { long: 16, vol: 27 }, marathon: { long: 28, vol: 40 } };
const TAPER: Record<RaceDist, number> = { '5k': 1, '10k': 1, half: 2, marathon: 3 };
const RECOVER: Record<RaceDist, number> = { '5k': 1, '10k': 1, half: 2, marathon: 4 };
const BLOCKS: Record<RaceDist, [Phase, number][]> = {
  // counted backwards from the taper
  marathon: [['peak', 4], ['specific', 7], ['endurance', 8]],
  half: [['peak', 2], ['specific', 5], ['endurance', 5]],
  '10k': [['specific', 4], ['endurance', 4]],
  '5k': [['specific', 4], ['endurance', 3]],
};
export const LONG_CAP_MIN = 210;
const SHARE: Record<number, number> = { 2: 0.58, 3: 0.5, 4: 0.42, 5: 0.37, 6: 0.33, 7: 0.31 };
const GROW: Record<Level, number> = { starting: 1.1, building: 1.1, established: 1.08 };

export interface FitnessState { vol: number; long: number; rung: number }
export interface PlanInput {
  profile: Profile; races: Race[]; blocks: Block[]; pace: PaceModel;
  /** first day the generator may write to */
  from: ISODate;
  state?: FitnessState;
  /** repeat current load for this many weeks before progressing */
  hold?: number;
  weeks?: number;
  /** 1 = normal; under 1 eases the first weeks, used after a break */
  resume?: number;
}

export function initialState(p: Profile): FitnessState {
  const a = p.assessment;
  if (p.level === 'starting') return { vol: 0, long: 0, rung: a.walk30 ? ladderStart(a.weeksOff >= 8 ? Math.min(a.continuousMin, 5) : a.continuousMin) : -2 };
  const f = returnFactor(a.weeksOff);
  const long = Math.max(3.5, a.longestKm * f);
  return { vol: Math.max(8, a.weeklyKm * f, long * 1.6), long, rung: LADDER.length };
}

/** RULE run-days */
export function runDaysFor(p: Profile, vol: number, foundation: boolean): number {
  const avail = p.availableDays.length;
  if (foundation) return Math.min(3, avail);
  const want = p.runDays ?? (p.level === 'starting' ? (vol >= 24 ? 4 : 3) : p.level === 'building' ? (vol >= 24 ? 4 : 3) : vol >= 58 ? 6 : vol >= 40 ? 5 : 4);
  return clamp(want, Math.min(2, avail), avail);
}

/** RULE single-run: no run is planned more than 10% beyond the longest of the previous 30 days. Under 5 km the step is half a kilometre, over 25 km it is at most 2.5. */
export const nextLong = (longest30: number) => half(longest30 < 5 ? longest30 + 0.5 : Math.min(longest30 * 1.1, longest30 + 2.5) + 0.05);

const longPace = (m: PaceModel) => mid(m.long);
export const longCap = (goal: RaceDist, m: PaceModel, p: Profile) => half(Math.min(PEAK[goal].long, (Math.min(LONG_CAP_MIN, p.longMin) * 60) / longPace(m)));
const cadence = (p: Profile) => p.level === 'starting' || p.limitations.length > 1 || (p.birthYear && new Date(p.createdAt).getUTCFullYear() - p.birthYear >= 55) ? 3 : 4;

/** Weeks of preparation this runner needs before the distance, by running the progression rules forward. */
export function weeksNeeded(p: Profile, m: PaceModel, dist: RaceDist, state = initialState(p)): number | null {
  let { vol, long, rung } = state; const cad = cadence(p); const ready = readyFor(dist, m, p);
  if (longCap(dist, m, p) < ready.long) return null;
  let up = 0;
  for (let w = 0; w < 156; w++) {
    if (rung >= LADDER.length && long >= ready.long && vol >= ready.vol) return w + TAPER[dist];
    if (++up === cad) { up = 0; continue; }
    if (rung < LADDER.length) { rung++; if (rung === LADDER.length) { long = 4; vol = 12; } continue; }
    ({ vol, long } = grow(p, m, dist, vol, long));
  }
  return null;
}
/** Slower runners reach the time cap first, so readiness accepts 3 hours on their feet in place of the full distance. */
export function readyFor(dist: RaceDist, m: PaceModel, p: Profile) {
  const byTime = (180 * 60) / longPace(m);
  const volCap = weeklyTimeCap(p, m);
  return { long: half(Math.min(READY[dist].long, dist === 'marathon' ? Math.max(byTime, 22) : 99)), vol: Math.min(READY[dist].vol, volCap) };
}
function weeklyTimeCap(p: Profile, m: PaceModel) {
  const n = runDaysFor(p, 99, false);
  return ((p.weekdayMin * (n - 1) + Math.min(LONG_CAP_MIN, p.longMin)) * 60) / mid(m.easy);
}
/** RULE weekly-volume: grows by at most 8–10% or 1 km per running day, whichever is larger, and only as far as the long run needs. */
function grow(p: Profile, m: PaceModel, goal: RaceDist, vol: number, long: number, capLong = longCap(goal, m, p), capVol = peakVol(p, m, goal)) {
  const n = runDaysFor(p, vol, false);
  const l = Math.min(nextLong(long), Math.max(capLong, Math.min(long, longCap(goal, m, p))));
  const v = Math.min(Math.max(vol * GROW[p.level], vol + Math.min(n, 3)), Math.max(capVol, Math.min(vol, capVol)));
  return { long: Math.min(l, Math.max(long, half(v * (SHARE[n] + 0.12)))), vol: v };
}
const peakVol = (p: Profile, m: PaceModel, goal: RaceDist) => {
  const own = p.level === 'established' && p.assessment.weeksOff < 2 ? p.assessment.weeklyKm * 1.1 : 0;
  return Math.min(Math.max(PEAK[goal].vol[p.level], own), weeklyTimeCap(p, m), 110);
};

interface WeekSpec { phase: Phase; phaseWeek: number; phaseLen: number; raceIn?: number; goal: RaceDist; race?: { dist: RaceDist; date: ISODate; id?: string; primary: boolean; name: string } }

export interface Feasibility { status: 'ready' | 'tight' | 'short' | 'blocked'; needed: number | null; available: number; earliest?: ISODate; text: string }
export function feasibility(p: Profile, m: PaceModel, dist: RaceDist, date: ISODate, from: ISODate, state?: FitnessState): Feasibility {
  const needed = weeksNeeded(p, m, dist, state); const available = Math.max(0, Math.floor(diffDays(weekStart(from), date) / 7));
  if (needed === null) return { status: 'blocked', needed, available, text: `The longest session you can fit in is ${p.longMin} minutes. ${RACE_NAME[dist]} preparation needs more time than that on long-run day.` };
  const earliest = addDays(weekStart(from), (needed + 1) * 7 - 1);
  if (available >= needed + 3) return { status: 'ready', needed, available, earliest, text: `You have ${available} weeks. The progression rules need about ${needed}, so there is room for illness, travel or a repeated week.` };
  if (available >= needed) return { status: 'tight', needed, available, earliest, text: `You have ${available} weeks and need about ${needed}. That works, but leaves little room for interruptions.` };
  return { status: 'short', needed, available, earliest, text: `You have ${available} weeks. Building up without oversized jumps takes about ${needed}. Deferring the race or choosing a shorter distance is the safer option.` };
}

/** Lay out a phase for every week, from the dated races or a projected goal. */
function layout(inp: PlanInput, start: ISODate, n: number): { specs: WeekSpec[]; goalDate: ISODate; projected: boolean; warnings: string[] } {
  const { profile: p, pace: m } = inp; const warnings: string[] = [];
  const state = inp.state ?? initialState(p);
  const wk = (d: ISODate) => Math.floor(diffDays(start, d) / 7);
  let mains = inp.races.filter(r => r.primary && r.date >= inp.from && !r.resultSec).sort((a, b) => a.date.localeCompare(b.date)).map(r => ({ dist: r.dist, date: r.date, id: r.id as string | undefined, name: r.name, primary: true }));
  const projected = !mains.length;
  if (projected) {
    const need = weeksNeeded(p, m, p.goalDist, state);
    if (need === null) warnings.push(`With ${p.longMin} minutes available for the longest session, the plan builds as far as that allows and does not schedule a ${RACE_NAME[p.goalDist].toLowerCase()} date.`);
    const minimum = BLOCKS[p.goalDist].reduce((a, b) => a + b[1], 0) + TAPER[p.goalDist] + 1;
    // Two spare weeks for the interruptions a year always contains.
    const w = need === null ? 400 : Math.max(need + 2, minimum);
    // RULE race-season: in a hot-summer climate a projected half or full marathon falls between November and April.
    let at = w; if (p.hotSummers && RACE_KM[p.goalDist] > 15 && w < 390) while ([5, 6, 7, 8, 9, 10].includes(month(addDays(start, at * 7 + 5)))) at++;
    mains = [{ dist: p.goalDist, date: addDays(start, at * 7 + (p.availableDays.includes(p.longDay) ? p.longDay : 5)), id: undefined, name: RACE_NAME[p.goalDist], primary: true }];
  }
  const specs: WeekSpec[] = Array.from({ length: n }, () => ({ phase: 'base' as Phase, phaseWeek: 0, phaseLen: 0, goal: mains[mains.length - 1].dist }));
  let free = 0;
  for (const race of mains) {
    const r = wk(race.date); let w = r;
    const put = (i: number, phase: Phase) => { if (i >= free && i < n) { specs[i].phase = phase; specs[i].raceIn = r - i; } };
    for (let i = free; i < Math.min(r + 1, n); i++) specs[i].goal = race.dist;
    if (r < n && r >= 0) { specs[r].race = race; put(r, 'race'); }
    w = r - 1;
    for (let i = 1; i < TAPER[race.dist]; i++, w--) put(w, 'taper');
    for (const [ph, len] of BLOCKS[race.dist]) for (let i = 0; i < len; i++, w--) put(w, ph);
    for (let i = r + 1; i <= r + RECOVER[race.dist] && i < n; i++) if (i >= 0) specs[i].phase = 'recovery';
    free = Math.max(0, r + 1 + RECOVER[race.dist]);
  }
  for (const r of inp.races.filter(r => !r.primary && r.date >= inp.from && !r.resultSec)) {
    const w = wk(r.date); if (w >= 0 && w < n && !specs[w].race) specs[w].race = { dist: r.dist, date: r.date, id: r.id, primary: false, name: r.name };
  }
  for (const race of inp.races.filter(r => r.date >= inp.from && !r.resultSec)) {
    const f = feasibility(p, m, race.dist, race.date, inp.from, state);
    if (f.status === 'short' || f.status === 'blocked') warnings.push(`${race.name}: ${f.text}`);
  }
  return { specs, goalDate: mains[0].date, projected, warnings };
}

/** RULE day-spacing: choose running days with the most even gaps, keeping the long run where the runner asked for it. */
export function chooseRunDays(avail: number[], longDay: number, n: number): number[] {
  const long = avail.includes(longDay) ? longDay : avail[avail.length - 1];
  const rest = avail.filter(d => d !== long); let best: number[] = [long], score = Infinity;
  const pick = (i: number, cur: number[]) => {
    if (cur.length === n - 1) {
      const days = [...cur, long].sort((a, b) => a - b);
      let s = 0; days.forEach((d, j) => { const gap = (days[(j + 1) % days.length] - d + 7) % 7 || 7; s += (gap - 7 / n) ** 2; });
      if (days.includes((long + 6) % 7)) s += 0.8; // fresh legs for the long run
      if (days.includes((long + 1) % 7)) s += 0.5;
      if (s < score - 1e-9) { score = s; best = days; } return;
    }
    if (i < rest.length) { pick(i + 1, [...cur, rest[i]]); pick(i + 1, cur); }
  };
  pick(0, []); return best;
}
const gap = (a: number, b: number) => Math.min((a - b + 7) % 7, (b - a + 7) % 7);

export const PHASE_NAME: Record<Phase, string> = { foundation: 'Walk-run foundation', base: 'Aerobic base', endurance: 'Endurance', specific: 'Race-specific', peak: 'Peak', taper: 'Taper', race: 'Race week', recovery: 'Recovery' };
export const PHASE_ABOUT: Record<Phase, string> = {
  foundation: 'Running is added in short blocks so bones, tendons and calves can adapt. Progress is measured in minutes, not kilometres.',
  base: 'Easy volume and two strength sessions a week. This is the part that makes everything later possible.',
  endurance: 'The long run grows steadily and one session a week moves a little faster.',
  specific: 'Training starts to resemble the race: controlled work at race effort, and longer runs to practise fuelling.',
  peak: 'The biggest weeks of the plan. Strength drops to maintenance so the running can be absorbed.',
  taper: 'Volume falls by roughly half while a little intensity stays. Feeling restless is normal.',
  race: 'Short, easy runs, then the race.',
  recovery: 'Rest first, then easy movement. Nothing here needs to be earned or caught up.',
};
const FOCUS: Record<Phase, string> = { foundation: 'Finish each session feeling you could do one more block', base: 'Keep every run at a pace where you can talk', endurance: 'Protect the long run and keep the days around it easy', specific: 'Practise race effort and race fuelling', peak: 'Sleep and eat well; this is the heaviest load of the plan', taper: 'Do less than you feel like doing', race: 'Arrive rested', recovery: 'Let the legs come back in their own time' };

export function generatePlan(inp: PlanInput): Plan {
  const { profile: p, pace: m, from } = inp; const N = inp.weeks ?? WEEKS; const start = weekStart(from);
  const { specs, goalDate, projected, warnings } = layout(inp, start, N);
  const st0 = inp.state ?? initialState(p); let { vol, long, rung } = st0;
  const resume = inp.resume ?? 1; if (rung >= LADDER.length) { vol = Math.max(8, vol * resume); long = Math.max(3.5, long * resume); } else if (resume < 0.7) rung = Math.max(0, rung - 2);
  let hold = inp.hold ?? 0; const cad = cadence(p); let since = 0; let longHist: number[] = [long]; let sinceTest = 0; let quality = 0; let wave = 0;
  const weeks: PlanWeek[] = []; const sessions: PlannedSession[] = []; const milestones: Plan['milestones'] = []; const reached = new Set<RaceDist>();
  if (long >= 5) reached.add('5k'); if (long >= 10) reached.add('10k'); if (long >= 21) reached.add('half');
  let recLong = 0; let consolidated = rung >= LADDER.length ? 9 : 0;

  for (let i = 0; i < N; i++) {
    const s = specs[i]; const ws = addDays(start, i * 7); let phase: Phase = s.phase;
    const foundation = rung < LADDER.length && phase !== 'race' && phase !== 'recovery';
    if (foundation) phase = 'foundation';
    const goal = s.goal; const cap = longCap(goal, m, p); const pv = peakVol(p, m, goal);
    const nextSpecial = specs[i + 1] && ['taper', 'race', 'recovery'].includes(specs[i + 1].phase);
    since++;
    let recovery = false;
    const prevB = specs[i - 1]?.race; const afterRace = !!prevB && !prevB.primary && RACE_KM[prevB.dist] > 15;
    if (!['taper', 'race', 'recovery'].includes(phase) && afterRace) { recovery = true; since = 0; }
    else if (!['taper', 'race', 'recovery'].includes(phase) && since >= cad && !(nextSpecial && phase === 'peak')) { recovery = true; since = 0; }
    if (['taper', 'race', 'recovery'].includes(phase)) since = 0;

    let wkVol = vol, wkLong = long; let wkRung = rung; let held = false;
    if (foundation) {
      // RULE consolidation: a recovery week repeats the rung just completed instead of adding a new one.
      if (recovery) wkRung = Math.max(-2, rung - 1);
      else if (hold > 0) { hold--; held = true; }
      wkVol = 0; wkLong = 0;
    } else if (phase === 'race') { wkVol = vol * 0.35; wkLong = 0; }
    else if (phase === 'taper') { const left = s.raceIn!; const f = left >= 2 ? 0.72 : 0.52; wkVol = vol * f; wkLong = half(Math.min(long, cap) * (left >= 2 ? 0.62 : 0.42)); }
    else if (phase === 'recovery') {
      const wks = i - specs.slice(0, i).map(x => x.phase).lastIndexOf('race'); const g = specs[i - wks]?.race?.dist ?? '10k';
      const f = g === 'marathon' ? [0, 0.22, 0.38, 0.52][wks - 1] ?? 0.55 : g === 'half' ? [0.3, 0.5][wks - 1] ?? 0.5 : 0.5;
      wkVol = vol * f; wkLong = half(Math.min(wkVol * 0.42, long * 0.5)); if (wks > 1 && recLong) wkLong = Math.min(wkLong, nextLong(recLong)); recLong = wkLong;
      if (specs[i + 1]?.phase !== 'recovery') { vol = Math.max(10, vol * 0.68); long = Math.max(4.5, wkLong); longHist = [long]; consolidated = 2; }
    } else if (recovery) { wkVol = vol * 0.76; wkLong = half(long * 0.72); }
    else {
      const pc = phase === 'base' ? 0.62 : phase === 'endurance' ? 0.82 : phase === 'specific' ? 0.95 : 1;
      const vc = phase === 'base' ? 0.76 : phase === 'endurance' ? 0.88 : phase === 'specific' ? 0.96 : 1;
      if (hold > 0 || i === 0 && !inp.state) { if (hold > 0) hold--; }
      else { const g = grow(p, m, goal, vol, long, Math.max(half(cap * pc), Math.min(5, cap)), Math.max(pv * vc, Math.min(vol, pv))); vol = g.vol; long = Math.min(g.long, nextLong(Math.max(...longHist.slice(-4)))); }
      wkVol = vol; wkLong = long;
      // RULE long-run-wave: near the race ceiling, or once a phase ceiling is reached, alternate big and moderate long runs rather than stacking big ones.
      const ceiling = half(cap * pc); const big = phase === 'peak' || phase === 'specific' ? long >= cap * 0.8 && long >= 16 : long >= ceiling && long >= 12;
      if (big) { wave++; if (wave % 2 === 0) wkLong = half(long * 0.78); }
      consolidated++;
    }
    if (!foundation && wkLong) longHist.push(wkLong);

    const nRun = phase === 'recovery' && wkVol === 0 ? 0 : phase === 'race' ? Math.min(3, p.availableDays.length) : phase === 'recovery' ? Math.min(3, p.availableDays.length) : runDaysFor(p, wkVol || 0, foundation);
    const heat = p.hotSummers && [6, 7, 8, 9].includes(month(addDays(ws, 3)));
    sinceTest++;
    const testDue = recovery && !foundation && sinceTest >= 9 && !(s.raceIn !== undefined && s.raceIn <= 6);
    if (testDue) sinceTest = 0;
    if (!recovery && !foundation) quality++;

    const wkSess = composeWeek({ inp, p, m, ws, i, phase, recovery, foundation, rung: Math.min(wkRung, LADDER.length - 1), vol: wkVol, long: wkLong, nRun, goal, race: s.race, testDue, quality, consolidated, raceIn: s.raceIn, phaseP: 0, reached, milestones });
    sessions.push(...wkSess);
    const runs = wkSess.filter(x => isRun(x.type)); const km = round(runs.reduce((a, x) => a + x.km, 0));
    weeks.push({ index: i, start: ws, phase, phaseWeek: 0, phaseLen: 0, recovery, km, longKm: round(Math.max(0, ...runs.map(x => x.km))), min: Math.round(wkSess.reduce((a, x) => a + (x.optional ? 0 : x.min), 0)), heat,
      focus: recovery ? 'A lighter week so the last block can settle in' : FOCUS[phase],
      note: heat && phase !== 'recovery' ? 'Hot season. Plan for before sunrise or a treadmill, and judge effort by breathing rather than pace.' : undefined });

    // RULE honest-volume: progress from what was actually scheduled, not from a target the week could not hold.
    if (!foundation && !recovery && !['taper', 'race', 'recovery'].includes(phase) && !s.race && km < vol * 0.97) vol = Math.max(8, km * 1.03);
    if (foundation && !recovery) { if (!held) rung++; if (rung >= LADDER.length) { long = Math.max(4, RUNG_KM(11, mid(m.easy))); vol = long * 3; longHist = [long]; sinceTest = 4; milestonePush(milestones, reached, '5k', false, ws); } }
  }
  // phase week numbering
  for (let i = 0; i < weeks.length;) { let j = i; while (j < weeks.length && weeks[j].phase === weeks[i].phase) j++; for (let k = i; k < j; k++) { weeks[k].phaseWeek = k - i + 1; weeks[k].phaseLen = j - i; } i = j; }
  if (projected && diffDays(start, goalDate) / 7 < 390 && !milestones.some(x => x.dist === p.goalDist)) milestones.push({ dist: p.goalDist, date: goalDate, kind: 'projected' });
  milestones.sort((a, b) => a.date.localeCompare(b.date));
  applyBlocks(sessions, inp.blocks, p);
  const live = sessions.filter(x => x.date >= from).sort((a, b) => a.date.localeCompare(b.date) || (a.type === 'strength' ? 1 : 0) - (b.type === 'strength' ? 1 : 0));
  if (from > start) weeks[0] = tally(weeks[0], live);
  return { id: `plan-${from}`, version: ENGINE_VERSION, createdAt: new Date().toISOString(), startDate: start, goal: p.goalDist, goalDate, goalProjected: projected, weeks, sessions: live, milestones, warnings };
}
/** Recount a week from the sessions it really contains, used when a plan starts or is rebuilt mid-week. */
export function tally(w: PlanWeek, sessions: PlannedSession[]): PlanWeek { const x = sessions.filter(s => weekStart(s.date) === w.start); const r = x.filter(s => isRun(s.type)); return { ...w, km: round(r.reduce((a, s) => a + s.km, 0)), longKm: round(Math.max(0, ...r.map(s => s.km))), min: Math.round(x.reduce((a, s) => a + (s.optional ? 0 : s.min), 0)) }; }
function milestonePush(ms: Plan['milestones'], reached: Set<RaceDist>, dist: RaceDist, done: boolean, date: ISODate) { if (done && !reached.has(dist)) { reached.add(dist); ms.push({ dist, date, kind: 'milestone' }); } }

interface WeekCtx { inp: PlanInput; p: Profile; m: PaceModel; ws: ISODate; i: number; phase: Phase; recovery: boolean; foundation: boolean; rung: number; vol: number; long: number; nRun: number; goal: RaceDist; race?: WeekSpec['race']; testDue: boolean; quality: number; consolidated: number; raceIn?: number; phaseP: number; reached: Set<RaceDist>; milestones: Plan['milestones'] }

function composeWeek(c: WeekCtx): PlannedSession[] {
  const { p, m, ws, phase } = c; const out: PlannedSession[] = []; const avail = [...p.availableDays].sort((a, b) => a - b);
  const mk = (day: number, o: Partial<PlannedSession> & Pick<PlannedSession, 'type' | 'title' | 'objective'>): PlannedSession => {
    const date = addDays(ws, day);
    const s: PlannedSession = { id: `${date}-${o.type}${o.raceId ? '-' + o.raceId : ''}`, date, phase, week: c.i, km: 0, min: 0, rpe: [2, 3], segments: [], alternatives: [], status: 'planned', ...o };
    if (s.segments.length && !s.min) s.min = Math.round(s.segments.reduce((a, g) => a + (g.sec ?? (g.km! * (g.pace ? mid(g.pace) : mid(m.easy)))), 0) / 60);
    if (s.segments.length && !s.km) s.km = round(s.segments.reduce((a, g) => a + (g.km ?? (g.sec! / (g.kind === 'walk' ? 690 : g.pace ? mid(g.pace) : mid(m.easy)))), 0));
    if (isRun(s.type) || s.type === 'walk') Object.assign(s, pickRoutines(p, s, phase));
    out.push(s); return s;
  };
  const raceDay = c.race ? dow(c.race.date) : -1;
  let days = c.nRun ? chooseRunDays(avail, p.longDay, Math.max(1, c.nRun)) : [];
  const longDay = days.includes(p.longDay) ? p.longDay : days[days.length - 1];

  if (c.race && (phase === 'race' || !c.race.primary)) {
    const early = avail.filter(d => d < raceDay - 1); const before = [early[early.length - 1], early.filter(d => d < early[early.length - 1] - 1).pop()].filter((d): d is number => d !== undefined);
    const r = c.race; const km = RACE_KM[r.dist];
    if (phase === 'race') days = [...before].slice(0, 2); else days = days.filter(d => d < raceDay - 1);
    days.forEach((d, k) => mk(d, easyRun(m, half(Math.max(3, Math.min(6, (c.vol || 15) * 0.3))), k === 0 && p.level !== 'starting' ? 4 : 0, 'easy', 'Keep the legs moving without adding any fatigue.')));
    mk(raceDay, { type: 'race', title: r.name, objective: r.primary ? `Your ${RACE_NAME[r.dist].toLowerCase()}. Start slower than feels natural and settle into your plan.` : 'A race inside the plan. Run it at a controlled effort and use it to practise your morning routine.', km, rpe: r.dist === 'marathon' ? [6, 8] : [7, 9], key: true, raceId: r.id, segments: [{ kind: 'steady', label: RACE_NAME[r.dist], km, rpe: 7, pace: r.dist === 'marathon' ? m.mp : r.dist === 'half' ? m.tempo : m.threshold }], alternatives: ['Defer the race if you are ill, or in pain that changes how you run.'] });
    c.milestones.push({ dist: r.dist, date: r.date, kind: r.id ? 'race' : 'projected' }); c.reached.add(r.dist);
    if (phase !== 'race' && raceDay < 6) { /* the rest of the week stays free */ }
    addSupport(c, out, mk, raceDay); return out;
  }

  if (c.foundation) {
    if (c.rung < 0) {
      days.forEach(d => mk(d, { type: 'walk', title: 'Brisk walk', objective: 'Build the habit and prepare feet, shins and hips for running.', rpe: [2, 4], segments: [{ kind: 'walk', label: 'Easy walk', sec: 300, rpe: 2 }, { kind: 'walk', label: 'Brisk walk', sec: (c.rung === -2 ? 15 : 20) * 60, rpe: 4 }, { kind: 'walk', label: 'Easy walk', sec: 300, rpe: 2 }], alternatives: ['Split it into two shorter walks on a busy day.'], key: true }));
    } else {
      const [n, run, walk] = LADDER[c.rung]; const segs: Segment[] = [{ kind: 'walk', label: 'Brisk walk', sec: 300, rpe: 3 }];
      for (let k = 0; k < n; k++) { segs.push({ kind: 'easy', label: n > 1 ? `Run ${k + 1} of ${n}` : 'Run', sec: run * 60, rpe: 4 }); if (walk && k < n - 1) segs.push({ kind: 'walk', label: 'Walk', sec: walk * 60, rpe: 2 }); }
      segs.push({ kind: 'walk', label: 'Easy walk', sec: 300, rpe: 2 });
      const title = n > 1 ? `Walk-run ${n} × ${run} min` : `${run} minutes continuous`;
      days.forEach(d => mk(d, { type: 'walkrun', title, objective: n > 1 ? `${n * run} minutes of running, broken up so each block stays relaxed.` : 'Run without stopping at a pace where you can still talk.', rpe: [3, 4], pace: m.measured ? m.easy : undefined, segments: segs.map(x => x.kind === 'easy' && m.measured ? { ...x, pace: m.easy } : x), key: d === longDay, alternatives: ['Run slower, or add 30 seconds to each walk break, if you cannot speak in sentences.', 'Treadmill at 1% incline works equally well.'] }));
    }
    addSupport(c, out, mk); return out;
  }
  if (phase === 'recovery' && !c.nRun) {
    [1, 3, 5].filter(d => avail.includes(d) || d === 5).forEach(d => mk(d, { type: 'walk', title: 'Easy walk', objective: 'Gentle movement to bring blood to tired legs. Skip it freely.', optional: true, segments: [{ kind: 'walk', label: 'Easy walk', sec: 1500, rpe: 2 }], alternatives: ['Rest instead.'] }));
    addSupport(c, out, mk); return out;
  }

  // Quality placement: at least two days from the long run, and two days apart.
  const nonLong = days.filter(d => d !== longDay);
  let nq = 0;
  const lvl = p.level; const spaced = nonLong.filter(d => gap(d, longDay) >= 2);
  if (!c.recovery && phase !== 'recovery') {
    if (lvl === 'established') nq = phase === 'taper' ? 1 : phase === 'base' ? 1 : c.nRun >= 5 ? 2 : 1;
    else if (lvl === 'building') nq = phase === 'base' ? (c.consolidated > 7 && c.quality % 2 === 0 ? 1 : 0) : c.consolidated > 4 ? 1 : 0;
    else nq = phase !== 'base' && c.consolidated > 7 ? 1 : 0; // RULE quality-gate
    if (p.limitations.some(a => ['achilles', 'shin', 'foot'].includes(a)) && nq > 1) nq = 1;
    if (c.nRun <= 2 || c.long < (lvl === 'starting' ? 6 : 7) || lvl === 'established' && c.long < 9) nq = 0;
    if (c.long >= 24) nq = Math.min(nq, 1); // RULE one-hard-thing: big long runs share the week with one faster session
  }
  const qDays: number[] = [];
  for (const d of [...spaced].sort((a, b) => gap(b, longDay) - gap(a, longDay) || a - b)) if (qDays.length < nq && qDays.every(q => gap(q, d) >= 2)) qDays.push(d);
  // With 10+ km of marathon-pace work inside the long run, the second quality day becomes easy.
  const mpLong = c.goal === 'marathon' && (phase === 'specific' || phase === 'peak') && lvl !== 'starting' && !c.recovery && c.long >= 18 && c.quality % 2 === 0;
  if (mpLong && qDays.length > 1) qDays.pop();

  const qs = qDays.map((d, k) => mk(d, qualityRun(c, k)));
  const testDay = c.testDue ? (spaced[0] ?? nonLong[0]) : undefined;
  if (testDay !== undefined) mk(testDay, assessmentRun(m, c.long));
  const qKm = qs.reduce((a, x) => a + x.km, 0) + (testDay !== undefined ? out[out.length - 1].km : 0);
  const easyDays = nonLong.filter(d => !qDays.includes(d) && d !== testDay);
  const maxEasy = (p.weekdayMin * 60) / mid(m.easy); const minEasy = Math.min(3, maxEasy);
  const longKm = nonLong.length || c.long ? Math.min(c.long, longCap('marathon', m, p)) : 0;
  const each = easyDays.length ? clamp((c.vol - longKm - qKm) / easyDays.length, minEasy, Math.min(maxEasy, Math.max(longKm * 0.8, 4))) : 0;
  easyDays.forEach((d, k) => {
    const afterLong = (d - longDay + 7) % 7 === 1; const kmX = half(each * (afterLong ? 0.85 : easyDays.length > 2 && k === 1 ? 1.1 : 1)) || half(each) || 3;
    const strides = !c.recovery && phase !== 'recovery' && k === 0 && (lvl === 'established' || (c.consolidated > 3 && lvl === 'building') || c.consolidated > 6) && !p.limitations.includes('hamstring') ? (lvl === 'established' ? 6 : 4) : 0;
    mk(d, afterLong && c.nRun >= 5 ? easyRun(m, Math.min(kmX, 8), 0, 'recovery', 'Loosen up after the long run. Slower than easy is right.') : easyRun(m, kmX, strides, 'easy', strides ? 'Aerobic volume, with a few relaxed strides to keep your stride quick.' : 'Aerobic volume at a pace you could talk through.'));
  });
  if (longKm >= 3) {
    let ms: RaceDist | undefined; for (const [d, k] of [['5k', 5], ['10k', 10], ['half', 21]] as [RaceDist, number][]) if (longKm >= k && !c.reached.has(d)) { ms = d; c.reached.add(d); c.milestones.push({ dist: d, date: addDays(ws, longDay), kind: 'milestone' }); }
    const mpKm = mpLong ? half(clamp(longKm * (phase === 'peak' ? 0.48 : 0.36), 5, phase === 'peak' ? 16 : 12)) : 0;
    const prog = !mpKm && lvl === 'established' && !c.recovery && phase === 'endurance' && c.quality % 3 === 0;
    const segs: Segment[] = mpKm ? [{ kind: 'easy', label: 'Easy', km: round(longKm - mpKm - 2), rpe: 3, pace: pc(m, m.long) }, { kind: 'steady', label: 'Marathon effort', km: mpKm, rpe: 6, pace: pc(m, m.mp) }, { kind: 'easy', label: 'Easy', km: 2, rpe: 3, pace: pc(m, m.long) }]
      : prog ? [{ kind: 'easy', label: 'Easy', km: round(longKm * 0.75), rpe: 3, pace: pc(m, m.long) }, { kind: 'steady', label: 'Steady finish', km: round(longKm * 0.25), rpe: 5, pace: pc(m, m.mp) }]
      : [{ kind: 'easy', label: 'Long run', km: longKm, rpe: 4, pace: pc(m, m.long) }];
    const long90 = (longKm * longPace(m)) / 60 >= 90;
    mk(longDay, { type: 'long', title: ms ? `Long run, first ${RACE_NAME[ms].toLowerCase()}${ms === 'half' ? ' distance' : ''}` : mpKm ? 'Long run with marathon effort' : prog ? 'Long run, steady finish' : 'Long run', km: longKm, rpe: mpKm ? [4, 6] : [3, 5], pace: pc(m, m.long), segments: segs, key: true,
      objective: ms ? `The first time the plan reaches ${RACE_NAME[ms].toLowerCase()}. Go slowly and enjoy it; it is not a race.` : mpKm ? 'Practise race effort on tired legs, and practise your race fuelling with it.' : c.recovery ? 'A shorter long run that keeps the routine while you recover.' : long90 ? 'Endurance, and a rehearsal for eating and drinking on the move.' : 'Endurance. Time on your feet matters more than pace.',
      alternatives: ['Add a one-minute walk every ten minutes. It keeps the endurance benefit and lowers the strain.', p.hotSummers ? 'In heat, start before sunrise, or run it on a treadmill in two halves with a short break.' : 'Split it across a treadmill and outdoors if the weather turns.'] });
  }
  addSupport(c, out, mk, undefined, longDay, qDays); return out;
}
const pc = (m: PaceModel, r: [number, number]) => m.measured ? r : undefined;

type Mk = (day: number, o: Partial<PlannedSession> & Pick<PlannedSession, 'type' | 'title' | 'objective'>) => PlannedSession;
type Spec = Partial<PlannedSession> & Pick<PlannedSession, 'type' | 'title' | 'objective'>;

function easyRun(m: PaceModel, km: number, strides: number, type: 'easy' | 'recovery', objective: string): Spec {
  const pace = pc(m, type === 'easy' ? m.easy : m.recovery); const segs: Segment[] = [{ kind: 'easy', label: type === 'easy' ? 'Easy run' : 'Recovery run', km, rpe: type === 'easy' ? 3 : 2, pace }];
  for (let k = 0; k < strides; k++) segs.push({ kind: 'stride', label: `Stride ${k + 1} of ${strides}`, sec: 20, rpe: 7, pace: pc(m, m.stride) }, { kind: 'float', label: 'Walk or jog', sec: 70, rpe: 2 });
  return { type, title: type === 'recovery' ? 'Recovery run' : strides ? `Easy run and ${strides} strides` : 'Easy run', objective, km, rpe: type === 'easy' ? [3, 4] : [2, 3], pace, segments: segs, min: Math.round((km * mid(type === 'easy' ? m.easy : m.recovery)) / 60 + strides * 1.5),
    alternatives: ['Swap for 40 minutes of cycling, swimming or elliptical at the same easy effort.', 'Shorten it to 20 minutes if time is tight. That still counts.'] };
}
function assessmentRun(m: PaceModel, long: number): Spec {
  const km = long >= 7 ? 5 : 3;
  return { type: 'assessment', title: `${km} km test run`, objective: 'An even, hard but controlled effort to update your paces. Do it only if you feel fresh.', rpe: [7, 8], key: true,
    segments: [{ kind: 'warm', label: 'Easy running', sec: 720, rpe: 3, pace: pc(m, m.easy) }, { kind: 'hard', label: `${km} km, evenly paced`, km, rpe: 8 }, { kind: 'cool', label: 'Easy running or walking', sec: 480, rpe: 2 }], alternatives: ['Run easy instead if you are tired, sore or it is hot. A slow result in heat tells you nothing useful.'] };
}
/** RULE quality-rotation: which faster session, by phase and goal. Volume grows with each repeat, inside a fixed range. */
function qualityRun(c: WeekCtx, slot: number): Spec {
  const { m, p, phase, goal } = c; const s = p.level === 'starting' ? 0 : p.level === 'building' ? 1 : 2; const step = Math.min(3, Math.floor(c.quality / 6)); const q = c.quality + slot;
  const wu: Segment = { kind: 'warm', label: 'Easy running', sec: 720, rpe: 3, pace: pc(m, m.easy) }; const cd: Segment = { kind: 'cool', label: 'Easy running', sec: 480, rpe: 2, pace: pc(m, m.recovery) };
  const reps = (n: number, hard: Omit<Segment, 'label'>, float: Omit<Segment, 'label'>, name = 'Rep') => { const o: Segment[] = []; for (let k = 1; k <= n; k++) { o.push({ ...hard, label: `${name} ${k} of ${n}` }); if (k < n) o.push({ ...float, label: float.kind === 'walk' ? 'Walk back down' : 'Easy jog' }); } return o; };
  const alt = ['Run it on a treadmill when it is hot; effort is the target, not speed.', 'Turn it into an easy run if you are not recovered. One missed fast session costs nothing.'];
  if (phase === 'taper') return { type: 'threshold', title: 'Short sharpener', objective: 'A reminder of race rhythm with almost no fatigue.', rpe: [6, 7], pace: pc(m, m.threshold), segments: [wu, ...reps(4, { kind: 'hard', sec: 120, rpe: 7, pace: pc(m, m.threshold) }, { kind: 'float', sec: 90, rpe: 2 }), cd], alternatives: alt, key: false };
  const menu: SessionType[] = s === 0 ? ['fartlek', 'progression'] : phase === 'base' ? (s === 2 ? ['hills', 'fartlek', 'threshold'] : ['fartlek', 'hills'])
    : phase === 'endurance' ? (goal === '5k' ? ['interval', 'threshold'] : ['threshold', 'hills', 'tempo']) : goal === '5k' || goal === '10k' ? ['interval', 'threshold', 'interval', 'tempo'] : goal === 'half' ? ['threshold', 'tempo', 'interval'] : ['tempo', 'threshold', 'threshold', 'interval'];
  let t = menu[q % menu.length]; if (t === 'hills' && (p.limitations.includes('achilles') || p.place === 'indoor')) t = 'threshold';
  switch (t) {
    case 'fartlek': { const n = 6 + step + s; return { type: 'fartlek', title: `Fartlek ${n} × 1 min`, objective: 'A first taste of quicker running, by feel and without watching a pace.', rpe: [6, 7], segments: [wu, ...reps(n, { kind: 'hard', sec: 60, rpe: 7 }, { kind: 'float', sec: s ? 90 : 120, rpe: 2 }, 'Quicker'), cd], alternatives: alt, key: true }; }
    case 'progression': return { type: 'progression', title: 'Progression run', objective: 'Finish faster than you start. Teaches patience and pacing.', rpe: [3, 6], segments: [{ kind: 'easy', label: 'Easy', sec: 720 + step * 60, rpe: 3, pace: pc(m, m.easy) }, { kind: 'easy', label: 'A little quicker', sec: 600 + step * 60, rpe: 4, pace: pc(m, m.long) }, { kind: 'steady', label: 'Steady', sec: 420 + step * 60, rpe: 6, pace: pc(m, m.mp) }, { kind: 'cool', label: 'Easy running', sec: 300, rpe: 2 }], alternatives: alt, key: true };
    case 'hills': { const n = Math.min(8, 5 + s + step); return { type: 'hills', title: `Hills ${n} × 45 s`, objective: 'Strength and power with less impact than flat speed work.', rpe: [7, 8], segments: [wu, ...reps(n, { kind: 'hard', sec: 45, rpe: 8 }, { kind: 'walk', sec: 105, rpe: 2 }, 'Uphill'), cd], alternatives: ['No hills nearby: use a parking ramp, a bridge, or a treadmill at 5–6%.', alt[1]], key: true }; }
    case 'tempo': { const min = Math.min(28, 12 + s * 4 + step * 3); return { type: 'tempo', title: `Tempo ${min} min`, objective: 'Hold a comfortably hard effort. Raises the pace you can keep going at.', rpe: [6, 7], pace: pc(m, m.tempo), segments: [wu, { kind: 'steady', label: 'Tempo', sec: min * 60, rpe: 6, pace: pc(m, m.tempo) }, cd], alternatives: alt, key: true }; }
    case 'interval': { const n = Math.min(c.vol >= 45 ? 6 : 5, 4 + Math.min(step, 2)); const sec = goal === 'marathon' || goal === 'half' ? 180 : s === 2 ? 180 : 150; return { type: 'interval', title: `Intervals ${n} × ${sec === 180 ? '3' : '2½'} min`, objective: 'Hard, even repetitions that lift your aerobic ceiling.', rpe: [8, 9], pace: pc(m, m.interval), segments: [wu, ...reps(n, { kind: 'hard', sec, rpe: 8, pace: pc(m, m.interval) }, { kind: 'float', sec: sec - 30, rpe: 2 }), cd], alternatives: alt, key: true }; }
    default: { const n = Math.min(4, 2 + (s === 2 ? 1 : 0) + Math.min(step, 2)); const min = s === 2 && c.vol >= 50 ? 8 : 6; return { type: 'threshold', title: `Threshold ${n} × ${min} min`, objective: 'Threshold work in pieces, so quality stays high and strain stays low.', rpe: [7, 7], pace: pc(m, m.threshold), segments: [wu, ...reps(n, { kind: 'hard', sec: min * 60, rpe: 7, pace: pc(m, m.threshold) }, { kind: 'float', sec: 120, rpe: 2 }), cd], alternatives: alt, key: true }; }
  }
}

/** RULE strength-placement plus walking, cross-training, mobility and rest on the remaining days. */
function addSupport(c: WeekCtx, out: PlannedSession[], mk: Mk, raceDay?: number, longDay = c.p.longDay, qDays: number[] = []) {
  const { p, phase, recovery } = c; const avail = p.availableDays; const runs = new Map(out.filter(s => isRun(s.type) || s.type === 'walk').map(s => [dow(s.date), s]));
  let n = phase === 'race' ? 0 : phase === 'recovery' ? (c.vol > 0 ? 1 : 0) : phase === 'taper' ? 1 : phase === 'peak' || recovery ? 1 : phase === 'specific' ? (p.level === 'established' ? 2 : 1) : 2;
  if (raceDay !== undefined) n = 0;
  const hard = new Set([longDay, ...qDays]); const placed: number[] = [];
  const score = (d: number) => {
    let s = 0; if (d === longDay) return 99; if (raceDay !== undefined && d >= raceDay - 3) return 99;
    if (hard.has((d + 1) % 7)) s += (d + 1) % 7 === longDay ? 14 : 7; // never tire legs the day before a key run
    if (placed.some(x => gap(x, d) < 2)) s += 20;
    if ((d - longDay + 7) % 7 === 1) s += 3;
    if (!avail.includes(d)) s += 9;
    if (qDays.includes(d)) s += 1.5; else if (runs.has(d)) s += 1;
    return s;
  };
  for (let k = 0; k < n; k++) { const d = [0, 1, 2, 3, 4, 5, 6].filter(x => !placed.includes(x)).sort((a, b) => score(a) - score(b) || a - b)[0]; if (score(d) < 20) placed.push(d); }
  placed.sort((a, b) => a - b).forEach((d, k) => {
    const st = buildStrength(p, phase, recovery, c.i, k);
    mk(d, { type: 'strength', title: st.title, objective: st.objective, min: st.min, rpe: st.rpe, strength: st.plan, warmup: 'strength-prep', alternatives: [runs.has(d) ? 'Do it after the run, or at least six hours apart.' : 'Move it to any day that is not the day before your long run.', 'Short on time: do the first three exercises only.'] });
  });
  const used = new Set(out.map(s => dow(s.date))); const free = [0, 1, 2, 3, 4, 5, 6].filter(d => !used.has(d) && (raceDay === undefined || d < raceDay || phase === 'race'));
  // Walks keep low-volume runners moving; cross-training suits those with days to spare.
  const crossOk = !recovery && !['taper', 'race', 'recovery'].includes(phase) && free.length >= 3;
  if (crossOk) { const d = free.filter(x => avail.includes(x) && !hard.has((x + 1) % 7)).sort((a, b) => gap(b, longDay) - gap(a, longDay))[0]; if (d !== undefined) { free.splice(free.indexOf(d), 1);
    if (c.foundation) mk(d, { type: 'walk', title: 'Easy walk', objective: 'Extra time on your feet without running impact.', optional: true, rpe: [2, 3], segments: [{ kind: 'walk', label: 'Easy walk', sec: 1800, rpe: 3 }], alternatives: ['Rest if your legs feel heavy.'] });
    else mk(d, { type: 'cross', title: 'Cross-training', objective: 'Aerobic work with no impact: bike, swim, row or elliptical.', optional: true, min: p.level === 'established' ? 45 : 35, rpe: [3, 4], alternatives: ['A brisk walk does the same job.', 'Skip it if the week already feels full.'] }); } }
  const mob = free.filter(d => d === (longDay + 1) % 7)[0] ?? free[0];
  if (mob !== undefined && !(phase === 'race' && c.race && mob >= dow(c.race.date))) { const rtn = p.equipment.includes('roller') && recovery ? 'roll' : c.i % 2 ? 'hips-ankles' : 'rest-day'; mk(mob, { type: 'mobility', title: rtn === 'roll' ? 'Foam rolling' : 'Rest day mobility', objective: 'Ten quiet minutes. The rest of the day is for recovery.', optional: true, min: rtn === 'roll' ? 9 : 11, rpe: [1, 2], routine: rtn, alternatives: ['Skip it and rest. That is a complete rest day too.'] }); free.splice(free.indexOf(mob), 1); }
  free.forEach(d => mk(d, { type: 'rest', title: 'Rest', objective: 'No training. Fitness is built from the work you recover from.', rpe: [0, 0] }));
}

/** Pauses remove sessions. Unavailable days move a key session to a free day in the same week, or drop it; nothing is stacked. */
export function applyBlocks(sessions: PlannedSession[], blocks: Block[], p: Pick<Profile, 'longDay'>) {
  const inside = (d: ISODate, b: Block) => d >= b.from && d <= b.to;
  for (const b of blocks.filter(x => x.kind === 'pause')) for (const s of sessions) if (inside(s.date, b) && s.type !== 'rest' && s.type !== 'race' && s.status === 'planned') { toRest(s, `Training paused: ${b.title.toLowerCase()}.`); }
  const off = (d: ISODate) => blocks.some(b => b.kind === 'unavailable' && inside(d, b));
  for (const s of [...sessions]) {
    if (!off(s.date) || s.type === 'rest' || s.type === 'race' || s.status !== 'planned') continue;
    const ws = weekStart(s.date); const wk = sessions.filter(x => weekStart(x.date) === ws);
    const load = (d: ISODate) => wk.filter(x => x.date === d && x.type !== 'rest' && x.type !== 'mobility');
    const cand = s.key ? [0, 1, 2, 3, 4, 5, 6].map(i => addDays(ws, i)).filter(d => !off(d) && !blocks.some(b => b.kind === 'pause' && inside(d, b)) && !load(d).some(x => isRun(x.type)))
      .filter(d => !wk.some(x => x !== s && (x.type === 'long' || isQuality(x.type)) && Math.abs(diffDays(x.date, d)) < 2)).sort((a, b) => Math.abs(diffDays(s.date, a)) - Math.abs(diffDays(s.date, b))) : [];
    if (cand[0]) { const old = s.date; s.origDate = old; s.date = cand[0]; s.modified = true; s.note = 'Moved because the original day is unavailable.'; const r = sessions.find(x => x.date === cand[0] && (x.type === 'rest' || x.type === 'mobility') && x !== s); if (r) r.date = old; }
    else toRest(s, 'Dropped because the day is unavailable. It does not need to be made up.');
  }
  void p;
}
export function toRest(s: PlannedSession, note: string) { Object.assign(s, { type: 'rest', title: 'Rest', objective: 'No training scheduled.', km: 0, min: 0, rpe: [0, 0], segments: [], strength: undefined, routine: undefined, warmup: undefined, cooldown: undefined, key: false, optional: false, alternatives: [], modified: true, note }); }
export { paceFor };
