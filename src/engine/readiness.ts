/** Daily check-in. A rule list, not a medical assessment: safety rules run first, the score only decides between go and ease off. */
import { isQuality, isRun, type CheckIn, type PlannedSession, type Verdict } from './types';

export const RED_FLAGS = ['Chest pain, pressure or tightness', 'Fainting, or feeling close to it', 'Unusual shortness of breath', 'Racing or irregular heartbeat at rest', 'Confusion, or a severe headache', 'Calf swelling, warmth or redness'];
export const SCALE: { key: 'sleep' | 'energy' | 'soreness' | 'stress' | 'fatigue' | 'motivation'; label: string; low: string; high: string; good: 1 | -1; w: number }[] = [
  { key: 'sleep', label: 'Sleep', low: 'Very poor', high: 'Very good', good: 1, w: 1.5 },
  { key: 'energy', label: 'Energy', low: 'Empty', high: 'Full', good: 1, w: 1.25 },
  { key: 'soreness', label: 'Muscle soreness', low: 'None', high: 'Severe', good: -1, w: 1.25 },
  { key: 'fatigue', label: 'Fatigue', low: 'Fresh', high: 'Exhausted', good: -1, w: 1.25 },
  { key: 'stress', label: 'Stress', low: 'Calm', high: 'Very high', good: -1, w: 1 },
  { key: 'motivation', label: 'Motivation', low: 'None', high: 'High', good: 1, w: 0.75 },
];
export function readinessScore(c: Pick<CheckIn, 'sleep' | 'energy' | 'soreness' | 'stress' | 'fatigue' | 'motivation'>) {
  let s = 0, t = 0; for (const f of SCALE) { const v = f.good === 1 ? c[f.key] : 6 - c[f.key]; s += ((v - 1) / 4) * f.w; t += f.w; } return Math.round((s / t) * 100);
}
export interface Advice { verdict: Verdict; title: string; reasons: string[]; doThis: string }
export type CheckInput = Omit<CheckIn, 'score' | 'verdict'>;

export function readiness(c: CheckInput, session?: PlannedSession): Advice & { score: number } {
  const score = readinessScore(c); const hard = !!session && (isQuality(session.type) || session.type === 'assessment'); const long = session?.type === 'long'; const run = !!session && isRun(session.type);
  const out = (verdict: Verdict, title: string, reasons: string[], doThis: string) => ({ verdict, title, reasons, doThis, score });
  if (c.redFlags.length) return out('stop', 'Do not train today', c.redFlags.map(f => `You reported: ${f.toLowerCase()}.`), 'Contact a doctor before you train again. If chest pain, fainting, confusion or severe breathlessness is happening now, call an ambulance (998 in the UAE).');
  if (c.illness === 'chest-fever') return out('skip', 'Rest until the fever or chest symptoms are gone', ['Fever, or symptoms below the neck such as a chesty cough, body aches or stomach upset, are reasons not to exercise.'], 'Wait until you have been free of fever for at least 24 hours without medicine, then restart with one or two easy days.');
  if (c.gait || c.pain >= 6) return out('skip', 'No running today', [c.gait ? 'Pain is changing the way you walk or run.' : `You rated your pain ${c.pain} out of 10.`, 'Running on altered movement can turn a small problem into a long one.'], 'Rest, or choose pain-free cycling or swimming. See a physiotherapist or doctor if it is not clearly better within a few days.');
  if (c.pain >= 3) return out('modify', 'Ease off and watch the pain', [`You rated your pain ${c.pain} out of 10.`, 'Pain up to 3 that does not rise as you move is usually tolerable. Above that, reduce the load.'], hard ? 'Swap the faster session for 20–30 minutes easy, on flat ground. Stop if the pain rises or you start to limp.' : 'Shorten the session by a third and stop if the pain rises or you start to limp.');
  if (c.illness === 'mild') return out(hard || long ? 'postpone' : 'modify', 'Keep it very light', ['You have mild symptoms such as a runny nose or sore throat.', 'Light movement is usually fine with symptoms above the neck only. Hard or long sessions are not a good idea.'], hard || long ? 'Leave this session for later in the week. Walk, or jog for 20 minutes if you feel like it.' : 'Cut it in half and keep it easy. Stop if you feel worse.');
  if (c.illness === 'recovering') return out('modify', 'Come back gently', ['You are just over an illness.', 'Heart rate and effort run high for some days afterwards.'], hard ? 'Run easy instead of fast today.' : 'Do about two thirds of the planned time, at an easy effort.');
  const low = SCALE.filter(f => (f.good === 1 ? c[f.key] <= 2 : c[f.key] >= 4)).map(f => `${f.label}: ${(f.good === 1 ? (c[f.key] === 1 ? f.low : 'low') : (c[f.key] === 5 ? f.high : 'high')).toLowerCase()}.`);
  if (score < 35) return out(hard || long ? 'postpone' : 'modify', hard || long ? 'Save this session for a better day' : 'Do less today', low, hard || long ? 'Rest or walk today. Move the session if there is a suitable free day, or let it go.' : 'Shorten it by half, or rest. Both are good decisions.');
  if (score < 55 || c.soreness >= 5) return out('modify', hard ? 'Swap fast for easy' : 'Go, but shorten it', low.length ? low : ['Several of your answers are slightly low.'], hard ? 'Run the same time at an easy effort. Keep the faster work for when you have the energy for it.' : long ? 'Cut the long run by a quarter, and decide again after 20 minutes.' : 'Take about a quarter off, and stay easy.');
  return out('go', run || session ? 'Good to go' : 'You look recovered', low.length ? [...low, 'Everything else is in a good range.'] : ['No pain or illness, and your answers are in a good range.'], session ? 'Do the session as planned. How you feel after ten minutes matters more than this form.' : 'Nothing scheduled needs changing.');
}
/** How a session changes under the advice. Applied only when the runner accepts it. */
export function easeSession(s: PlannedSession, v: Verdict): PlannedSession {
  if (v === 'go') return s; const x: PlannedSession = structuredClone(s); x.modified = true;
  if (v === 'modify') {
    if (isQuality(s.type) || s.type === 'assessment') { const min = Math.min(35, s.min); x.type = 'easy'; x.title = 'Easy run'; x.objective = 'Swapped from a faster session after today’s check-in.'; x.segments = [{ kind: 'easy', label: 'Easy run', sec: min * 60, rpe: 3 }]; x.min = min; x.km = Math.round(s.km * (min / s.min) * 9) / 10; x.rpe = [3, 4]; x.pace = undefined; x.warmup = 'wu-easy'; x.cooldown = 'cd-short'; x.key = false; }
    else { const f = s.type === 'long' ? 0.75 : 0.7; x.segments = s.type === 'walkrun' ? s.segments.slice(0, Math.max(3, Math.ceil(s.segments.length * f))) : s.segments.filter(g => g.kind !== 'stride' && g.kind !== 'float').map(g => ({ ...g, ...(g.km ? { km: Math.round(g.km * f * 10) / 10 } : { sec: Math.round(g.sec! * f / 30) * 30 }) })); x.km = Math.round(s.km * f * 10) / 10; x.min = Math.round(s.min * f); if (x.strength) x.strength = { ...x.strength, items: x.strength.items.slice(0, 4).map(i => ({ ...i, sets: Math.max(1, i.sets - 1) })) }; }
    x.note = 'Reduced after your check-in.'; return x;
  }
  return x;
}
