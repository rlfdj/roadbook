/** Makes one planned session shorter or easier. Used when the runner asks for it. */
import { isQuality, type PlannedSession } from './types';
export function easeSession(s: PlannedSession): PlannedSession {
  const x: PlannedSession = structuredClone(s); x.modified = true; x.note = 'Shortened by you.';
  if (isQuality(s.type) || s.type === 'assessment') { const min = Math.min(35, s.min); x.type = 'easy'; x.title = 'Easy run'; x.objective = 'Swapped from a faster session.'; x.segments = [{ kind: 'easy', label: 'Easy run', sec: min * 60, rpe: 3 }]; x.min = min; x.km = Math.round(s.km * (min / s.min) * 9) / 10; x.rpe = [3, 4]; x.pace = undefined; x.warmup = 'wu-easy'; x.cooldown = 'cd-short'; x.key = false; }
  else { const f = s.type === 'long' ? 0.75 : 0.7; x.segments = s.type === 'walkrun' ? s.segments.slice(0, Math.max(3, Math.ceil(s.segments.length * f))) : s.segments.filter(g => g.kind !== 'stride' && g.kind !== 'float').map(g => ({ ...g, ...(g.km ? { km: Math.round(g.km * f * 10) / 10 } : { sec: Math.round(g.sec! * f / 30) * 30 }) })); x.km = Math.round(s.km * f * 10) / 10; x.min = Math.round(s.min * f); if (x.strength) x.strength = { ...x.strength, items: x.strength.items.slice(0, 4).map(i => ({ ...i, sets: Math.max(1, i.sets - 1) })) }; }
  return x;
}
