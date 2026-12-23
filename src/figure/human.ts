/** Drives the anatomical figure from a solved Body. Every bone gets a world rotation and position directly, so the poses keep their ground contact.
 *  World and rest axes match rig.ts: x forward, y up, z the figure's right. */
import { BufferGeometry, Bone, Color, Group, Matrix4, MeshPhysicalMaterial, Quaternion, Skeleton, SkinnedMesh, Vector3, type Mesh, type Object3D } from 'three';
import { Hand, type Grasp, type Shape } from './hands';
import type { Prim } from './props';
import { mix, sole, type Body, type Frame, type Solved, type V } from './rig';
import { smooth } from './smooth';

type Side = 'L' | 'R';
export interface Rest { bones: string[]; /** halfway bones that keep a joint full when it bends: name, bone above, bone below, joint */ half: [string, string, string, string][]; joints: Record<string, V> & Record<Side, Record<string, V>> }
const v = (a: V) => new Vector3(a[0], a[1], a[2]);
const ID = new Quaternion(), clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const M = new Matrix4();
/** Rotation whose axes are x, y and x × y. */
function axes(x: Vector3, y: Vector3) { const z = new Vector3().crossVectors(x, y).normalize(); const x1 = x.clone().normalize(); const y1 = new Vector3().crossVectors(z, x1); return new Quaternion().setFromRotationMatrix(M.makeBasis(x1, y1, z)); }
/** Turns the rest pair of directions (main, second) onto the current pair. */
const turn = (r0: Vector3, r1: Vector3, a0: Vector3, a1: Vector3) => axes(a0, a1).multiply(axes(r0, r1).invert());
const frameQ = (f: Frame) => new Quaternion().setFromRotationMatrix(M.makeBasis(v(f.f), v(f.u), v(f.r)));
const square = (a: Vector3, to: Vector3) => a.clone().addScaledVector(to, -a.dot(to)).normalize();
const near = (p: Vector3, a: Vector3, b: Vector3) => { const d = b.clone().sub(a); return a.clone().addScaledVector(d, clamp(p.clone().sub(a).dot(d) / d.lengthSq())); };
const dir = (a: Vector3, b: Vector3) => b.clone().sub(a).normalize();

interface ArmRest { up: Vector3; fore: Vector3; hinge: Vector3; l1: number; l2: number }
interface LegRest { thigh: Vector3; shin: Vector3; hingeT: Vector3; hingeS: Vector3; l1: number; l2: number }
/** Which part of a leg each hand is laid on: rt is the right thigh, rs the right shin. */
export interface Lay { l: 'lt' | 'ls' | 'rt' | 'rs'; r: 'lt' | 'ls' | 'rt' | 'rs' }
export type Hands = Shape | Lay;

export class Human {
  readonly group = new Group(); private ix: Record<string, number> = {}; private bones: Bone[]; private skeleton: Skeleton; private j: Rest['joints']; private hipMid: Vector3; private shoulderMid: Vector3; private arms: Record<Side, ArmRest>; private legs: Record<Side, LegRest>; private ankle: number; private skin: SkinnedMesh[] = []; private hand: Record<Side, Hand>; private half: Rest['half'];
  constructor(scene: Object3D, rest: Rest) {
    rest.bones.forEach((b, i) => { this.ix[b] = i; }); this.j = rest.joints; this.half = rest.half; this.bones = rest.bones.map(() => { const b = new Bone(); b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false; return b; }); this.skeleton = new Skeleton(this.bones, this.bones.map(() => new Matrix4()));
    const parts: Mesh[] = []; scene.traverse(o => { if ((o as Mesh).isMesh) parts.push(o as Mesh); });
    for (const p of parts) {
      const shorts = p.name === 'shorts', eyes = p.name === 'eyes';
      const mat = new MeshPhysicalMaterial({ color: new Color(shorts ? '#23282c' : eyes ? '#a3a6a8' : '#a3a5a6'), vertexColors: true, roughness: shorts ? 0.85 : 0.56, sheen: shorts ? 0.4 : 0.25, sheenRoughness: 0.6, sheenColor: new Color('#ffffff') });
      const m = new SkinnedMesh(eyes ? (p.geometry as BufferGeometry) : smooth(p.geometry as BufferGeometry), mat); m.bind(this.skeleton, new Matrix4()); m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true; this.group.add(m); this.skin.push(m);
    }
    const J = this.j, mid = (k: string) => v(J.L[k]).add(v(J.R[k])).multiplyScalar(0.5); this.hipMid = mid('hip'); this.shoulderMid = mid('shoulder'); this.ankle = J.R.ankle[1]; const Z = new Vector3(0, 0, 1);
    const each = <T>(f: (j: Record<string, V>) => T): Record<Side, T> => ({ L: f(J.L), R: f(J.R) });
    this.legs = each(j => { const h = v(j.hip), k = v(j.knee), a = v(j.ankle); const thigh = dir(h, k), shin = dir(k, a); return { thigh, shin, hingeT: square(Z, thigh), hingeS: square(Z, shin), l1: h.distanceTo(k), l2: k.distanceTo(a) }; });
    const right = new Hand(J.R); this.hand = { R: right, L: new Hand(J.L, right) };
    this.arms = each(j => { const s = v(j.shoulder), e = v(j.elbow), w = v(j.wrist); const up = dir(s, e), fore = dir(e, w), ax = dir(s, w); const pole = square(dir(s, e), ax); const hinge = new Vector3().crossVectors(ax, pole).normalize(); return { up, fore, hinge: square(hinge, up), l1: s.distanceTo(e), l2: e.distanceTo(w) }; });
  }
  /** Puts a bone so that its rest joint sits at `at`, turned by `q`. */
  private put(name: string, q: Quaternion, restAt: Vector3, at: Vector3) { const m = this.bones[this.ix[name]].matrixWorld; m.makeRotationFromQuaternion(q); m.setPosition(at.clone().sub(restAt.clone().applyQuaternion(q))); return { q, to: (p: Vector3) => p.clone().applyMatrix4(m) }; }
  set(b: Body, hands: Hands, props: Prim[]) {
    const J = this.j, qp = frameQ(b.pel), qc = frameQ(b.chest), qh = frameQ(b.head); if (qp.dot(qc) < 0) qc.set(-qc.x, -qc.y, -qc.z, -qc.w);
    const pel = this.put('pelvis', qp, this.hipMid, v(b.hip));
    // Spine: the bend is shared by the lumbar joints, then nudged so that the shoulders sit where the pose puts them.
    const chain = ['spine05', 'spine04', 'spine03', 'chest'], share = [0.22, 0.48, 0.76, 1]; const qs = share.map(t => qp.clone().slerp(qc, t)); const at: Vector3[] = []; let pos = pel.to(v(J.spine05)); chain.forEach((n, i) => { if (i) pos = pos.clone().add(v(J[n]).sub(v(J[chain[i - 1]])).applyQuaternion(qs[i - 1])); at.push(pos); });
    const want = v(b.waist).addScaledVector(v(b.chest.u), 0.255); const err = want.sub(at[3].clone().add(this.shoulderMid.clone().sub(v(J.chest)).applyQuaternion(qs[3])));
    let chest = pel; chain.forEach((n, i) => { chest = this.put(n, qs[i], v(J[n]), at[i].clone().addScaledVector(err, share[i])); });
    // Breathing in: the belly and ribs grow forwards and a little sideways, from the back.
    if (b.br) for (const [n, k] of [['spine04', 0.09], ['spine03', 0.08], ['chest', 0.035]] as const) { const p = J[n], g = 1 + k * b.br, w = 1 + 0.35 * k * b.br; this.bones[this.ix[n]].matrixWorld.multiply(new Matrix4().makeTranslation(p[0] - 0.09, p[1], 0).scale(new Vector3(g, 1, w)).multiply(new Matrix4().makeTranslation(0.09 - p[0], -p[1], 0))); }
    const qn = qc.clone().slerp(qc.dot(qh) < 0 ? new Quaternion(-qh.x, -qh.y, -qh.z, -qh.w) : qh, 0.5); const neck = this.put('neck', qn, v(J.neck), chest.to(v(J.neck))); this.put('head', qh, v(J.head), neck.to(v(J.head)));
    this.leg('L', b.L, pel); this.leg('R', b.R, pel); this.arm('L', b.l, b, chest, hands, props); this.arm('R', b.r, b, chest, hands, props);
    for (const [n, up, down, joint] of this.half) { const s = n.slice(-1) as Side, j = v(/\.[LR]$/.test(n) ? J[s][joint] : (J[joint] as V)); const a = new Quaternion().setFromRotationMatrix(this.bones[this.ix[up]].matrixWorld), m = this.bones[this.ix[down]].matrixWorld; this.put(n, a.slerp(new Quaternion().setFromRotationMatrix(m), 0.5), j, j.clone().applyMatrix4(m)); }
  }
  private bend(a: Vector3, target: Vector3, side: Vector3, l1: number, l2: number) {
    const ax = target.clone().sub(a); // Near full reach the joint eases towards straight instead of snapping there.
    const top = l1 + l2, soft = 0.022, far = ax.length(), over = far - (top - soft); const d = Math.max(Math.abs(l1 - l2) + 0.01, over > 0 ? top - soft * Math.exp(-over / soft) * 0.98 - 0.0004 : far); ax.normalize(); const pole = square(new Vector3().crossVectors(side, ax), ax); const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), y = Math.sqrt(Math.max(0, l1 * l1 - x * x));
    const mid = a.clone().addScaledVector(ax, x).addScaledVector(pole, y), end = a.clone().addScaledVector(ax, d); return { mid, end, hinge: new Vector3().crossVectors(ax, pole).normalize() };
  }
  private leg(s: Side, l: Solved, pel: { q: Quaternion; to: (p: Vector3) => Vector3 }) {
    const J = this.j[s], r = this.legs[s]; const hip = pel.to(v(J.hip)); const d = v(l.d), up = new Vector3().crossVectors(v(l.side), d).normalize(); if (up.lengthSq() < 0.5) up.set(0, 1, 0);
    const target = v(l.b).addScaledVector(up, this.ankle - 0.08); const qf = turn(new Vector3(1, 0, 0), new Vector3(0, 1, 0), d, up);
    // The model's foot is a little longer than the skeleton's: near the ground, its own heel and ball are what touch.
    const low = sole(l); if (low < 0.08) { const under = (p: Vector3) => target.y + p.sub(v(J.ankle)).applyQuaternion(qf).y; const mine = Math.min(under(new Vector3(J.ankle[0] - 0.05, 0.004, J.ankle[2])), under(v(J.toe)) - 0.024); const near = 1 - clamp(low / 0.08); target.y += Math.max((low - mine) * near * near * (3 - 2 * near), Math.min(0, low) - mine); } const k = this.bend(hip, target, v(l.side), r.l1, r.l2); const thigh = dir(hip, k.mid), shin = dir(k.mid, k.end);
    const full = turn(r.thigh, r.hingeT, thigh, k.hinge); const swing = new Quaternion().setFromUnitVectors(r.thigh.clone().applyQuaternion(pel.q), thigh).multiply(pel.q); if (swing.dot(full) < 0) swing.set(-swing.x, -swing.y, -swing.z, -swing.w);
    const a = this.put('upperleg01.' + s, swing.slerp(full, 0.55), v(J.hip), hip); this.put('upperleg02.' + s, full, v(J.thigh2), a.to(v(J.thigh2)));
    const qs = turn(r.shin, r.hingeS, shin, k.hinge); const c = this.put('lowerleg01.' + s, qs, v(J.knee), k.mid);
    this.put('lowerleg02.' + s, qs, v(J.shin2), c.to(v(J.shin2))); const f = this.put('foot.' + s, qf, v(J.ankle), k.end); const t = v(l.t); const tu = new Vector3().crossVectors(v(l.side), t).normalize(); this.put('toes.' + s, turn(new Vector3(1, 0, 0), new Vector3(0, 1, 0), t, tu.lengthSq() < 0.5 ? up : tu), v(J.toe), f.to(v(J.toe)));
  }
  private arm(s: Side, l: Solved, b: Body, chest: { q: Quaternion; to: (p: Vector3) => Vector3 }, hands: Hands, props: Prim[]) {
    const J = this.j[s], r = this.arms[s], sg = s === 'R' ? 1 : -1; const ch = b.chest, D = dir(v(l.a), v(l.m)), u = v(ch.u), f = v(ch.f); const raise = Math.acos(clamp(-D.dot(u), -1, 1)), lift = raise < 0.8 ? (raise - 0.8) * 0.2 : ((raise - 0.8) / 2.25) * 0.55, reach = D.dot(f) * 0.2;
    // The shoulder blade follows the arm: up when it rises, forward when it reaches.
    const extra = new Quaternion().setFromAxisAngle(f, -lift * sg).multiply(new Quaternion().setFromAxisAngle(u, reach * sg)); const part = (t: number) => ID.clone().slerp(extra, t).multiply(chest.q);
    const cl = this.put('clav.' + s, part(0.55), v(J.clav), chest.to(v(J.clav))); const de = this.put('delt.' + s, part(1), v(J.delt), cl.to(v(J.delt))); const sh = de.to(v(J.shoulder));
    // Hands. What is held decides where the wrist goes: the handle lies across the palm, at the base of the fingers.
    const H = this.hand[s], d = v(l.d); let wrist = v(l.b), qh: Quaternion | undefined, shape = H.shape(hands === 'grip' || hands === 'cup' || hands === 'hips' || typeof hands === 'object' ? 'relaxed' : hands); const jw = v(J.wrist);
    const rods = props.filter((p): p is Extract<Prim, { k: 'rod' }> => p.k === 'rod'); const place = (g: Grasp, axis: Vector3, palm: Vector3, at: Vector3) => { shape = g; qh = turn(g.axis, H.palm, axis, palm); wrist = at.clone().sub(g.at.clone().sub(jw).applyQuaternion(qh)); };
    if (hands === 'cup') { const head = rods.filter(p => p.r > 0.04).sort((p, q) => v(q.a).add(v(q.b)).dot(u) - v(p.a).add(v(p.b)).dot(u))[0]; if (head) { const mid = v(head.a).add(v(head.b)).multiplyScalar(0.5), ax = dir(v(head.a), v(head.b)); if (ax.dot(u) < 0) ax.negate(); const palm = square(v(ch.r).multiplyScalar(-sg).addScaledVector(f, -0.05), ax); place(H.shape('cup', head.r), ax, palm, mid.addScaledVector(ax, -0.03)); } }
    else if (hands === 'hips' && v(l.b).distanceTo(v(b.hip)) < 0.32) { const p = b.pel; const R = 0.15; const palm = square(v(p.r).multiplyScalar(-sg).addScaledVector(v(p.f), 0.12), v(p.u)); place(H.shape('hips', R), v(p.u), palm, v(b.hip).addScaledVector(v(p.u), 0.135).addScaledVector(palm, R - 0.174)); }
    else if (hands === 'grip') { const g = wrist.clone().addScaledVector(d, 0.06); const legs = [b.L, b.R].map(q => ({ a: mix(q.b, q.m, 0.24), b: q.m, r: 0.046 })); const bar = rods.find(p => p.r < 0.03 && near(g, v(p.a), v(p.b)).distanceTo(g) < 0.05) ?? legs.find(p => near(g, v(p.a), v(p.b)).distanceTo(g) < 0.25); if (bar) { const ax = dir(v(bar.a), v(bar.b)), fd = dir(v(l.m), v(l.b)); const palm = square(new Vector3().crossVectors(ax, d), ax); const like = v(l.side).multiplyScalar(sg).sub(new Vector3().crossVectors(v(ch.r), fd).multiplyScalar(0.6)); if (palm.dot(like) < 0) palm.negate(); const G = H.shape('grip', bar.r); if (H.hand.clone().applyQuaternion(turn(G.axis, H.palm, ax, palm)).dot(d) < 0) ax.negate(); place(G, ax, palm, near(g, v(bar.a), v(bar.b))); } }
    // A hand laid on a leg: it turns to the skin as it comes close, then settles there.
    let laid: { q: Quaternion; w: number; g: Grasp } | undefined; if (typeof hands === 'object') {
      const on = hands[s === 'L' ? 'l' : 'r'], q = on[0] === 'l' ? b.L : b.R, thigh = on[1] === 't'; const p0 = v(thigh ? q.a : q.m), p1 = v(thigh ? q.m : q.b), g = wrist.clone().addScaledVector(d, 0.08); const at = near(g, p0, p1), t = at.distanceTo(p0) / p0.distanceTo(p1), rad = thigh ? 0.092 - 0.002 * t : 0.068 - 0.022 * t;
      const from = near(wrist, p0, p1), far = from.distanceTo(wrist), part = (a: number, b: number) => { const x = 1 - clamp((far - a) / (b - a)); return x * x * (3 - 2 * x); }; const w = part(0.17, 0.4), touch = part(0.145, 0.3);
      if (w > 0) { const G = H.shape('hips', 0.06), ax = dir(p0, p1), palm = square(from.sub(wrist), ax); if (H.hand.clone().applyQuaternion(turn(G.axis, H.palm, ax, palm)).dot(d) < 0) ax.negate(); const r = turn(G.axis, H.palm, ax, palm); laid = { q: r, w, g: G }; wrist.lerp(at.clone().addScaledVector(palm, 0.06 - rad).sub(G.at.clone().sub(jw).applyQuaternion(r)), touch); }
    }
    const k = this.bend(sh, wrist, v(l.side), r.l1, r.l2); const up = dir(sh, k.mid), fore = dir(k.mid, k.end);
    const full = turn(r.up, r.hinge, up, k.hinge); const base = part(1); const swing = new Quaternion().setFromUnitVectors(r.up.clone().applyQuaternion(base), up).multiply(base); if (swing.dot(full) < 0) swing.set(-swing.x, -swing.y, -swing.z, -swing.w);
    const a = this.put('upperarm01.' + s, swing.slerp(full, 0.45), v(J.shoulder), sh); this.put('upperarm02.' + s, full, v(J.arm2), a.to(v(J.arm2)));
    const qf = turn(r.fore, square(r.hinge, r.fore), fore, k.hinge); const e = this.put('lowerarm01.' + s, qf, v(J.elbow), k.mid);
    if (!qh) {
      // An empty hand faces the body, presses along the forearm when the wrist is bent back, and lies palm down on the floor or a bench.
      const neutral = square(k.hinge.clone().multiplyScalar(sg), d), push = square(fore, d); const bent = clamp((0.82 - d.dot(fore)) / 0.2); let palm = bent > 0 ? neutral.clone().lerp(push, bent) : neutral; if (palm.lengthSq() < 0.05) palm = push; palm = square(palm, d); const free = hands !== 'fist' && typeof hands !== 'object'; if (bent > 0.5 && free) shape = H.shape('flat');
      if (free && Math.abs(d.y) < 0.4 && (fore.y < -0.2 || k.end.y < 0.1)) { palm = square(new Vector3(0, -1, 0), d); shape = H.shape('flat'); } qh = turn(H.hand, H.palm, d, palm);
    }
    let turns = shape.turns; if (laid) { const { q, w, g } = laid; qh = qh.clone(); if (qh.dot(q) < 0) qh.set(-qh.x, -qh.y, -qh.z, -qh.w); qh.slerp(q, w); turns = turns.map((t, i) => t.clone().slerp(g.turns[i], w)); }
    if (qh.dot(qf) < 0) qh.set(-qh.x, -qh.y, -qh.z, -qh.w); const roll = turn(r.fore, square(r.hinge, r.fore), fore, square(k.hinge, fore)); const twist = qh.clone().multiply(roll.clone().invert()); { const c = new Vector3(twist.x, twist.y, twist.z).dot(fore), w = Math.hypot(c, twist.w) || 1; twist.set((fore.x * c) / w, (fore.y * c) / w, (fore.z * c) / w, twist.w / w); if (twist.w < 0) twist.set(-twist.x, -twist.y, -twist.z, -twist.w); }
    // The forearm takes up the turn of the hand but none of its bend.
    this.put('lowerarm02.' + s, ID.clone().slerp(twist, 0.6).multiply(qf), v(J.fore2), e.to(v(J.fore2))); const h = this.put('hand.' + s, qh, jw, k.end);
    for (let i = 0; i < 5; i++) { let at = h.to(v(J[`f${i + 1}1`])); for (let n = 0; n < 3; n++) { const o = this.put(`finger${i + 1}-${n + 1}.${s}`, qh.clone().multiply(turns[i * 3 + n]), v(J[`f${i + 1}${n + 1}`]), at); if (n < 2) at = o.to(v(J[`f${i + 1}${n + 2}`])); } }
  }
  free() { for (const m of this.skin) { (m.material as MeshPhysicalMaterial).dispose(); m.geometry.dispose(); } this.skeleton.dispose(); }
}
