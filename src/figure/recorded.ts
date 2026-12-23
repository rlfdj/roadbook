/** Running and walking recorded from real people (CMU Graphics Lab Motion Capture Database), averaged over several strides into one even, seamless loop.
 *  gait.json holds the right side only; the left side is the same movement half a stride later. */
import gait from '../assets/gait.json';
import { add, cross, dot, FORE, HIPW, len, LUMBAR, mul, norm, SHIN, SHOULDERW, sole, sub, THIGH, THORAX, UPPER, type Body, type Frame, type Solved, type V } from './rig';

export type Gait = 'run' | 'walk';
type Channels = Record<string, number[][]>;
export const stride = (g: Gait) => ({ go: gait[g].go, time: gait[g].time });
/** Each channel is a short Fourier series, so the movement has no corners and no seam. */
function read(c: number[][], ph: number): number[] { return c.map(k => { let y = k[0]; for (let h = 1; h * 2 < k.length; h++) { const a = 2 * Math.PI * h * ph; y += k[h * 2 - 1] * Math.cos(a) + k[h * 2] * Math.sin(a); } return y; }); }
const flip = (v: V): V => [v[0], v[1], -v[2]];
function frame(f: V, u: V): Frame { const u1 = norm(u), f1 = norm(sub(f, mul(u1, dot(f, u1)))); return { u: u1, f: f1, r: cross(f1, u1) }; }
function pose(g: Gait, ph: number, height: number, carry: boolean): Body {
  const c = gait[g].ch as Channels, at = (k: string, p = ph) => read(c[k], p) as V, side = (k: string, s: number): V => (s > 0 ? at('R' + k) : flip(at('R' + k, ph + 0.5)));
  const pel = frame(at('pf'), at('pu')), chest = frame(at('cf'), at('cu')), head = frame(at('hf'), at('hu')); const [hx, hz] = read(c.hx, ph); const hip: V = [hx, read(c.hy, ph)[0] + height, hz]; const waist = add(hip, pel.u, LUMBAR); const x = { arch: 0, big: 0, small: 0, miss: 0 };
  const leg = (s: number): Solved => { const a = add(hip, pel.r, HIPW * s), th = norm(add(side('t', s), [0, 0, s], 0.05)), sh = norm(side('s', s)); const m = add(a, th, THIGH), b = add(m, sh, SHIN); const raw = side('k', s), k = s > 0 ? raw : mul(raw, -1); const hinge = norm(sub(k, mul(sh, dot(k, sh)))); const d = norm(side('f', s));
    // As the heel lifts, the toes stay flat on the ground until the foot leaves it.
    const toe = add(b, d, 0.14)[1] - 0.05, soft = (x: number) => { const c = Math.max(0, Math.min(1, x)); return c * c * (3 - 2 * c); }, press = soft(1 - (toe - 0.01) / 0.16) * soft(-d[1] / 0.5); const flat = norm([d[0], 0, d[2]], d); return { a, m, b, side: hinge, k: cross(hinge, sh), d, t: norm([d[0] + (flat[0] - d[0]) * press, d[1] * (1 - press), d[2] + (flat[2] - d[2]) * press]), ...x }; };
  const arm = (s: number): Solved => { const a = add(add(waist, chest.u, THORAX), chest.r, SHOULDERW * s); const u = carry ? norm([0.02, -1, 0.2 * s]) : norm(add(side('u', s), [0, 0, s], 0.12)), f = carry ? norm([0.06, -1, 0.05 * s]) : norm(add(side('a', s), [0, 0, s], 0.1)); const m = add(a, u, UPPER), b = add(m, f, FORE); const ax = norm(sub(b, a)), p = sub(sub(m, a), mul(ax, dot(sub(m, a), ax))); const hinge = len(p) < 0.004 ? ([0, 0, -1] as V) : norm(cross(ax, p)); return { a, m, b, side: hinge, k: norm(p, [-1, 0, 0]), d: f, t: f, ...x }; };
  return { hip, pel, chest, head, waist, neck: add(waist, chest.u, THORAX + 0.075), br: 0, L: leg(-1), R: leg(1), l: arm(-1), r: arm(1) };
}
const floor = {} as Record<Gait, number>;
export function recorded(g: Gait, ph: number, carry = false): Body {
  // The lowest point of the foot in the whole stride touches the ground.
  if (floor[g] === undefined) { let y = Infinity; for (let i = 0; i < 48; i++) { const b = pose(g, i / 48, 0, false); y = Math.min(y, sole(b.L), sole(b.R)); } floor[g] = -y; }
  return pose(g, ph, floor[g], carry);
}
