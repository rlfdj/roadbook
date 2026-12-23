import type { Equip, Profile } from '../engine/types';
import type { Exercise } from './exercise-types';
import { STRENGTH } from './strength';
import { MOBILITY } from './mobility';
export * from './exercise-types';
export const EXERCISES: Exercise[] = [...STRENGTH, ...MOBILITY];
export const EX: Record<string, Exercise> = Object.fromEntries(EXERCISES.map(e => [e.id, e]));
export const owned = (eq: Equip[]) => new Set<Equip>(eq.includes('gym') ? [...eq, 'dumbbell', 'kettlebell', 'band'] : eq.includes('kettlebell') ? [...eq, 'dumbbell'] : eq);
export type Fit = Pick<Profile, 'level' | 'equipment' | 'limitations'>;
export function suits(e: Exercise, p: Fit, maxLevel: number) {
  const o = owned(p.equipment);
  return e.level <= maxLevel && e.equip.every(q => o.has(q)) && !e.avoid.some(a => p.limitations.includes(a));
}
/** The exercise itself when it suits the runner, otherwise the first substitute that does. */
export function substitute(id: string, p: Fit, maxLevel: number): Exercise | undefined {
  const e = EX[id]; if (!e) return undefined; if (suits(e, p, maxLevel)) return e;
  return e.subs.map(s => EX[s]).find(s => s && suits(s, p, maxLevel));
}
