/** A movement as key poses, and the pose at any moment. */
import { add, between, mul, shift, sole, solve, type Body, type Pose, type V } from './rig';
import type { Prim } from './props';
import { recorded, stride, type Gait } from './recorded';

export interface Motion {
  keys: Pose[];
  /** a recorded walk or run in place of key poses, with the seconds one stride takes, and arms hanging down to carry something */ rec?: Gait; time?: number; carry?: boolean;
  /** hands cupped round the top of a dumbbell, or resting on the hips */ hands?: 'cup' | 'hips';
  /** seconds to reach the next key, and seconds held on arriving there */ move?: number | number[]; hold?: number | number[];
  /** steady movement through every key, for running and circles */ flow?: boolean;
  /** distance covered in one loop; the view follows */ go?: V;
  /** camera: degrees round from the figure's right side, height in degrees, and roll for a slope */ cam?: [az: number, el?: number, roll?: number];
  /** close-up of the right foot */ near?: boolean;
  /** hands closed around something */ grip?: boolean;
  props?: (b: Body, t: number) => Prim[];
  /** key shown when the animation is paused */ still?: number;
}
export interface Clip { m: Motion; bodies: Body[]; move: number[]; hold: number[]; total: number }
const each = (v: number | number[] | undefined, n: number, or: number) => Array.from({ length: n }, (_, i) => (Array.isArray(v) ? v[i % v.length] : v ?? or));
export function clip(m: Motion): Clip { if (m.rec) return { m: { ...m, go: [stride(m.rec).go, 0, 0] }, bodies: [], move: [], hold: [], total: m.time ?? stride(m.rec).time }; const bodies = m.keys.map(solve); const n = bodies.length; const move = each(m.move, n, 1.3), hold = m.flow ? each(0, n, 0) : each(m.hold, n, 0.35); return { m, bodies, move, hold, total: move.reduce((a, b) => a + b, 0) + hold.reduce((a, b) => a + b, 0) }; }
/** Minimum-jerk timing: the way people naturally speed up and slow down. */
const ease = (t: number) => t * t * t * (t * (6 * t - 15) + 10);
/** The body at a time in seconds, with the distance travelled removed. */
export function at(c: Clip, time: number): { b: Body; went: V } {
  if (c.m.rec) { const f = (((time / c.total) % 1) + 1) % 1; return { b: recorded(c.m.rec, f, c.m.carry), went: mul(c.m.go!, f) }; }
  const n = c.bodies.length; let t = ((time % c.total) + c.total) % c.total; const f = t / c.total; const went: V = c.m.go ? mul(c.m.go, f) : [0, 0, 0]; const key = (i: number): Body => { const b = c.bodies[((i % n) + n) % n]; return c.m.go && i >= n ? shift(b, c.m.go) : c.m.go && i < 0 ? shift(b, mul(c.m.go, -1)) : b; };
  let i = 0; while (i < n - 1 && t >= c.move[i] + c.hold[i]) { t -= c.move[i] + c.hold[i]; i++; } const x = Math.min(1, t / c.move[i]);
  const b = c.m.flow ? smooth(key(i - 1), key(i), key(i + 1), key(i + 2), x) : between(key(i), key(i + 1), ease(x)); const low = c.m.keys[0].g === undefined ? 0 : Math.min(0, sole(b.L), sole(b.R)); return { b: c.m.go || low ? shift(b, add(mul(went, -1), [0, -low, 0])) : b, went };
}
/** Quadratic B-spline style smoothing: no stop at the keys. */
function smooth(a: Body, b: Body, c: Body, d: Body, t: number): Body { const p = between(b, c, t); const w = 0.16; const before = between(a, b, 1 - (1 - t) * 0.5), after = between(c, d, t * 0.5); return t < 0.5 ? between(p, before, w * (1 - 2 * t)) : between(p, after, w * (2 * t - 1)); }
export const stillTime = (c: Clip) => { if (c.m.rec) return c.total * 0.12; const k = c.m.still ?? 1; let t = 0; for (let i = 0; i < k; i++) t += c.move[i] + (i < k - 1 ? c.hold[i] : 0); return t + 0.001; };
export const points = (b: Body): V[] => [b.hip, b.waist, b.neck, add(b.neck, b.head.u, 0.25), ...[b.L, b.R].flatMap(s => [s.m, s.b, add(s.b, s.d, 0.19), add(s.b, s.d, -0.06)]), ...[b.l, b.r].flatMap(s => [s.a, s.m, add(s.b, s.d, 0.15)])];
