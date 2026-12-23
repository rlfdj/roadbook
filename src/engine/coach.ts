/**
 * Coaching rules. Each rule reads recorded data, and returns a recommendation with its evidence and an optional change to the plan.
 * Nothing is applied without the runner's agreement. Safety rules always come first and silence progression advice.
 */
import { addDays, diffDays, fmtDay, weekStart } from './dates';
import { between, completion, isHard, loadView, longestRun, runKm } from './load';
import { feasibility, LADDER, type FitnessState } from './plan';
import type { PaceModel } from './paces';
import { isQuality, isRun, RACE_NAME, type Activity, type Block, type CheckIn, type DayStat, type ISODate, type PainLog, type Plan, type PlannedSession, type Profile, type Race } from './types';

export type CoachOp =
  | { kind: 'ease-week'; from: ISODate; factor: number; dropQuality: boolean }
  | { kind: 'trim-long'; id: string; km: number }
  | { kind: 'repeat-week' } | { kind: 'regenerate'; resume: number }
  | { kind: 'hold-running'; from: ISODate; days: number; reason: string }
  | { kind: 'swap-easy'; from: ISODate; to: ISODate }
  | { kind: 'reassess' } | { kind: 'goal' };
export interface Rec { id: string; level: 'stop' | 'act' | 'consider' | 'info'; title: string; why: string; evidence: string[]; action?: { label: string; op: CoachOp } }
export interface CoachInput { today: ISODate; profile: Profile; plan: Plan; activities: Activity[]; checkins: CheckIn[]; pains: PainLog[]; stats: DayStat[]; races: Race[]; blocks: Block[]; pace: PaceModel }
const n1 = (x: number) => (Math.round(x * 10) / 10).toString();

export function coach(c: CoachInput): Rec[] {
  const { today, plan, profile: p } = c; const out: Rec[] = []; const runs = c.activities.filter(a => isRun(a.type)).sort((a, b) => a.date.localeCompare(b.date));
  const last = runs[runs.length - 1]; const planAge = diffDays(c.profile.startDate, today); const ck = [...c.checkins].sort((a, b) => b.date.localeCompare(a.date)); const recent = ck.filter(x => diffDays(x.date, today) <= 6);
  const next = plan.sessions.filter(s => s.date >= today && s.status === 'planned'); const nextRun = next.find(s => isRun(s.type)); const paused = c.blocks.find(b => b.kind === 'pause' && b.from <= today && b.to >= today);

  // 1 Red flags
  const red = ck.find(x => x.redFlags.length && diffDays(x.date, today) <= 14);
  if (red) { out.push({ id: `red-${red.date}`, level: 'stop', title: 'Get medical advice before you train', why: 'You reported a symptom that needs a professional opinion. Training advice is paused until you have had it checked.', evidence: [...red.redFlags, `Reported on ${fmtDay(red.date)}`], action: { label: 'Clear the next 7 days', op: { kind: 'hold-running', from: today, days: 7, reason: 'Waiting for medical advice' } } }); return out; }
  // 2 Illness
  const ill = ck[0]?.illness === 'chest-fever' && diffDays(ck[0].date, today) <= 3;
  if (ill && !paused) out.push({ id: `ill-${ck[0].date}`, level: 'stop', title: 'Pause until you are well', why: 'Exercising with a fever or chest symptoms can prolong the illness. A week off costs very little fitness.', evidence: [`Fever or chest symptoms on ${fmtDay(ck[0].date)}`], action: { label: 'Clear the next 4 days', op: { kind: 'hold-running', from: today, days: 4, reason: 'Illness' } } });
  // 3 Pain
  const pl = [...c.pains.map(x => ({ date: x.date, area: x.area, score: x.score, gait: x.gait, rest: x.when === 'rest' || x.when === 'morning' })), ...c.activities.filter(a => a.pain).map(a => ({ date: a.date, area: a.pain!.area, score: a.pain!.score, gait: !!a.pain!.gait, rest: false })), ...c.checkins.filter(x => x.pain > 0 && x.painArea).map(x => ({ date: x.date, area: x.painArea!, score: x.pain, gait: x.gait, rest: false }))].filter(x => diffDays(x.date, today) <= 14 && diffDays(x.date, today) >= 0);
  const sharp = pl.filter(x => diffDays(x.date, today) <= 4 && (x.gait || x.score >= 6)); const areas = new Map<string, Set<string>>(); pl.filter(x => x.score >= 2).forEach(x => (areas.get(x.area) ?? areas.set(x.area, new Set()).get(x.area)!).add(x.date));
  const rep = [...areas].find(([, d]) => d.size >= 3);
  if (sharp.length && !paused) out.push({ id: `pain-${sharp[0].date}`, level: 'stop', title: 'Stop running until walking is pain-free', why: 'Pain at this level, or pain that changes how you move, should be allowed to settle and be looked at. The plan will bring you back gradually.', evidence: sharp.map(x => `${x.area}: ${x.score}/10${x.gait ? ', changing your movement' : ''}, ${fmtDay(x.date)}`), action: { label: 'Clear running for 5 days', op: { kind: 'hold-running', from: today, days: 5, reason: 'Pain' } } });
  else if (rep) out.push({ id: `painrep-${rep[0]}-${weekStart(today)}`, level: 'act', title: `The same ${rep[0]} pain keeps coming back`, why: 'Pain in one place on three or more days within two weeks is a pattern. Reduce the load now and have it assessed; waiting usually makes the break longer.', evidence: [`${rep[1].size} days with ${rep[0]} pain in the last 14`], action: { label: 'Ease the next 7 days', op: { kind: 'ease-week', from: today, factor: 0.6, dropQuality: true } } });
  const unsafe = out.length > 0;

  // 4 Interruption
  const off = last ? diffDays(last.date, today) : planAge > 0 ? planAge : 0; const expected = plan.sessions.filter(s => isRun(s.type) && s.date < today && diffDays(s.date, today) <= off && s.status !== 'done').length;
  if (!unsafe && !paused && off >= 7 && expected >= 2) {
    const f = off < 14 ? 0.8 : off < 28 ? 0.65 : 0.5; const big = off >= 28;
    out.push({ id: `gap-${last?.date ?? 'none'}-${f}`, level: 'act', title: big ? 'Rebuild from where you are now' : 'Resume a step lower', why: big ? 'After four weeks away, muscles and tendons have lost tolerance. The plan can be rebuilt from your current fitness, with your history kept.' : 'You do not need to catch up. Starting a little lower for a week or two gets you back faster than jumping in at full volume.', evidence: [`${off} days since your last recorded run`, `${expected} runs not done in that time`], action: { label: `Restart at ${Math.round(f * 100)}% of recent volume`, op: { kind: 'regenerate', resume: f } } });
  }
  const lw = completion(plan, addDays(weekStart(today), -7), addDays(weekStart(today), -1));
  // 5 Missed sessions
  if (!unsafe && off < 7 && lw.planned >= 4 && planAge >= 7) {
    if (lw.share! < 0.5) out.push({ id: `missed-${weekStart(today)}`, level: 'consider', title: 'Repeat last week instead of moving on', why: 'Less than half of last week was completed, so the next step up would be larger than it looks. Repeating the week keeps the progression honest. Missed kilometres are not added back.', evidence: [`${lw.done} of ${lw.planned} sessions done last week`], action: { label: 'Repeat the week', op: { kind: 'repeat-week' } } });
    else if (lw.share! < 1 && lw.keyMissed.length === 1 && diffDays(weekStart(today), today) < 3) out.push({ id: `one-${weekStart(today)}`, level: 'info', title: 'One missed run changes nothing', why: 'Carry on with this week as planned. Squeezing a missed session in next to another is where problems start.', evidence: [`Missed: ${lw.keyMissed[0].title.toLowerCase()} on ${fmtDay(lw.keyMissed[0].date)}`] });
  }
  // 6 Single-run spike
  const long30 = longestRun(runs, addDays(today, -30), today); const nl = next.find(s => s.type === 'long' && diffDays(today, s.date) <= 7);
  if (!unsafe && nl && long30 >= 3 && nl.km > Math.max(long30 * 1.1, long30 + 0.5) + 0.3 && planAge >= 14) { const km = Math.floor(Math.max(long30 * 1.1, long30 + 0.5) * 2) / 2; out.push({ id: `spike-${nl.id}`, level: 'act', title: `Trim the next long run to ${n1(km)} km`, why: 'A single run more than 10% longer than anything in the past 30 days is the training error most clearly linked to running injury in recent research. The planned distance would exceed that for you.', evidence: [`Longest run in 30 days: ${n1(long30)} km`, `Planned on ${fmtDay(nl.date)}: ${n1(nl.km)} km`], action: { label: `Set it to ${n1(km)} km`, op: { kind: 'trim-long', id: nl.id, km } } }); }
  // 7 Load rise
  const lv = loadView(c.activities, today);
  if (!unsafe && lv.ratio && lv.ratio > 1.5 && lv.last7 > 300) out.push({ id: `load-${weekStart(today)}`, level: 'consider', title: 'This week is much harder than usual', why: 'Your training load (minutes × effort) is well above your three-week average. The ratio is a rough guide and not an injury prediction, but it is a good moment for easy days.', evidence: [`Last 7 days: ${lv.last7}`, `Average of the 3 weeks before: ${lv.prior}`, ...(lv.estimated ? [`${lv.estimated} sessions had no effort score, so a typical one was used`] : [])], action: { label: 'Make the next 5 days easy', op: { kind: 'swap-easy', from: today, to: addDays(today, 4) } } });
  // 8 Easy runs too hard
  const easy = runs.filter(a => ['easy', 'recovery', 'long', 'walkrun'].includes(a.type) && a.rpe !== undefined).slice(-5); const tooHard = easy.filter(a => a.rpe! >= 6);
  if (!unsafe && easy.length >= 4 && tooHard.length >= 3) out.push({ id: `easyhard-${easy[easy.length - 1].date}`, level: 'consider', title: 'Slow your easy runs down', why: 'Easy runs should feel like 3 or 4 out of 10. When they feel hard, you recover less and the faster sessions suffer. Add walk breaks if that is what it takes.', evidence: [`${tooHard.length} of your last ${easy.length} easy runs were rated 6 or more`], action: { label: 'Drop faster sessions for 7 days', op: { kind: 'swap-easy', from: today, to: addDays(today, 6) } } });
  // 9 Low readiness
  const lows = recent.slice(0, 4).filter(x => x.score < 50);
  if (!unsafe && recent.length >= 3 && lows.length >= 3) out.push({ id: `low-${weekStart(today)}`, level: 'act', title: 'Bring your recovery week forward', why: 'Your check-ins have been low on most recent days. A lighter week now is better than an enforced one later.', evidence: lows.map(x => `${fmtDay(x.date)}: ${x.score}/100`), action: { label: 'Ease the next 7 days', op: { kind: 'ease-week', from: today, factor: 0.7, dropQuality: true } } });
  // 10 Heart rate drift between months
  const hr = runs.filter(a => ['easy', 'recovery', 'long'].includes(a.type) && a.avgHr && a.km && a.km >= 3); const eff = (x: Activity[]) => x.reduce((s, a) => s + (a.km! * 1000) / (a.sec / 60) / a.avgHr!, 0) / x.length;
  const nowHr = hr.filter(a => diffDays(a.date, today) <= 14), was = hr.filter(a => diffDays(a.date, today) > 14 && diffDays(a.date, today) <= 56);
  if (nowHr.length >= 3 && was.length >= 4) { const ch = eff(nowHr) / eff(was) - 1; if (ch < -0.06) out.push({ id: `hr-${weekStart(today)}`, level: 'consider', title: 'Your heart is working harder at the same pace', why: 'Common causes are heat, tiredness, poor sleep or an illness on its way. If it is not the weather, take a few easy days.', evidence: [`Speed per heartbeat is ${Math.abs(Math.round(ch * 100))}% lower than in the six weeks before`] }); else if (ch > 0.04) out.push({ id: `hrup-${weekStart(today)}`, level: 'info', title: 'You are getting fitter', why: 'At the same heart rate you are running faster than you were a month ago.', evidence: [`Speed per heartbeat is up ${Math.round(ch * 100)}%`] }); }
  // 11 Doing more than planned
  const wk = plan.weeks.filter(w => w.start < weekStart(today)).slice(-3); const act = wk.map(w => between(runs, w.start, addDays(w.start, 6)).reduce((a, b) => a + runKm(b), 0));
  if (!unsafe && wk.length === 3 && wk.every((w, i) => w.km > 5 && act[i] > w.km * 1.2)) out.push({ id: `over-${weekStart(today)}`, level: 'consider', title: 'You keep running more than planned', why: 'If it feels easy, a reassessment will raise the plan in steps. Adding extra on top of the plan removes the recovery that was built into it.', evidence: wk.map((w, i) => `Week of ${fmtDay(w.start)}: ${n1(act[i])} km against ${n1(w.km)} km`), action: { label: 'Reassess my level', op: { kind: 'reassess' } } });
  // 12 Steps before a long run
  const imp = c.stats.filter(s => s.steps && diffDays(s.date, today) <= 28 && s.date < today); const y = imp.find(s => s.date === addDays(today, -1)); const avg = imp.length >= 7 ? imp.reduce((a, b) => a + b.steps!, 0) / imp.length : 0;
  if (!unsafe && y && avg && y.steps! > avg * 1.6 && y.steps! > 14000 && nextRun && nextRun.date === today && (isQuality(nextRun.type) || nextRun.type === 'long')) out.push({ id: `steps-${today}`, level: 'info', title: 'Yesterday was a big day on your feet', why: 'Walking adds fatigue too. Start today’s session gently, and shorten it if your legs feel heavy after 15 minutes.', evidence: [`${y.steps!.toLocaleString('en')} steps yesterday, against an average of ${Math.round(avg).toLocaleString('en')}`] });
  // 13 Race horizon
  for (const r of c.races.filter(x => x.primary && x.date > today && !x.resultSec)) { const f = feasibility(p, c.pace, r.dist, r.date, today, fitnessNow(c)); const wks = Math.floor(diffDays(today, r.date) / 7); if ((f.status === 'short' || f.status === 'blocked') && wks > 2) out.push({ id: `race-${r.id}-${Math.floor(wks / 3)}`, level: 'consider', title: `Look again at ${r.name}`, why: `${f.text}${f.earliest ? ` Based on what you have done so far, ${RACE_NAME[r.dist].toLowerCase()} readiness is likely from about ${fmtDay(f.earliest)}.` : ''}`, evidence: [`${wks} weeks to go`, `Longest run in 30 days: ${n1(long30)} km`], action: { label: 'Review race goal', op: { kind: 'goal' } } }); }
  // 14 Reassessment
  const since = diffDays(p.assessedOn, today); const c4 = completion(plan, addDays(today, -28), addDays(today, -1));
  if (!unsafe && since >= 84 && (c4.share ?? 0) >= 0.75) out.push({ id: `assess-${p.assessedOn}`, level: 'consider', title: 'Time to reassess your level', why: 'You have trained consistently for a while. A short reassessment checks whether your level, paces and running days still fit.', evidence: [`${Math.round(since / 7)} weeks since the last assessment`, `${c4.done} of ${c4.planned} sessions done in 4 weeks`], action: { label: 'Reassess', op: { kind: 'reassess' } } });
  // 15 All well
  if (!out.length && (c4.planned >= 6 && c4.share! >= 0.75)) { const hard = between(runs, addDays(today, -28), today); const h = hard.filter(isHard).reduce((a, b) => a + b.sec, 0), t = hard.reduce((a, b) => a + b.sec, 0); out.push({ id: `ok-${weekStart(today)}`, level: 'info', title: 'Continue as planned', why: 'Consistency is good, there are no pain or recovery warnings, and your long run is within a safe step of your recent longest.', evidence: [`${c4.done} of ${c4.planned} sessions done in 4 weeks`, ...(t ? [`${Math.round((1 - h / t) * 100)}% of running time easy`] : [])] }); }
  const rank = { stop: 0, act: 1, consider: 2, info: 3 }; return out.sort((a, b) => rank[a.level] - rank[b.level]);
}

/** What the runner has shown recently. Used as the starting state whenever the plan is rebuilt. */
export function fitnessNow(c: Pick<CoachInput, 'today' | 'plan' | 'activities' | 'profile'>): FitnessState | undefined {
  const runs = c.activities.filter(a => isRun(a.type)); const { today, plan } = c; const w0 = weekStart(today);
  const cur = plan.weeks.find(w => w.start === w0);
  if (cur?.phase === 'foundation') {
    const done = plan.sessions.filter(s => s.type === 'walkrun' && s.status === 'done' && s.date <= today);
    if (!done.length) return undefined; const rungs = done.map(rungOf); const top = Math.max(...rungs); const times = rungs.filter(r => r === top).length; return { vol: 0, long: 0, rung: times >= 2 ? top + 1 : top };
  }
  const wks = [1, 2, 3, 4].map(i => between(runs, addDays(w0, -7 * i), addDays(w0, -7 * i + 6)).reduce((a, b) => a + runKm(b), 0)).filter((x, i) => x > 0 || i < 2);
  if (!runs.length || !wks.some(x => x > 0)) return undefined;
  const best = [...wks].sort((a, b) => b - a).slice(0, 2); const long = longestRun(runs, addDays(today, -30), today); if (long < 3) return undefined;
  return { vol: Math.max(8, best.reduce((a, b) => a + b, 0) / best.length), long, rung: 99 };
}
export function rungOf(s: PlannedSession) { const r = s.segments.filter(g => g.kind === 'easy'); const m = (r[0]?.sec ?? 0) / 60; const i = LADDER.findIndex(([n, run]) => n === r.length && run === m); return i < 0 ? 0 : i; }

/** Produce changed copies of future sessions. The caller shows the difference before saving. */
export function applyOp(op: CoachOp, plan: Plan): PlannedSession[] {
  const S = plan.sessions.map(s => structuredClone(s)); const touch = (s: PlannedSession, note: string) => { s.modified = true; s.note = note; };
  const toEasy = (s: PlannedSession, note: string) => { const min = Math.min(45, s.min); Object.assign(s, { type: 'easy', title: 'Easy run', objective: 'Easy running in place of a faster session.', segments: [{ kind: 'easy', label: 'Easy run', sec: min * 60, rpe: 3 }], km: Math.round(s.km * (min / Math.max(1, s.min)) * 9) / 10, min, rpe: [3, 4], pace: undefined, warmup: 'wu-easy', cooldown: 'cd-short', key: false }); touch(s, note); };
  const scale = (s: PlannedSession, f: number, note: string) => { s.segments = s.type === 'walkrun' ? s.segments.slice(0, Math.max(3, Math.ceil(s.segments.length * f))) : s.segments.map(g => g.km ? { ...g, km: Math.round(g.km * f * 10) / 10 } : g); s.km = Math.round(s.km * f * 10) / 10; s.min = Math.round(s.min * f); touch(s, note); };
  const rest = (s: PlannedSession, note: string) => Object.assign(s, { type: 'rest', title: 'Rest', objective: 'No training scheduled.', km: 0, min: 0, rpe: [0, 0], segments: [], strength: undefined, routine: undefined, warmup: undefined, cooldown: undefined, key: false, optional: false, alternatives: [], modified: true, note });
  const open = (s: PlannedSession) => s.status === 'planned' && s.type !== 'race';
  for (const s of S) {
    if (!open(s)) continue;
    if (op.kind === 'ease-week' && s.date >= op.from && s.date <= addDays(op.from, 6)) { if (op.dropQuality && (isQuality(s.type) || s.type === 'assessment')) toEasy(s, 'Eased for recovery.'); if (isRun(s.type)) scale(s, op.factor, 'Eased for recovery.'); else if (s.type === 'strength' && s.strength) { s.strength = { focus: 'light', items: s.strength.items.slice(0, 4).map(i => ({ ...i, sets: Math.max(1, i.sets - 1), rpe: 5 })) }; s.min = Math.round(s.min * 0.6); touch(s, 'Eased for recovery.'); } }
    if (op.kind === 'swap-easy' && s.date >= op.from && s.date <= op.to && (isQuality(s.type) || s.type === 'assessment')) toEasy(s, 'Swapped to easy.');
    if (op.kind === 'trim-long' && s.id === op.id) scale(s, op.km / s.km, 'Trimmed to stay within 10% of your recent longest run.');
    if (op.kind === 'hold-running' && s.date >= op.from && s.date < addDays(op.from, op.days) && s.type !== 'rest' && s.type !== 'mobility') rest(s, `Paused: ${op.reason.toLowerCase()}.`);
  }
  return S;
}
export function diffSessions(a: PlannedSession[], b: PlannedSession[]) {
  const A = new Map(a.map(s => [s.id, s])); return b.filter(s => { const o = A.get(s.id); return o && (o.type !== s.type || o.date !== s.date || Math.abs(o.km - s.km) > 0.05 || Math.abs(o.min - s.min) >= 1); }).map(s => ({ before: A.get(s.id)!, after: s }));
}
