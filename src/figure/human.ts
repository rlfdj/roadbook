/** Drives the anatomical figure from a solved Body. Every bone gets a world rotation and position directly, so the poses keep their ground contact.
 *  World and rest axes match rig.ts: x forward, y up, z the figure's right. */
import { BufferGeometry, Bone, Color, Group, Matrix4, MeshPhysicalMaterial, Quaternion, Skeleton, SkinnedMesh, Vector3, type Mesh, type Object3D } from 'three';
import type { Prim } from './props';
import type { Body, Frame, Solved, V } from './rig';

type Side = 'L' | 'R';
export interface Rest { bones: string[]; joints: Record<string, V> & Record<Side, Record<string, V>> }
const v = (a: V) => new Vector3(a[0], a[1], a[2]);
const ID = new Quaternion(), clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const M = new Matrix4();
/** Rotation whose axes are x, y and x × y. */
function axes(x: Vector3, y: Vector3) { const z = new Vector3().crossVectors(x, y).normalize(); const x1 = x.clone().normalize(); const y1 = new Vector3().crossVectors(z, x1); return new Quaternion().setFromRotationMatrix(M.makeBasis(x1, y1, z)); }
/** Turns the rest pair of directions (main, second) onto the current pair. */
const turn = (r0: Vector3, r1: Vector3, a0: Vector3, a1: Vector3) => axes(a0, a1).multiply(axes(r0, r1).invert());
const frameQ = (f: Frame) => new Quaternion().setFromRotationMatrix(M.makeBasis(v(f.f), v(f.u), v(f.r)));
const square = (a: Vector3, to: Vector3) => a.clone().addScaledVector(to, -a.dot(to)).normalize();
const dir = (a: Vector3, b: Vector3) => b.clone().sub(a).normalize();

interface ArmRest { up: Vector3; fore: Vector3; hinge: Vector3; hand: Vector3; palm: Vector3; l1: number; l2: number }
interface LegRest { thigh: Vector3; shin: Vector3; hingeT: Vector3; hingeS: Vector3; l1: number; l2: number }
export type Hands = 'relaxed' | 'grip' | 'fist' | 'flat';

export class Human {
  readonly group = new Group(); private ix: Record<string, number> = {}; private bones: Bone[]; private skeleton: Skeleton; private j: Rest['joints']; private hipMid: Vector3; private shoulderMid: Vector3; private arms: Record<Side, ArmRest>; private legs: Record<Side, LegRest>; private ankle: number; private skin: SkinnedMesh[] = [];
  constructor(scene: Object3D, rest: Rest) {
    rest.bones.forEach((b, i) => { this.ix[b] = i; }); this.j = rest.joints; this.bones = rest.bones.map(() => { const b = new Bone(); b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false; return b; }); this.skeleton = new Skeleton(this.bones, this.bones.map(() => new Matrix4()));
    const parts: Mesh[] = []; scene.traverse(o => { if ((o as Mesh).isMesh) parts.push(o as Mesh); });
    for (const p of parts) {
      const shorts = p.name === 'shorts', eyes = p.name === 'eyes';
      const mat = new MeshPhysicalMaterial({ color: new Color(shorts ? '#23282c' : eyes ? '#a3a6a8' : '#a3a5a6'), vertexColors: true, roughness: shorts ? 0.85 : 0.56, sheen: shorts ? 0.4 : 0.25, sheenRoughness: 0.6, sheenColor: new Color('#ffffff') });
      const m = new SkinnedMesh(p.geometry as BufferGeometry, mat); m.bind(this.skeleton, new Matrix4()); m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true; this.group.add(m); this.skin.push(m);
    }
    const J = this.j, mid = (k: string) => v(J.L[k]).add(v(J.R[k])).multiplyScalar(0.5); this.hipMid = mid('hip'); this.shoulderMid = mid('shoulder'); this.ankle = J.R.ankle[1]; const Z = new Vector3(0, 0, 1);
    const each = <T>(f: (j: Record<string, V>) => T): Record<Side, T> => ({ L: f(J.L), R: f(J.R) });
    this.legs = each(j => { const h = v(j.hip), k = v(j.knee), a = v(j.ankle); const thigh = dir(h, k), shin = dir(k, a); return { thigh, shin, hingeT: square(Z, thigh), hingeS: square(Z, shin), l1: h.distanceTo(k), l2: k.distanceTo(a) }; });
    this.arms = each(j => { const s = v(j.shoulder), e = v(j.elbow), w = v(j.wrist); const up = dir(s, e), fore = dir(e, w), ax = dir(s, w); const pole = square(dir(s, e), ax); const hinge = new Vector3().crossVectors(ax, pole).normalize(); const hand = dir(w, v(j.f31)); const across = dir(v(j.f51), v(j.f21)); let palm = new Vector3().crossVectors(hand, across).normalize(); if (palm.dot(v(j.f3e).sub(v(j.f31)).normalize()) < 0) palm = palm.negate(); return { up, fore, hinge: square(hinge, up), hand, palm: square(palm, hand), l1: s.distanceTo(e), l2: e.distanceTo(w) }; });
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
    const qn = qc.clone().slerp(qc.dot(qh) < 0 ? new Quaternion(-qh.x, -qh.y, -qh.z, -qh.w) : qh, 0.5); const neck = this.put('neck', qn, v(J.neck), chest.to(v(J.neck))); this.put('head', qh, v(J.head), neck.to(v(J.head)));
    this.leg('L', b.L, pel); this.leg('R', b.R, pel); this.arm('L', b.l, b.chest, chest, hands, props); this.arm('R', b.r, b.chest, chest, hands, props);
  }
  private bend(a: Vector3, target: Vector3, side: Vector3, l1: number, l2: number) {
    const ax = target.clone().sub(a); // Near full reach the joint eases towards straight instead of snapping there.
    const top = l1 + l2, soft = 0.022, far = ax.length(), over = far - (top - soft); const d = Math.max(Math.abs(l1 - l2) + 0.01, over > 0 ? top - soft * Math.exp(-over / soft) * 0.98 - 0.0004 : far); ax.normalize(); const pole = square(new Vector3().crossVectors(side, ax), ax); const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), y = Math.sqrt(Math.max(0, l1 * l1 - x * x));
    const mid = a.clone().addScaledVector(ax, x).addScaledVector(pole, y), end = a.clone().addScaledVector(ax, d); return { mid, end, hinge: new Vector3().crossVectors(ax, pole).normalize() };
  }
  private leg(s: Side, l: Solved, pel: { q: Quaternion; to: (p: Vector3) => Vector3 }) {
    const J = this.j[s], r = this.legs[s]; const hip = pel.to(v(J.hip)); const d = v(l.d), up = new Vector3().crossVectors(v(l.side), d).normalize(); if (up.lengthSq() < 0.5) up.set(0, 1, 0);
    const target = v(l.b).addScaledVector(up, this.ankle - 0.08); const k = this.bend(hip, target, v(l.side), r.l1, r.l2); const thigh = dir(hip, k.mid), shin = dir(k.mid, k.end);
    const full = turn(r.thigh, r.hingeT, thigh, k.hinge); const swing = new Quaternion().setFromUnitVectors(r.thigh.clone().applyQuaternion(pel.q), thigh).multiply(pel.q); if (swing.dot(full) < 0) swing.set(-swing.x, -swing.y, -swing.z, -swing.w);
    const a = this.put('upperleg01.' + s, swing.slerp(full, 0.55), v(J.hip), hip); this.put('upperleg02.' + s, full, v(J.thigh2), a.to(v(J.thigh2)));
    const qs = turn(r.shin, r.hingeS, shin, k.hinge); const c = this.put('lowerleg01.' + s, qs, v(J.knee), k.mid); const qf = turn(new Vector3(1, 0, 0), new Vector3(0, 1, 0), d, up);
    this.put('lowerleg02.' + s, qs, v(J.shin2), c.to(v(J.shin2))); const f = this.put('foot.' + s, qf, v(J.ankle), k.end); const t = v(l.t); const tu = new Vector3().crossVectors(v(l.side), t).normalize(); this.put('toes.' + s, turn(new Vector3(1, 0, 0), new Vector3(0, 1, 0), t, tu.lengthSq() < 0.5 ? up : tu), v(J.toe), f.to(v(J.toe)));
  }
  private arm(s: Side, l: Solved, ch: Frame, chest: { q: Quaternion; to: (p: Vector3) => Vector3 }, hands: Hands, props: Prim[]) {
    const J = this.j[s], r = this.arms[s], sg = s === 'R' ? 1 : -1; const D = dir(v(l.a), v(l.m)), u = v(ch.u), f = v(ch.f); const lift = clamp((Math.acos(clamp(-D.dot(u), -1, 1)) - 0.45) / 2.6) * 0.62, reach = D.dot(f) * 0.2;
    // The shoulder blade follows the arm: up when it rises, forward when it reaches.
    const extra = new Quaternion().setFromAxisAngle(f, -lift * sg).multiply(new Quaternion().setFromAxisAngle(u, reach * sg)); const part = (t: number) => ID.clone().slerp(extra, t).multiply(chest.q);
    const cl = this.put('clav.' + s, part(0.55), v(J.clav), chest.to(v(J.clav))); const de = this.put('delt.' + s, part(1), v(J.delt), cl.to(v(J.delt))); const sh = de.to(v(J.shoulder));
    const k = this.bend(sh, v(l.b), v(l.side), r.l1, r.l2); const up = dir(sh, k.mid), fore = dir(k.mid, k.end);
    const full = turn(r.up, r.hinge, up, k.hinge); const base = part(1); const swing = new Quaternion().setFromUnitVectors(r.up.clone().applyQuaternion(base), up).multiply(base); if (swing.dot(full) < 0) swing.set(-swing.x, -swing.y, -swing.z, -swing.w);
    const a = this.put('upperarm01.' + s, swing.slerp(full, 0.45), v(J.shoulder), sh); this.put('upperarm02.' + s, full, v(J.arm2), a.to(v(J.arm2)));
    const qf = turn(r.fore, square(r.hinge, r.fore), fore, k.hinge); const e = this.put('lowerarm01.' + s, qf, v(J.elbow), k.mid);
    // Palm: presses along the forearm when the wrist is bent back, wraps the handle when holding one, otherwise faces the body.
    const d = v(l.d); const neutral = square(k.hinge.clone().multiplyScalar(sg), d); const push = square(fore, d); const bent = clamp((0.82 - d.dot(fore)) / 0.2); let palm = bent > 0 ? neutral.clone().lerp(push, bent) : neutral; if (palm.lengthSq() < 0.05) palm = push; palm = square(palm, d); let mode = hands; let held = false;
    if (hands === 'grip') { const g = k.end.clone().addScaledVector(d, 0.06); const bar = props.find(p => p.k === 'rod' && p.r < 0.03 && v(p.a).add(v(p.b)).multiplyScalar(0.5).distanceTo(g) < 0.09); if (bar?.k === 'rod') { const n = square(new Vector3().crossVectors(dir(v(bar.a), v(bar.b)), d), d); palm = n.dot(palm) < 0 ? n.negate() : n; held = true; } }
    // A hand resting on the floor or a bench lies palm down.
    if (!held && hands !== 'fist' && Math.abs(d.y) < 0.4 && (fore.y < -0.2 || k.end.y < 0.1)) { palm = square(new Vector3(0, -1, 0), d); mode = 'flat'; } else if (!held && bent > 0.5) mode = 'flat';
    const qh = turn(r.hand, r.palm, d, palm); if (qh.dot(qf) < 0) qh.set(-qh.x, -qh.y, -qh.z, -qh.w); this.put('lowerarm02.' + s, qf.clone().slerp(qh, 0.42), v(J.fore2), e.to(v(J.fore2))); const h = this.put('hand.' + s, qh, v(J.wrist), k.end); this.fingers(s, h, mode, r);
  }
  private fingers(s: Side, h: { q: Quaternion; to: (p: Vector3) => Vector3 }, mode: Hands, r: ArmRest) {
    const J = this.j[s]; const curl = { relaxed: [0.12, 0.2, 0.12], grip: [1.05, 1.3, 0.75], fist: [0.8, 1.1, 0.6], flat: [-0.16, -0.12, -0.06] }[mode]; const ax = new Vector3().crossVectors(r.hand, r.palm).normalize(); const across = dir(v(J.f51), v(J.f21));
    for (let f = 1; f <= 5; f++) {
      let q = h.q.clone(), at = h.to(v(J[`f${f}1`]));
      for (let i = 1; i <= 3; i++) { let turnBy: Quaternion; if (f === 1) { const bend = mode === 'flat' ? -0.12 : mode === 'relaxed' ? 0.1 : [0.35, 0.45, 0.5][i - 1]; turnBy = new Quaternion().setFromAxisAngle(ax, bend); if (mode === 'grip' || mode === 'fist') turnBy.multiply(new Quaternion().setFromAxisAngle(new Vector3().crossVectors(r.hand, across).normalize(), -[0.1, 0.35, 0.3][i - 1])); } else turnBy = new Quaternion().setFromAxisAngle(ax, curl[i - 1] * (1 + (f - 3) * 0.06)); q = q.clone().multiply(turnBy); const n = `finger${f}-${i}.${s}`; const b = this.put(n, q, v(J[`f${f}${i}`]), at); if (i < 3) at = b.to(v(J[`f${f}${i + 1}`])); }
    }
  }
  free() { for (const m of this.skin) { (m.material as MeshPhysicalMaterial).dispose(); } this.skeleton.dispose(); }
}
