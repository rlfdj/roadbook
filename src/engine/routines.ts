/** Warm-up, cool-down and mobility routines, and the rules that assign them. */
import { EX, substitute, type Fit } from '../data/exercises';
import type { Phase, PlannedSession, Profile } from './types';

export interface RoutineItem { ex: string; reps?: number; sec?: number; perSide?: boolean; sets?: number; swappedFrom?: string }
export interface Routine { id: string; name: string; kind: 'warmup' | 'cooldown' | 'mobility' | 'rolling' | 'technique'; about: string; items: RoutineItem[] }
const r = (ex: string, reps: number, perSide = false): RoutineItem => ({ ex, reps, perSide });
const h = (ex: string, sec: number, perSide = false): RoutineItem => ({ ex, sec, perSide });

export const ROUTINES: Routine[] = [
  { id: 'wu-gentle', name: 'Gentle warm-up', kind: 'warmup', about: 'Ankles, hips and calves, before walking or walk-run sessions.', items: [r('ankle-circles', 8, true), r('knee-hug', 6, true), r('open-gate', 6, true), r('calf-raise', 12)] },
  { id: 'wu-easy', name: 'Easy run warm-up', kind: 'warmup', about: 'Short and simple. The first ten minutes of an easy run do the rest.', items: [r('leg-swing-front', 10, true), r('leg-swing-side', 10, true), r('walking-lunge', 5, true), r('knee-hug', 6, true)] },
  { id: 'wu-long', name: 'Long run warm-up', kind: 'warmup', about: 'Hips and ankles through full range, with no jumping, so you start fresh.', items: [r('ankle-circles', 8, true), r('open-gate', 8, true), r('leg-swing-front', 12, true), r('walking-lunge', 5, true), h('a-march', 20)] },
  { id: 'wu-fast', name: 'Fast session warm-up', kind: 'warmup', about: 'Builds from range to rhythm to light impact. Follow it with the easy running in the session.', items: [r('leg-swing-front', 12, true), r('leg-swing-side', 12, true), r('worlds-greatest', 3, true), h('a-march', 20), h('a-skip', 20), h('butt-kicks', 20), h('high-knees', 15), r('pogo', 15)] },
  { id: 'wu-race', name: 'Race warm-up', kind: 'warmup', about: 'Enough to feel loose without spending energy. Do it 20 minutes before the start.', items: [r('ankle-circles', 8, true), r('leg-swing-front', 10, true), r('leg-swing-side', 10, true), h('a-march', 20)] },
  { id: 'strength-prep', name: 'Strength preparation', kind: 'warmup', about: 'Wakes up the hips and trunk before loading them.', items: [r('cat-cow', 6), r('glute-bridge', 10), r('ankle-wall', 6, true), r('squat', 8)] },
  { id: 'cd-short', name: 'Easy run cool-down', kind: 'cooldown', about: 'Walk for three to five minutes first, then hold each stretch gently.', items: [h('calf-stretch', 30, true), h('soleus-stretch', 30, true), h('quad-stretch', 30, true), h('hip-flexor-stretch', 30, true)] },
  { id: 'cd-fast', name: 'Fast session cool-down', kind: 'cooldown', about: 'Brings your breathing down and settles the muscles that worked hardest.', items: [h('calf-stretch', 30, true), h('hamstring-stretch', 30, true), h('quad-stretch', 30, true), h('figure-4', 30, true), h('breathing', 60)] },
  { id: 'cd-long', name: 'Long run cool-down', kind: 'cooldown', about: 'Eat and drink something first. Then take your time over these on the floor.', items: [h('calf-stretch', 30, true), h('soleus-stretch', 30, true), h('hip-flexor-stretch', 30, true), h('hamstring-stretch', 30, true), h('figure-4', 30, true), h('legs-wall', 120)] },
  { id: 'rest-day', name: 'Rest day mobility', kind: 'mobility', about: 'Spine and hips, at the pace of your breath.', items: [r('cat-cow', 8), r('open-book', 6, true), r('thread-needle', 5, true), r('hip-9090', 6, true), h('hip-flexor-stretch', 30, true), h('childs-pose', 45)] },
  { id: 'hips-ankles', name: 'Hips and ankles', kind: 'mobility', about: 'The two joints that decide how freely you stride.', items: [r('ankle-wall', 10, true), r('hip-9090', 6, true), r('adductor-rock', 8, true), h('deep-squat-hold', 30), h('figure-4', 30, true)] },
  { id: 'feet', name: 'Feet and balance', kind: 'mobility', about: 'Small muscles that carry you for thousands of steps.', items: [r('toe-yoga', 8, true), r('short-foot', 6, true), h('roll-foot', 45, true), h('single-leg-balance', 30, true), h('plantar-stretch', 30, true)] },
  { id: 'desk', name: 'After a day at a desk', kind: 'mobility', about: 'Undo the sitting before you head out.', items: [r('thread-needle', 5, true), r('open-book', 6, true), h('hip-flexor-stretch', 30, true), r('glute-bridge', 12), r('ankle-circles', 10, true)] },
  { id: 'wind-down', name: 'Evening wind-down', kind: 'mobility', about: 'Slow, supported positions to help you sleep.', items: [h('childs-pose', 45), h('butterfly', 60), h('legs-wall', 180), h('breathing', 120)] },
  { id: 'roll', name: 'Foam rolling', kind: 'rolling', about: 'Eases soreness for a while. Keep pressure moderate, and stay off joints and bone.', items: [h('roll-calf', 45, true), h('roll-quad', 60), h('roll-ham', 60), h('roll-glute', 45, true), r('roll-tspine', 8)] },
  { id: 'technique', name: 'Running technique drills', kind: 'technique', about: 'Do these fresh, after ten minutes of easy running. Stop when they get untidy.', items: [h('a-march', 20), h('a-skip', 20), h('butt-kicks', 20), h('high-knees', 15), h('carioca', 20, true), { ex: 'strides-drill', sec: 20, sets: 4 }] },
];
export const ROUTINE: Record<string, Routine> = Object.fromEntries(ROUTINES.map(x => [x.id, x]));

const itemSec = (i: RoutineItem) => (i.sec ?? (i.reps ?? 0) * 3.2) * (i.perSide ? 2 : 1) * (i.sets ?? 1) + 8;
export const routineMin = (items: RoutineItem[]) => Math.max(1, Math.round(items.reduce((a, i) => a + itemSec(i), 0) / 60));

/** Swap or drop anything the runner's limitations, level or equipment rule out. */
export function resolveRoutine(id: string, p: Fit): Routine {
  const base = ROUTINE[id]; const seen = new Set<string>(); const items: RoutineItem[] = []; const lvl = p.level === 'established' ? 3 : 2;
  for (const i of base.items) {
    const drillLimit = EX[i.ex].cat === 'drill' && p.level === 'starting' ? 1 : lvl;
    const e = substitute(i.ex, p, drillLimit); if (!e || seen.has(e.id)) continue; seen.add(e.id);
    if (e.id === i.ex) items.push(i);
    else items.push({ ex: e.id, reps: e.dose.reps, sec: e.dose.sec, perSide: e.dose.perSide, swappedFrom: i.ex });
  }
  return { ...base, items };
}

/** RULE warm-up: chosen by session type, then intensity, phase and level. */
export function pickRoutines(p: Profile, s: Pick<PlannedSession, 'type' | 'min'>, phase: Phase): Pick<PlannedSession, 'warmup' | 'cooldown' | 'warmupWhy'> {
  const starting = p.level === 'starting';
  if (s.type === 'walk') return { warmup: undefined, cooldown: 'cd-short', warmupWhy: 'A walk warms you up by itself. A few minutes of stretching afterwards keeps the calves comfortable.' };
  if (s.type === 'walkrun' || phase === 'foundation') return { warmup: 'wu-gentle', cooldown: 'cd-short', warmupWhy: 'Gentle, impact-free movements while your ankles and calves are still getting used to running.' };
  if (s.type === 'race') return { warmup: 'wu-race', cooldown: 'cd-long', warmupWhy: 'Loosens you up without using energy you will need later.' };
  if (['tempo', 'threshold', 'interval', 'hills', 'fartlek', 'assessment'].includes(s.type)) return { warmup: 'wu-fast', cooldown: 'cd-fast', warmupWhy: starting ? 'Faster running needs a longer lead-in. The harder drills are swapped for simpler ones at your level.' : 'Faster running loads hamstrings and calves hard, so this builds from range of motion to light bounding first.' };
  if (s.type === 'long') return { warmup: 'wu-long', cooldown: 'cd-long', warmupWhy: 'Opens hips and ankles without jumping, because a long run needs fresh legs rather than excited ones.' };
  return { warmup: 'wu-easy', cooldown: s.min >= 75 ? 'cd-long' : 'cd-short', warmupWhy: 'Easy running needs little preparation. Four short movements are enough.' };
}
