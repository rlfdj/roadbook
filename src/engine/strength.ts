/** Strength session builder. Phases follow the plan: adapt → build → strong → maintain → light. */
import { EXERCISES, suits, type Exercise, type Pattern } from '../data/exercises';
import type { Phase, Profile, StrengthPlan, StrengthRx } from './types';

const A: Pattern[] = ['squat', 'hamstring', 'calf', 'core-front', 'pull', 'hip'];
const B: Pattern[] = ['single', 'hinge', 'soleus', 'core-side', 'push', 'foot'];
const ALT: Partial<Record<Pattern, Pattern>> = { foot: 'balance', 'core-side': 'core-rotation', 'core-front': 'carry', hip: 'adductor' };
const FALL: Partial<Record<Pattern, Pattern[]>> = { pull: ['core-rotation', 'core-front'], push: ['core-front'], hamstring: ['hinge'], carry: ['core-front'], adductor: ['hip', 'core-side'], power: ['hinge'], balance: ['foot'], squat: ['single'] };

const DOSE: Record<StrengthPlan['focus'], { sets: number; reps: number; rpe: number; rest: number; hold: number }> = {
  adapt: { sets: 2, reps: 12, rpe: 5, rest: 45, hold: 20 }, build: { sets: 3, reps: 8, rpe: 7, rest: 75, hold: 30 },
  strong: { sets: 3, reps: 6, rpe: 8, rest: 105, hold: 35 }, maintain: { sets: 2, reps: 6, rpe: 7, rest: 90, hold: 30 }, light: { sets: 2, reps: 8, rpe: 5, rest: 45, hold: 20 },
};
export function focusFor(p: Profile, phase: Phase, recovery: boolean, week: number): StrengthPlan['focus'] {
  if (phase === 'taper' || phase === 'recovery' || recovery) return 'light';
  if (phase === 'peak') return 'maintain';
  if (phase === 'foundation' || week < 4 && p.level !== 'established') return 'adapt';
  if (phase === 'specific') return p.level === 'established' ? 'strong' : 'maintain';
  return phase === 'endurance' && p.level !== 'starting' ? 'strong' : 'build';
}
export function buildStrength(p: Profile, phase: Phase, recovery: boolean, week: number, slot: number) {
  const focus = focusFor(p, phase, recovery, week); const d = DOSE[focus]; const block = Math.floor(week / 4);
  const max = p.level === 'starting' ? (week >= 12 ? 2 : 1) : p.level === 'building' ? (week >= 24 ? 3 : 2) : 3;
  let pats = (slot + (phase === 'peak' ? block : 0)) % 2 ? [...B] : [...A];
  if (block % 2) pats = pats.map(x => ALT[x] ?? x);
  if (focus === 'strong' && p.level === 'established' && slot === 0) pats.splice(1, 0, 'power');
  if (focus === 'maintain' || focus === 'light') pats = pats.slice(0, 4);
  const used = new Set<string>(); const items: StrengthRx[] = [];
  const find = (pt: Pattern): Exercise | undefined => {
    const c = EXERCISES.filter(e => e.pattern === pt && !used.has(e.id) && e.id !== 'tibialis-raise' && suits(e, p, max))
      .sort((a, b) => (focus === 'adapt' ? a.level - b.level : (b.equip.length - a.equip.length) || (b.level - a.level)));
    return c.length ? c[block % Math.min(2, c.length)] : undefined;
  };
  for (const pt of pats) {
    const e = find(pt) ?? (FALL[pt] ?? []).map(find).find(Boolean); if (!e) continue; used.add(e.id);
    const bodyweight = !e.equip.length; const small = ['foot', 'balance'].includes(e.pattern!); const calf = ['calf', 'soleus'].includes(e.pattern!);
    items.push({ ex: e.id, sets: small ? 2 : d.sets, perSide: e.dose.perSide, rest: small ? 20 : d.rest, rpe: d.rpe,
      ...(e.dose.sec ? { sec: e.pattern === 'adductor' ? Math.min(15, d.hold) : e.pattern === 'carry' ? 40 : d.hold } : { reps: small ? e.dose.reps : e.id === 'nordic-curl' ? Math.min(4, d.reps) : calf ? Math.max(10, d.reps + 4) : bodyweight && focus !== 'adapt' ? d.reps + 4 : d.reps }) });
  }
  const min = Math.round(items.reduce((a, i) => a + i.sets * ((i.sec ?? i.reps! * 4) * (i.perSide ? 2 : 1) + i.rest), 0) / 60 + 4);
  const text = { adapt: 'Learn the movements. Finish each set with plenty in reserve.', build: 'Build strength. Stop each set with about three good repetitions left.', strong: 'Heavier and fewer. Stop with one or two good repetitions left.', maintain: 'Keep the strength you have, without adding fatigue.', light: 'Move well, stay loose, and leave fresher than you arrived.' }[focus];
  return { title: { adapt: 'Strength: learn the movements', build: 'Strength: build', strong: 'Strength: heavy', maintain: 'Strength: maintain', light: 'Strength: light' }[focus], objective: text, min, rpe: [Math.max(3, d.rpe - 1), d.rpe] as [number, number], plan: { focus, items } as StrengthPlan };
}
