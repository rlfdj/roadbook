/** Hand shapes. Fingers close one joint at a time until they touch what they hold, and the thumb is fitted over them.
 *  Everything here is worked out once, in the model's rest position; human.ts then places the whole hand. */
import { Quaternion, Vector3 } from 'three';
import type { V } from './rig';

export type Shape = 'relaxed' | 'flat' | 'fist' | 'grip' | 'cup' | 'hips';
/** A round thing being held: its axis and a point on it, in rest coordinates. */
export interface Grasp { axis: Vector3; at: Vector3; r: number; turns: Quaternion[] }
const v = (a: V) => new Vector3(a[0], a[1], a[2]);
const FLIP = new Vector3(1, 1, -1);
const rot = (ax: Vector3, a: number) => new Quaternion().setFromAxisAngle(ax, a);
/** Half the thickness of each finger section, and how deep the palm is, in metres. */
const THICK = [[0.012, 0.0105, 0.008], [0.0108, 0.0102, 0.0075], [0.0118, 0.0102, 0.0075], [0.0112, 0.0094, 0.007], [0.0098, 0.0078, 0.006]], PALM = 0.021;
const off = (p: Vector3, g: { axis: Vector3; at: Vector3 }) => { const d = p.clone().sub(g.at); return d.addScaledVector(g.axis, -d.dot(g.axis)).length(); };
const near = (p: Vector3, a: Vector3, b: Vector3) => { const d = b.clone().sub(a); const t = Math.min(1, Math.max(0, p.clone().sub(a).dot(d) / d.lengthSq())); return p.distanceTo(a.clone().addScaledVector(d, t)); };

export class Hand {
  readonly hand: Vector3; readonly palm: Vector3; private flex: Vector3; private index: Vector3; private wrist: Vector3; private j: Vector3[][]; private memo = new Map<string, Grasp>(); private twin?: Hand;
  /** With `twin`, every shape is the mirror image of the other hand's. */
  constructor(j: Record<string, V>, twin?: Hand) {
    this.twin = twin;
    this.wrist = v(j.wrist); this.j = [1, 2, 3, 4, 5].map(f => ['1', '2', '3', 'e'].map(k => v(j[`f${f}${k}`])));
    this.hand = this.j[2][0].clone().sub(this.wrist).normalize(); const across = this.j[1][0].clone().sub(this.j[4][0]).normalize(); this.palm = new Vector3().crossVectors(this.hand, across).normalize(); if (this.palm.dot(this.j[2][3].clone().sub(this.j[2][0])) < 0) this.palm.negate();
    this.flex = new Vector3().crossVectors(this.hand, this.palm).normalize(); this.index = this.flex.clone().multiplyScalar(Math.sign(this.flex.dot(across)));
  }
  private spot(x: number, y: number, z: number) { return this.wrist.clone().addScaledVector(this.hand, x).addScaledVector(this.index, y).addScaledVector(this.palm, z); }
  /** One finger bent by three angles, with its spread closed up by `close` (0 to 1). */
  private finger(f: number, bend: number[], close: number) {
    const p = this.j[f], d = p[1].clone().sub(p[0]); const side = rot(this.palm, Math.atan2(d.dot(this.flex), d.dot(this.hand)) * close); const at = [p[0]], q: Quaternion[] = []; let sum = 0;
    for (let i = 0; i < 3; i++) { sum += bend[i]; q.push(rot(this.flex, sum).multiply(side)); at.push(at[i].clone().add(p[i + 1].clone().sub(p[i]).applyQuaternion(q[i]))); } return { q, at };
  }
  /** Closes a finger round the thing held, base joint first. */
  private wrap(f: number, g: { axis: Vector3; at: Vector3; r: number }, close: number) {
    const a = [-0.3, 0, 0], most = [1.5, 1.75, 1.15]; const hits = (from: number) => { const { at } = this.finger(f, a, close); for (let i = from; i < 3; i++) for (let k = i === from ? 1 : 0; k <= 4; k++) { const p = at[i].clone().lerp(at[i + 1], k / 4); if (off(p, g) < g.r + THICK[f][i] * 0.98) return true; const o = p.sub(this.wrist); if (i > 0 && o.dot(this.hand) < 0.1 && o.dot(this.palm) < PALM + THICK[f][i] * 0.8) return true; } return false; };
    for (let i = 0; i < 3; i++) while (a[i] < most[i]) { a[i] += 0.02; if (hits(i)) { a[i] -= 0.02; break; } } return this.finger(f, a, close);
  }
  /** Finds the thumb position that best meets a cost, by trying smaller and smaller changes. */
  private thumb(cost: (at: Vector3[], bend: number) => number) {
    const p = this.j[0]; const d = p[2].clone().sub(p[1]).normalize(); const ax = new Vector3().crossVectors(d, this.index.clone().multiplyScalar(-0.75).addScaledVector(this.palm, 0.5)).normalize();
    const make = (x: number[]) => { const q0 = rot(this.hand, x[0]).multiply(rot(this.index, x[1])).multiply(rot(this.palm, x[2])); const q = [q0, q0.clone().multiply(rot(ax, x[3])), q0.clone().multiply(rot(ax, x[3] + x[4]))]; const at = [p[0]]; q.forEach((r, i) => at.push(at[i].clone().add(p[i + 1].clone().sub(p[i]).applyQuaternion(r)))); return { q, at }; };
    const total = (x: number[]) => { let c = cost(make(x).at, x[3] + x[4]) + 0.00004 * (x[0] ** 2 + x[1] ** 2 + x[2] ** 2) + 0.00001 * (x[3] - x[4]) ** 2; [1.25, 1.25, 1.25].forEach((m, i) => { c += 0.02 * Math.max(0, Math.abs(x[i]) - m) ** 2; }); c += 0.02 * (Math.max(0, -0.1 - x[3]) ** 2 + Math.max(0, x[3] - 1) ** 2 + Math.max(0, -0.15 - x[4]) ** 2 + Math.max(0, x[4] - 1.2) ** 2); return c; };
    let best: number[] = [], low = Infinity; for (const s of [[0, 0, 0, 0.3, 0.3], [0.8, 0, 0, 0.3, 0.3], [-0.8, 0, 0, 0.3, 0.3], [0, 0.7, 0, 0.3, 0.3], [0, -0.7, 0, 0.3, 0.3]]) { const x = [...s]; let c = total(x); for (let step = 0.3; step > 0.01; step *= 0.6) for (let pass = 0; pass < 4; pass++) for (let i = 0; i < 5; i++) for (const w of [step, -step]) { x[i] += w; const n = total(x); if (n < c) c = n; else x[i] -= w; } if (c < low) { low = c; best = x; } } return make(best);
  }
  shape(s: Shape, r = 0.014): Grasp {
    const key = s + r.toFixed(3); let g = this.memo.get(key); if (!g) { if (this.twin) { const o = this.twin.shape(s, r); g = { axis: o.axis.clone().multiply(FLIP), at: o.at.clone().multiply(FLIP), r, turns: o.turns.map(q => new Quaternion(-q.x, -q.y, q.z, q.w)) }; } else g = this.build(s, r); this.memo.set(key, g); } return g;
  }
  private build(s: Shape, r: number): Grasp {
    const g: Grasp = { axis: this.index.clone(), at: this.spot(0.08, 0, 0.03), r, turns: [] }; const fingers: { q: Quaternion[]; at: Vector3[] }[] = [];
    if (s === 'relaxed' || s === 'flat') { const flat = s === 'flat'; for (let f = 1; f < 5; f++) { const k = flat ? 0 : 1 + (f - 1) * 0.16; fingers.push(this.finger(f, flat ? [-0.2, -0.2, -0.16] : [0.24 * k, 0.3 * k, 0.16 * k], flat ? 0.3 : 0.75)); } }
    else {
      if (s === 'cup') { g.axis = this.hand.clone().multiplyScalar(0.5).addScaledVector(this.index, 0.866); g.at = this.spot(0.075, 0, PALM - 0.002 + r); }
      else if (s === 'hips') { g.axis = this.hand.clone().multiplyScalar(-0.35).addScaledVector(this.index, 0.937); g.at = this.spot(0.085, 0, PALM - 0.004 + r); }
      else { g.axis = this.index.clone().addScaledVector(this.hand, 0.14).normalize(); g.at = this.spot(0.106 - 0.0105 - r, 0, PALM - 0.004 + r); }
      for (let f = 1; f < 5; f++) fingers.push(this.wrap(f, g, s === 'hips' ? 0.35 : s === 'cup' ? 0.6 : 0.95));
    }
    const solid = (at: Vector3[]) => { let c = 0; for (let i = 1; i < 3; i++) for (let k = 1; k <= 3; k++) { const p = at[i].clone().lerp(at[i + 1], k / 3), t = THICK[0][i]; if (r && s !== 'relaxed' && s !== 'flat') c += Math.max(0, g.r + t * 0.9 - off(p, g)) ** 2; fingers.forEach((f, n) => { for (let q = 0; q < 3; q++) c += Math.max(0, (t + THICK[n + 1][q]) * 1.05 - near(p, f.at[q], f.at[q + 1])) ** 2; }); } return c * 40; };
    let aim: (at: Vector3[], bend: number) => number;
    if (s === 'grip' || s === 'fist') { const [a, b] = fingers; const m = a.at[1].clone().lerp(a.at[2], 0.75).lerp(b.at[1].clone().lerp(b.at[2], 0.7), 0.42); const o = m.clone().sub(g.at); o.addScaledVector(g.axis, -o.dot(g.axis)).normalize(); const to = m.addScaledVector(o, THICK[1][1] + THICK[0][2] * 0.9); aim = at => at[3].distanceToSquared(to); }
    else if (s === 'cup' || s === 'hips') aim = at => { const o = at[3].clone().sub(this.wrist); return (off(at[3], g) - r - THICK[0][2] * 0.9) ** 2 + (off(at[2], g) - r - THICK[0][1]) ** 2 + (s === 'hips' ? 0.6 : 0.05) * (o.dot(this.index) - (s === 'hips' ? 0.058 : 0.082)) ** 2 + (s === 'hips' ? 0.6 : 0.05) * (o.dot(this.hand) - (s === 'hips' ? 0.124 : 0.075)) ** 2; };
    else { const to = s === 'flat' ? this.spot(0.105, 0.075, 0.012) : this.spot(0.118, 0.047, 0.035); aim = (at, bend) => at[3].distanceToSquared(to) + 0.0004 * (bend - (s === 'flat' ? 0.1 : 0.45)) ** 2; }
    g.turns = [...this.thumb((at, bend) => aim(at, bend) + solid(at)).q, ...fingers.flatMap(f => f.q)]; return g;
  }
}
