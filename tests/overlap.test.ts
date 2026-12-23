/** Poses the real figure through every exercise in the plan and looks for body parts inside each other, the floor or the equipment. */
import { readFileSync } from 'node:fs';
import type { BufferAttribute, Object3D } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { expect, it } from 'vitest';
import { MOTIONS } from '../src/data/motions';
import { Human, type Rest } from '../src/figure/human';
import { at, clip } from '../src/figure/play';
import { DAYS, dayPlan } from '../src/plan';

const FRAMES = 8, SKIP = 6;
/** How thick each part is (deeper hits are measuring errors) and which joint two neighbours share, with the reach of its skin folds. */
const THICK: Record<string, number> = { finger: 0.014, hand: 0.022, forearm: 0.045, upperarm: 0.055, shin: 0.06, thigh: 0.09, torso: 0.13, foot: 0.04, head: 0.09 };
const JOINT: Record<string, [string, string, number]> = { 'head,torso': ['neck', 'neck', 0.12], 'torso,upperarm': ['shoulder', 'upperarm01', 0.17], 'thigh,torso': ['hip', 'upperleg01', 0.21], 'forearm,upperarm': ['elbow', 'lowerarm01', 0.13], 'forearm,hand': ['wrist', 'hand', 0.07], 'shin,thigh': ['knee', 'lowerleg01', 0.16], 'foot,shin': ['ankle', 'foot', 0.1] };
function part(bone: string): string {
  const s = /\.[LR]$/.test(bone) ? bone.slice(-1) : '', n = s ? bone.slice(0, -2) : bone; const kind = /^(finger|knuckle)/.test(n) ? 'finger' : /^(neck|head)/.test(n) ? 'head' : /^(upperarm|shoulder)/.test(n) ? 'upperarm' : /^(lowerarm|elbow)/.test(n) ? 'forearm' : /^(hand|wrist)/.test(n) ? 'hand' : /^(upperleg|hipmid)/.test(n) ? 'thigh' : /^(lowerleg|knee)/.test(n) ? 'shin' : /^(foot|toes|ankle)/.test(n) ? 'foot' : 'torso'; return kind === 'torso' || kind === 'head' ? kind : `${kind} ${s}`;
}
const buf = readFileSync('src/assets/runner.glb'); const gltf = await new GLTFLoader().parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length) as ArrayBuffer, ''); const rest = (gltf.parser as unknown as { json: { extras: Rest } }).json.extras; const human = new Human(gltf.scene as Object3D, rest); const world = (human as unknown as { bones: { matrixWorld: { elements: number[] } }[] }).bones;
const P: number[] = [], N: number[] = [], J: number[] = [], W: number[] = [], who: string[] = [];
for (const mesh of human.group.children.slice(0, 2) as unknown as { geometry: { getAttribute(n: string): BufferAttribute } }[]) { const g = mesh.geometry, [p, n, j, w] = ['position', 'normal', 'skinIndex', 'skinWeight'].map(k => g.getAttribute(k)); for (let i = 0; i < p.count; i += SKIP) { let b = 0; for (let k = 0; k < 4; k++) { if (w.getComponent(i, k) > w.getComponent(i, b)) b = k; J.push(j.getComponent(i, k)); W.push(w.getComponent(i, k)); } for (let k = 0; k < 3; k++) { P.push(p.getComponent(i, k)); N.push(n.getComponent(i, k)); } who.push(part(rest.bones[j.getComponent(i, b)])); } }
const groups = [...new Set(who)].map(name => ({ name, kind: name.split(' ')[0], side: name.split(' ')[1] ?? '', ids: who.flatMap((x, i) => (x === name ? [i] : [])) }));

const ids = new Set<string>(['breathing']); for (let i = 0; i < DAYS; i++) { const d = dayPlan(i); for (const x of [...d.items, ...(d.then?.items ?? [])]) ids.add(x.id ?? x.motion!); }
it.concurrent.each([...ids])('%s: no body part passes through another, the floor or the equipment', id => {
  const m = MOTIONS[id], c = clip(m), X = new Float32Array(P.length), Y = new Float32Array(P.length); const bad = new Map<string, { n: number; deep: number }>(); let hits = new Map<string, { n: number; deep: number }>(); const hit = (k: string, d: number) => { const o = hits.get(k) ?? { n: 0, deep: 0 }; o.n++; o.deep = Math.max(o.deep, d); hits.set(k, o); };
  for (let f = 0; f < FRAMES; f++) {
    const t = (f / FRAMES) * c.total, { b } = at(c, t), props = m.props?.(b, t) ?? []; hits = new Map(); human.set(b, m.hands ?? (m.grip ? (m.go && !m.props ? 'fist' : 'grip') : 'relaxed'), props); const E = world.map(x => x.matrixWorld.elements);
    for (let i = 0; i < who.length; i++) for (let r = 0; r < 3; r++) { let x = 0, y = 0; for (let k = 0; k < 4; k++) { const w = W[i * 4 + k], e = E[J[i * 4 + k]]; if (w) { x += w * (e[r] * P[i * 3] + e[4 + r] * P[i * 3 + 1] + e[8 + r] * P[i * 3 + 2] + e[12 + r]); y += w * (e[r] * N[i * 3] + e[4 + r] * N[i * 3 + 1] + e[8 + r] * N[i * 3 + 2]); } } X[i * 3 + r] = x; Y[i * 3 + r] = y; }
    for (const A of groups) for (const B of groups) {
      if (A === B) continue; const pair = [A.kind, B.kind].sort().join(); const same = !A.side || !B.side || A.side === B.side; if (pair === 'finger,hand' && same) continue; const j = same ? JOINT[pair] : undefined; let o: number[] | undefined;
      if (j) { const s = A.side || B.side; const q = s ? rest.joints[s as 'L'][j[0]] : rest.joints[j[0]]; const e = E[rest.bones.indexOf(s && j[1] !== 'neck' ? `${j[1]}.${s}` : j[1])]; o = [0, 1, 2].map(r => e[r] * q[0] + e[4 + r] * q[1] + e[8 + r] * q[2] + e[12 + r]); }
      const lo = [9, 9, 9], hi = [-9, -9, -9]; for (const i of B.ids) for (let r = 0; r < 3; r++) { lo[r] = Math.min(lo[r], X[i * 3 + r]); hi[r] = Math.max(hi[r], X[i * 3 + r]); }
      for (const i of A.ids) { const [x, y, z] = [X[i * 3], X[i * 3 + 1], X[i * 3 + 2]]; if (x < lo[0] || y < lo[1] || z < lo[2] || x > hi[0] || y > hi[1] || z > hi[2] || (o && Math.hypot(x - o[0], y - o[1], z - o[2]) < j![2])) continue; let near = 1e9, k = 0; for (const q of B.ids) { const d = (X[q * 3] - x) ** 2 + (X[q * 3 + 1] - y) ** 2 + (X[q * 3 + 2] - z) ** 2; if (d < near) { near = d; k = q; } } const d = Math.sqrt(near), s = (x - X[k * 3]) * Y[k * 3] + (y - X[k * 3 + 1]) * Y[k * 3 + 1] + (z - X[k * 3 + 2]) * Y[k * 3 + 2]; if (-s > d * 0.6 && d < THICK[B.kind]) hit([A.name, B.name].sort().join(' in '), -s); }
    }
    for (let i = 0; i < who.length; i++) { const p = [X[i * 3], X[i * 3 + 1], X[i * 3 + 2]]; if (p[1] < 0) hit(`${who[i]} in floor`, -p[1]); for (const q of props) { if (q.k === 'rod') { const a = q.b.map((v, k) => v - q.a[k]), L = Math.hypot(...a), v = p.map((x, k) => x - q.a[k]), s = v.reduce((n, x, k) => n + x * a[k], 0) / L; if (s > 0 && s < L) hit(`${who[i]} in rod`, Math.min(s, L - s, q.r - Math.sqrt(Math.max(0, v.reduce((n, x) => n + x * x, 0) - s * s)))); } else if (q.k === 'box' && !q.n && q.col !== 'line') hit(`${who[i]} in box`, Math.min(...q.s.map((w, k) => w / 2 - Math.abs(p[k] - q.c[k])))); } }
    // Skin gives a little where parts press together. A point or two is noise from the coarse sampling.
    for (const [k, v] of hits) if (v.n > 2 && v.deep > 0.012) bad.set(k, v);
  }
  expect([...bad].map(([k, v]) => `${k}: ${Math.round(v.deep * 1000)} mm`)).toEqual([]);
}, 60_000);
