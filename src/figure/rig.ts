/** The demonstration figure's skeleton. Metres; x is forward, y is up, z is the figure's right. No DOM, so it can be tested. */
export type V = [number, number, number];
export const add = (a: V, b: V, k = 1): V => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a: V, k: number): V => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a: V) => Math.hypot(a[0], a[1], a[2]);
export const norm = (a: V, or: V = [0, 1, 0]): V => { const l = len(a); return l < 1e-6 ? or : mul(a, 1 / l); };
export const mix = (a: V, b: V, t: number): V => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const R = Math.PI / 180;

export const THIGH = 0.43, SHIN = 0.42, UPPER = 0.29, FORE = 0.26, ANKLE = 0.08, HIPW = 0.095, SHOULDERW = 0.182, LUMBAR = 0.2, THORAX = 0.255;

/** Orientation: lean forward, turn right, tilt to the right, then spin about the body's own long axis. Degrees. */
export type O = [lean: number, yaw?: number, roll?: number, spin?: number];
/** A joint name another limb can hold on to. */
export type At = 'lk' | 'rk' | 'la' | 'ra' | 'ls' | 'rs' | 'lt' | 'rt' | 'lf' | 'rf';
export interface Limb {
  /** world target for the ankle or wrist */ p?: V;
  /** target in the chest or pelvis frame: forward, up, outward */ ch?: V; pl?: V;
  /** target on another joint, with an offset */ at?: At; o?: V;
  /** joint angles instead of a target: flexion, abduction, bend of the knee or elbow */ a?: number; b?: number; e?: number;
  /** where the knee or elbow points */ k?: V;
  /** direction of the foot or hand, and of the toes */ d?: V; t?: V;
  /** foot pointed, when no direction is given */ q?: number;
  /** a straight limb: the target only gives the direction */ s?: boolean;
  /** foot details: arch lifted, big toe and small toes raised */ arch?: number; big?: number; small?: number;
}
export interface Pose { h: V; o?: O; c?: O; n?: O; L?: Limb; R?: Limb; l?: Limb; r?: Limb; /** clearance of the lowest foot; the hip height follows */ g?: number; /** breath, 0–1 */ br?: number }

export interface Frame { u: V; f: V; r: V }
const frame = (o: O): Frame => { const [l, y = 0, ro = 0, sp = 0] = o; const cy = Math.cos(y * R), sy = Math.sin(y * R); const f0: V = [cy, 0, sy], r0: V = [-sy, 0, cy], up: V = [0, 1, 0]; const u1 = add(mul(up, Math.cos(ro * R)), r0, Math.sin(ro * R)); const u = add(mul(u1, Math.cos(l * R)), f0, Math.sin(l * R)); const f1 = add(mul(f0, Math.cos(l * R)), u1, -Math.sin(l * R)); const r1 = cross(f1, u); const f = add(mul(f1, Math.cos(sp * R)), r1, Math.sin(sp * R)); return { u, f, r: cross(f, u) }; };
const blend = (a: Frame, b: Frame, t: number): Frame => { const u = norm(mix(a.u, b.u, t)); const f = norm(sub(mix(a.f, b.f, t), mul(u, dot(mix(a.f, b.f, t), u))), [1, 0, 0]); return { u, f, r: cross(f, u) }; };

/** One solved limb. `miss` is how far the target was out of reach. */
export interface Solved { a: V; m: V; b: V; side: V; d: V; t: V; k: V; arch: number; big: number; small: number; ang?: [number, number, number, number]; miss: number }
function ik(a: V, target: V, k: V, l1: number, l2: number): { m: V; b: V; side: V; miss: number } {
  const v = sub(target, a); const want = len(v); const d = Math.min(Math.max(want, 0.05), (l1 + l2) * 0.9995); const ax = norm(v, [0, -1, 0]); let pole = sub(k, mul(ax, dot(k, ax))); pole = norm(pole, Math.abs(ax[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]);
  const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d); const y = Math.sqrt(Math.max(0, l1 * l1 - x * x)); return { m: add(add(a, ax, x), pole, y), b: add(a, ax, d), side: norm(cross(ax, pole)), miss: Math.max(0, want - d) };
}
interface Core { hip: V; pel: Frame; chest: Frame; head: Frame; waist: V; neck: V; br: number }
export interface Body extends Core { L: Solved; R: Solved; l: Solved; r: Solved }

function core(p: Pose): Core { const pel = frame(p.o ?? [0]), chest = p.c ? frame(p.c) : pel, head = p.n ? frame(p.n) : chest; return place(p.h, pel, chest, head, p.br ?? 0); }
function place(hip: V, pel: Frame, chest: Frame, head: Frame, br: number): Core { const waist = add(hip, pel.u, LUMBAR); return { hip, pel, chest, head, waist, neck: add(waist, chest.u, THORAX + 0.075), br }; }

/** Fills in the joints of a leg given by angles. */
function fk(root: V, fr: Frame, side: number, a: number, b: number, e: number, l1: number, l2: number, knee: boolean): { m: V; b: V; k: V; side: V } {
  const ca = Math.cos(a * R), sa = Math.sin(a * R); const out = mul(fr.r, side); const d = norm(add(mul(add(mul(fr.u, -ca), fr.f, sa), Math.cos(b * R)), out, Math.sin(b * R))); const front = add(mul(fr.f, ca), fr.u, sa); const pole = norm(sub(front, mul(d, dot(front, d)))); const s = knee ? -1 : 1; const v = add(mul(d, Math.cos(e * R)), pole, s * Math.sin(e * R)); const m = add(root, d, l1); const k = knee ? pole : mul(pole, -1);
  return { m, b: add(m, v, l2), k, side: norm(cross(d, k)) };
}
const footDir = (m: V, b: V, side: V, q: number): V => { const ax = norm(sub(b, m)); const front = cross(side, ax); return norm(add(mul(front, Math.cos(q * R)), ax, Math.sin(q * R))); };

function leg(c: Core, l: Limb, side: number, other?: Solved): Solved {
  const root = add(c.hip, c.pel.r, HIPW * side); const x = { arch: l.arch ?? 0, big: l.big ?? 0, small: l.small ?? 0 };
  if (l.a !== undefined) { const j = fk(root, c.pel, side, l.a, l.b ?? 0, l.e ?? 0, THIGH, SHIN, true); const d = l.d ? norm(l.d) : footDir(j.m, j.b, j.side, l.q ?? 0); return { a: root, m: j.m, b: j.b, side: j.side, k: j.k, d, t: l.t ?? d, ...x, ang: [l.a, l.b ?? 0, l.e ?? 0, l.q ?? 0], miss: 0 }; }
  const target = l.at && other ? add(joint({ L: other, R: other }, l.at), l.o ?? [0, 0, 0]) : l.pl ? local(c.hip, c.pel, l.pl, side) : l.p ?? add(root, c.pel.u, -0.84); const k = l.k ?? add(l.d ?? c.pel.f, [0, 0.6, 0]); const j = ik(root, target, k, THIGH, SHIN); const d = l.d ? norm(l.d) : footDir(j.m, j.b, j.side, l.q ?? 0); return { a: root, m: j.m, b: j.b, side: j.side, k, d, t: l.t ?? d, ...x, miss: l.s ? 0 : j.miss };
}
const local = (o: V, f: Frame, v: V, side: number): V => add(add(add(o, f.f, v[0]), f.u, v[1]), f.r, v[2] * side);
export function joint(b: { L: Solved; R: Solved }, at: At): V { const s = at[0] === 'l' ? b.L : b.R; switch (at[1]) { case 'k': return s.m; case 'a': return s.b; case 's': return mix(s.m, s.b, 0.3); case 't': return mix(s.a, s.m, 0.72); default: return add(s.b, s.d, 0.12); } }
function arm(c: Core, l: Limb, side: number, legs: { L: Solved; R: Solved }): Solved {
  let root = add(add(c.waist, c.chest.u, THORAX), c.chest.r, SHOULDERW * side); const lift = (d: V) => { root = add(add(root, c.chest.u, 0.05 * Math.max(0, dot(norm(d), c.chest.u))), c.chest.r, -0.02 * side * Math.max(0, dot(norm(d), c.chest.u))); };
  const back: V = add(add(mul(c.chest.f, -1), c.chest.u, -0.7), c.chest.r, 0.45 * side); const x = { arch: 0, big: 0, small: 0 };
  if (l.p || l.ch || l.pl || l.at) { const target = l.p ?? (l.ch ? local(c.waist, c.chest, l.ch, side) : l.pl ? local(c.hip, c.pel, l.pl, side) : add(joint(legs, l.at!), l.o ?? [0, 0, 0])); lift(sub(target, root)); const k = l.k ?? back; const j = ik(root, target, k, UPPER, FORE); const d = l.d ? norm(l.d) : norm(sub(j.b, j.m)); return { a: root, m: j.m, b: j.b, side: j.side, k, d, t: d, ...x, miss: l.s || l.at ? 0 : j.miss }; }
  const a = l.a ?? 6, b = l.b ?? 7, e = l.e ?? 14; const p0 = fk(root, c.chest, side, a, b, 0, 1, 0, false); lift(sub(p0.m, root)); const j = fk(root, c.chest, side, a, b, e, UPPER, FORE, false); const d = l.d ? norm(l.d) : norm(sub(j.b, j.m)); return { a: root, m: j.m, b: j.b, side: j.side, k: j.k, d, t: d, ...x, ang: [a, b, e, 0], miss: 0 };
}
/** Lowest point of a foot below its ankle. */
export function sole(s: Solved): number { const up = norm(cross(s.side, s.d)); let y = Infinity; for (const [x, dir] of [[-0.05, s.d], [0.13, s.d]] as [number, V][]) y = Math.min(y, add(add(s.b, dir, x), up, -ANKLE)[1]); return y; }

export function solve(p: Pose): Body {
  const go = (q: Pose): Body => { const c = core(q); const first = q.R?.at ? 'L' : 'R'; const A = leg(c, q[first] ?? {}, first === 'L' ? -1 : 1); const second = first === 'L' ? 'R' : 'L'; const B = leg(c, q[second] ?? {}, second === 'L' ? -1 : 1, A); const legs = first === 'L' ? { L: A, R: B } : { L: B, R: A }; return { ...c, ...legs, l: arm(c, q.l ?? {}, -1, legs), r: arm(c, q.r ?? {}, 1, legs) }; };
  if (p.g === undefined) return go(p); const b = go({ ...p, h: [p.h[0], 0, p.h[2]] }); return go({ ...p, h: [p.h[0], p.g - Math.min(sole(b.L), sole(b.R)), p.h[2]] });
}

/** Between two solved poses. Limbs given by angles in both turn about the joint; the others move their end point. */
export function between(a: Body, b: Body, t: number): Body {
  const c = place(mix(a.hip, b.hip, t), blend(a.pel, b.pel, t), blend(a.chest, b.chest, t), blend(a.head, b.head, t), a.br + (b.br - a.br) * t);
  const limb = (x: Solved, y: Solved): Limb => { const n = (i: number) => x.ang![i] + (y.ang![i] - x.ang![i]) * t; const e = { arch: x.arch + (y.arch - x.arch) * t, big: x.big + (y.big - x.big) * t, small: x.small + (y.small - x.small) * t }; const d = norm(mix(x.d, y.d, t), x.d), tt = norm(mix(x.t, y.t, t), x.t); return x.ang && y.ang ? { a: n(0), b: n(1), e: n(2), q: n(3), ...e } : { p: mix(x.b, y.b, t), k: norm(mix(norm(x.k), norm(y.k), t), [0, 1, 0]), d, t: tt, ...e }; };
  const L = leg(c, limb(a.L, b.L), -1), Rr = leg(c, limb(a.R, b.R), 1); return { ...c, L, R: Rr, l: arm(c, limb(a.l, b.l), -1, { L, R: Rr }), r: arm(c, limb(a.r, b.r), 1, { L, R: Rr }) };
}
export const shift = (b: Body, v: V): Body => { const s = (l: Solved): Solved => ({ ...l, a: add(l.a, v), m: add(l.m, v), b: add(l.b, v) }); return { ...b, hip: add(b.hip, v), waist: add(b.waist, v), neck: add(b.neck, v), L: s(b.L), R: s(b.R), l: s(b.l), r: s(b.r) }; };
const mz = (v?: V): V | undefined => v && [v[0], v[1], -v[2]];
/** Left and right exchanged. */
export function mirror(p: Pose): Pose { const o = (x?: O): O | undefined => x && [x[0], -(x[1] ?? 0), -(x[2] ?? 0), -(x[3] ?? 0)]; const swap = (a?: At) => a && ((a[0] === 'l' ? 'r' : 'l') + a[1]) as At; const l = (x?: Limb): Limb | undefined => x && { ...x, p: mz(x.p), k: mz(x.k), d: mz(x.d), t: mz(x.t), o: mz(x.o), at: swap(x.at) }; return { ...p, h: mz(p.h)!, o: o(p.o), c: o(p.c), n: o(p.n), L: l(p.R), R: l(p.L), l: l(p.r), r: l(p.l) }; }
