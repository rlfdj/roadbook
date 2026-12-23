/** Turns a solved skeleton and its equipment into triangles. Skin is lofted along each limb, so joints bend without seams. */
import { add, ANKLE, cross, dot, len, mix, mul, norm, sub, type Body, type Solved, type V } from './rig';

export type Prim =
  | { k: 'box'; c: V; s: V; /** direction of the box's own up, for tilted pads */ n?: V; col?: Col }
  | { k: 'rod'; a: V; b: V; r: number; col?: Col }
  | { k: 'ball'; c: V; r: number; col?: Col };
export type Col = 'steel' | 'dark' | 'accent' | 'pad' | 'wall' | 'line';
const COL: Record<Col, V> = { steel: [0.72, 0.75, 0.76], dark: [0.36, 0.4, 0.41], accent: [0.96, 0.72, 0.05], pad: [0.27, 0.32, 0.33], wall: [0.15, 0.185, 0.18], line: [0.24, 0.29, 0.28] };
const SKIN: V = [0.66, 0.665, 0.67], SHORT: V = [0.17, 0.2, 0.21];

export class Mesh {
  pos: number[] = []; col: number[] = []; idx: number[] = []; nor = new Float32Array(0);
  clear() { this.pos.length = this.col.length = this.idx.length = 0; }
  get n() { return this.pos.length / 3; }
  v(p: V, c: V) { this.pos.push(p[0], p[1], p[2]); this.col.push(c[0], c[1], c[2]); }
  /** Closed tube through elliptical rings. x and y span each ring; pow above 2 squares it off. */
  loft(rings: { c: V; x: V; y: V; a: number; b: number; col: V; pow?: number }[], seg = 18) {
    const s = this.n; for (const r of rings) for (let i = 0; i < seg; i++) { const t = (i / seg) * 2 * Math.PI, e = 2 / (r.pow ?? 2); const c = Math.cos(t), q = Math.sin(t); this.v(add(add(r.c, r.x, r.a * Math.sign(c) * Math.abs(c) ** e), r.y, r.b * Math.sign(q) * Math.abs(q) ** e), r.col); }
    for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < seg; i++) { const a = s + j * seg + i, b = s + j * seg + ((i + 1) % seg); this.idx.push(a, b, a + seg, b, b + seg, a + seg); }
    for (const [j, f] of [[0, 1], [rings.length - 1, 0]]) { const m = this.n; this.v(rings[j].c, rings[j].col); for (let i = 0; i < seg; i++) { const a = s + j * seg + i, b = s + j * seg + ((i + 1) % seg); if (f) this.idx.push(m, b, a); else this.idx.push(m, a, b); } }
  }
  ball(c: V, x: V, y: V, z: V, r: V, col: V, seg = 14) { const rows = 9; this.loft(Array.from({ length: rows }, (_, i) => { const t = -Math.PI / 2 + (Math.PI * (i + 0.15)) / (rows - 0.7); return { c: add(c, z, r[2] * Math.sin(t)), x, y, a: r[0] * Math.cos(t), b: r[1] * Math.cos(t), col }; }), seg); }
  prim(p: Prim) {
    const col = COL[p.col ?? 'pad']; if (p.k === 'ball') return this.ball(p.c, [0, 0, 1], [1, 0, 0], [0, 1, 0], [p.r, p.r, p.r], col, 22);
    if (p.k === 'rod') { const z = norm(sub(p.b, p.a)); const x = norm(cross(z, Math.abs(z[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), y = cross(z, x); const L = len(sub(p.b, p.a)), e = Math.min(p.r * 0.18, L / 4); const at = (t: number, r: number) => ({ c: add(p.a, z, t), x, y, a: r, b: r, col }); const seg = 20; this.loft([at(0, p.r - e), at(e, p.r)], seg); this.loft([at(e, p.r), at(L - e, p.r)], seg); this.loft([at(L - e, p.r), at(L, p.r - e)], seg); return; }
    const n = norm(p.n ?? [0, 1, 0]); const z: V = [0, 0, 1]; const x = norm(cross(n, z), [1, 0, 0]); const h = mul(p.s, 0.5); const c = (i: number, j: number, k: number) => add(add(add(p.c, x, i * h[0]), n, j * h[1]), z, k * h[2]);
    for (const [a, b, d, e] of [[c(1, -1, -1), c(1, 1, -1), c(1, 1, 1), c(1, -1, 1)], [c(-1, -1, 1), c(-1, 1, 1), c(-1, 1, -1), c(-1, -1, -1)], [c(-1, 1, -1), c(-1, 1, 1), c(1, 1, 1), c(1, 1, -1)], [c(-1, -1, 1), c(-1, -1, -1), c(1, -1, -1), c(1, -1, 1)], [c(1, -1, 1), c(1, 1, 1), c(-1, 1, 1), c(-1, -1, 1)], [c(-1, -1, -1), c(-1, 1, -1), c(1, 1, -1), c(1, -1, -1)]]) { const s = this.n; for (const q of [a, b, d, e]) this.v(q, col); this.idx.push(s, s + 1, s + 2, s, s + 2, s + 3); }
  }
  /** Smooth normals, always pointing away from the inside of the loft they belong to. */
  normals() {
    const p = this.pos; if (this.nor.length !== p.length) this.nor = new Float32Array(p.length); const n = this.nor; n.fill(0); const ix = this.idx;
    for (let i = 0; i < ix.length; i += 3) { const a = ix[i] * 3, b = ix[i + 1] * 3, c = ix[i + 2] * 3; const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2]; const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const k of [a, b, c]) { n[k] += x; n[k + 1] += y; n[k + 2] += z; } }
    return n;
  }
}

type Ring = [at: number, front: number, side: number, off?: number];
/** at: 0–1 along the first bone, 1–2 along the second. front/side: half sizes. off: shift towards the front. */
const LEG: Ring[] = [[-0.16, 0.06, 0.055], [-0.06, 0.086, 0.078], [0.06, 0.094, 0.086], [0.2, 0.092, 0.084, 0.004], [0.36, 0.086, 0.077, 0.007], [0.52, 0.078, 0.069, 0.008], [0.68, 0.067, 0.06, 0.006], [0.8, 0.059, 0.054, 0.003], [0.9, 0.055, 0.051, 0.002], [0.97, 0.054, 0.051, 0.003], [1.03, 0.053, 0.05, 0.002], [1.1, 0.051, 0.049, -0.003], [1.2, 0.055, 0.052, -0.01], [1.32, 0.057, 0.054, -0.014], [1.45, 0.052, 0.049, -0.012], [1.6, 0.043, 0.04, -0.007], [1.75, 0.034, 0.032, -0.003], [1.88, 0.03, 0.028], [2, 0.031, 0.03], [2.06, 0.026, 0.026]];
const ARM: Ring[] = [[-0.2, 0.03, 0.028], [-0.12, 0.05, 0.046], [0, 0.06, 0.054], [0.12, 0.059, 0.052], [0.28, 0.052, 0.046], [0.45, 0.047, 0.041, 0.004], [0.62, 0.044, 0.038, 0.004], [0.8, 0.038, 0.035], [0.92, 0.036, 0.035], [1, 0.036, 0.036], [1.08, 0.037, 0.038], [1.22, 0.04, 0.039, 0.002], [1.38, 0.038, 0.036], [1.58, 0.031, 0.031], [1.78, 0.025, 0.026], [1.94, 0.021, 0.025], [2.02, 0.02, 0.026]];
function limb(m: Mesh, s: Solved, rings: Ring[], color: (at: number) => V) {
  const a1 = norm(sub(s.m, s.a)), a2 = norm(sub(s.b, s.m)); const l1 = len(sub(s.m, s.a)), l2 = len(sub(s.b, s.m)); const w = 0.13;
  m.loft(rings.map(([at, f, sd, off = 0]) => { const near = Math.max(-1, Math.min(1, (at - 1) / w)); let c: V, ax: V; if (Math.abs(near) < 1) { const t = (near + 1) / 2; const p = add(s.m, a1, -w * l1), q = add(s.m, a2, w * l2); c = mix(mix(p, s.m, t), mix(s.m, q, t), t); ax = norm(mix(a1, a2, t), a1); } else if (at < 1) { c = add(s.a, a1, at * l1); ax = a1; } else { c = add(s.m, a2, (at - 1) * l2); ax = a2; } const front = cross(s.side, ax); return { c: add(c, front, off), x: front, y: s.side, a: f, b: sd, col: color(at) }; }), 18);
}
function foot(m: Mesh, s: Solved, out: number) {
  const d = s.d, up = norm(cross(s.side, d), [0, 1, 0]), side = norm(cross(d, up)); const base = add(s.b, up, -ANKLE); const rings: [number, number, number, number?][] = [[-0.062, 0.03, 0.016, 0.012], [-0.054, 0.052, 0.027, 0.004], [-0.035, 0.074, 0.033], [-0.008, 0.09, 0.034], [0.022, 0.088, 0.034], [0.05, 0.07, 0.035, 0.006], [0.08, 0.055, 0.039, 0.007], [0.108, 0.042, 0.044, 0.003], [0.132, 0.032, 0.046], [0.15, 0.024, 0.043]];
  const k = 1 - 0.1 * s.arch; m.loft(rings.map(([x, h, w, lift = 0]) => { const y = lift + (x > 0.02 && x < 0.1 ? 0.014 * s.arch : 0); return { c: add(add(base, d, x > 0 ? x * k : x), up, y + (h - lift) / 2 + 0.002), x: up, y: side, a: Math.max(0.006, (h - lift) / 2), b: w, col: SKIN, pow: 2.3 }; }), 16);
  for (let i = 0; i < 5; i++) { const big = i === 0; const z = -out * (0.03 - i * 0.0162); const r = big ? 0.0125 : 0.0088 - i * 0.0003; const L = (big ? 0.05 : 0.044 - i * 0.004); const lift = ((big ? s.big : s.small) * Math.PI) / 180; const t = norm(sub(s.t, mul(side, dot(s.t, side))), d); const tu = norm(cross(s.side, t), up); const dir = add(mul(t, Math.cos(lift)), tu, Math.sin(lift)); const root = add(add(add(base, d, (0.142 - i * 0.006) * k), up, r + 0.002), side, z); const nx = norm(cross(side, dir)); m.loft([-0.3, 0, 0.35, 0.7, 0.9, 1].map((q, j) => ({ c: add(root, dir, q * L), x: nx, y: side, a: r * [0.8, 1, 0.92, 0.95, 0.75, 0.3][j], b: r * [0.8, 1, 0.92, 1, 0.8, 0.35][j], col: SKIN })), 10); }
}
function hand(m: Mesh, s: Solved, grip: boolean) {
  const d = s.d; let y = sub(s.side, mul(d, dot(s.side, d))); const fore = norm(sub(s.b, s.m)); if (dot(d, fore) < 0.75) y = cross(d, [0, 1, 0]); y = norm(y, [0, 0, 1]); const x = norm(cross(y, d)); const w = grip ? [[-0.01, 0.02, 0.025], [0.02, 0.022, 0.034], [0.05, 0.03, 0.04], [0.08, 0.032, 0.04], [0.1, 0.022, 0.032], [0.106, 0.01, 0.018]] : [[-0.01, 0.018, 0.025], [0.02, 0.016, 0.034], [0.05, 0.0145, 0.041], [0.085, 0.013, 0.041], [0.12, 0.0105, 0.037], [0.155, 0.008, 0.029], [0.175, 0.004, 0.016]];
  m.loft(w.map(([t, a, b]) => ({ c: add(s.b, d, t), x, y, a, b, col: SKIN })), 14); const th = norm(add(d, y, grip ? 0.2 : 0.8)); const r0 = add(s.b, y, 0.024); m.loft([0, 0.3, 0.65, 0.95, 1.05].map((t, i) => ({ c: add(add(r0, th, t * 0.07), d, 0.012), x, y: norm(cross(th, x)), a: [0.012, 0.012, 0.011, 0.008, 0.003][i], b: [0.012, 0.012, 0.011, 0.008, 0.003][i], col: SKIN })), 10);
}
const TORSO: [y: number, depth: number, width: number, off: number, pow?: number][] = [[-0.115, 0.045, 0.06, -0.01], [-0.09, 0.085, 0.125, -0.012], [-0.05, 0.108, 0.158, -0.016], [0, 0.114, 0.168, -0.018, 2.2], [0.05, 0.106, 0.162, -0.012, 2.2], [0.1, 0.095, 0.148, -0.004, 2.2], [0.16, 0.089, 0.136, 0.002, 2.3], [0.22, 0.093, 0.139, 0.004, 2.3], [0.28, 0.103, 0.15, 0.004, 2.4], [0.34, 0.112, 0.166, 0.004, 2.5], [0.39, 0.112, 0.178, 0.003, 2.4], [0.43, 0.1, 0.186, -0.003, 2.2], [0.465, 0.082, 0.176, -0.008], [0.492, 0.067, 0.136, -0.012], [0.515, 0.057, 0.088, -0.012], [0.545, 0.051, 0.056, -0.006], [0.585, 0.049, 0.051, 0.002], [0.63, 0.047, 0.048, 0.008]];
function torso(m: Mesh, b: Body) {
  const H = 0.2; m.loft(TORSO.map(([y, dp, w, off, pow]) => { const t = Math.max(0, Math.min(1, (y - (H - 0.12)) / 0.24)), s = t * t * (3 - 2 * t); const nk = Math.max(0, Math.min(1, (y - 0.5) / 0.13)); let u = norm(mix(b.pel.u, b.chest.u, s)), f = norm(mix(b.pel.f, b.chest.f, s)); let c: V; if (y <= H - 0.12) c = add(b.hip, b.pel.u, y); else if (y >= H + 0.12) c = add(b.waist, b.chest.u, y - H); else { const p = add(b.waist, b.pel.u, -0.12), q = add(b.waist, b.chest.u, 0.12); c = mix(mix(p, b.waist, t), mix(b.waist, q, t), t); }
    if (nk > 0) { u = norm(mix(b.chest.u, b.head.u, nk * 0.8)); f = norm(mix(b.chest.f, b.head.f, nk * 0.8)); c = add(add(b.waist, b.chest.u, 0.3), u, y - 0.5); } f = norm(sub(f, mul(u, dot(f, u)))); const belly = y > 0.05 && y < 0.3 ? 0.03 * b.br * Math.sin(((y - 0.05) / 0.25) * Math.PI) : 0; return { c: add(c, f, off + belly / 2), x: f, y: cross(u, f), a: dp + belly / 2, b: w, col: y < 0.085 ? SHORT : SKIN, pow }; }), 26);
}
function head(m: Mesh, b: Body) {
  const u = b.head.u, f = b.head.f, r = cross(f, u); const o = add(add(add(b.waist, b.chest.u, 0.3), norm(mix(b.chest.u, b.head.u, 0.8)), 0.085), u, 0); const at = (y: number, x: number): V => add(add(o, u, y), f, x);
  m.loft(([[-0.012, 0.03, 0.026, 0.045], [0, 0.05, 0.04, 0.034], [0.022, 0.07, 0.053, 0.022], [0.05, 0.083, 0.063, 0.014], [0.08, 0.091, 0.07, 0.008], [0.115, 0.097, 0.075, 0.002], [0.15, 0.097, 0.077, -0.002], [0.18, 0.089, 0.072, -0.005], [0.205, 0.071, 0.059, -0.008], [0.222, 0.046, 0.039, -0.01], [0.231, 0.018, 0.015, -0.01]] as [number, number, number, number][]).map(([y, a, w, x]) => ({ c: at(y, x), x: f, y: mul(r, -1), a, b: w, col: SKIN, pow: 2.15 })), 22);
  m.loft(([[0.118, 0.006, 0.006, 0.094], [0.1, 0.012, 0.009, 0.098], [0.082, 0.02, 0.013, 0.1], [0.072, 0.014, 0.014, 0.098], [0.068, 0.006, 0.008, 0.094]] as [number, number, number, number][]).map(([y, a, w, x]) => ({ c: at(y, x), x: f, y: r, a, b: w, col: SKIN })), 10);
  for (const s of [-1, 1]) m.ball(add(at(0.095, -0.012), r, 0.072 * s), f, mul(r, -1), u, [0.017, 0.009, 0.03], SKIN, 10);
}
export function body(m: Mesh, b: Body, grip: boolean) {
  torso(m, b); head(m, b); for (const [s, o] of [[b.L, -1], [b.R, 1]] as [Solved, number][]) { limb(m, s, LEG, at => (at < 0.44 ? SHORT : SKIN)); foot(m, s, o); }
  for (const s of [b.l, b.r]) { limb(m, s, ARM, () => SKIN); hand(m, s, grip); }
}
