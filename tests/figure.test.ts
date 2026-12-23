import { describe, expect, it } from 'vitest';
import { MOBILITY } from '../src/data/mobility';
import { STRENGTH } from '../src/data/strength';
import { MOTIONS } from '../src/data/motions';
import { readFileSync } from 'node:fs';
import { Vector3 } from 'three';
import { Hand } from '../src/figure/hands';
import { at, clip } from '../src/figure/play';
import { add, FORE, len, mix, SHIN, sole, solve, sub, THIGH, UPPER, type Body, type V } from '../src/figure/rig';

const limbs = (b: Body) => ({ L: b.L, R: b.R, l: b.l, r: b.r });
describe('demonstration figure', () => {
  it('has a movement for every exercise', () => {
    for (const e of [...STRENGTH, ...MOBILITY]) expect(MOTIONS[e.id], e.id).toBeTruthy();
  });
  it('reaches every target it is given', () => {
    const far: string[] = []; for (const [id, m] of Object.entries(MOTIONS)) m.keys.forEach((k, i) => { for (const [n, s] of Object.entries(limbs(solve(k)))) if (s.miss > 0.025) far.push(`${id} key ${i} ${n}: ${(s.miss * 100).toFixed(1)} cm`); }); expect(far).toEqual([]);
  });
  it('keeps its proportions, moves smoothly and stays above the floor', () => {
    const bad: string[] = []; for (const [id, m] of Object.entries(MOTIONS)) { const c = clip(m); let last: Body | undefined; const n = Math.ceil(c.total / 0.04); for (let i = 0; i <= n; i++) { const { b } = at(c, (i / n) * c.total * 0.9999); const t = `${id} at ${((i / n) * c.total).toFixed(2)}`;
      for (const [k, s] of Object.entries(limbs(b))) { const leg = k === 'L' || k === 'R'; if (Math.abs(len(sub(s.m, s.a)) - (leg ? THIGH : UPPER)) > 0.005 || Math.abs(len(sub(s.b, s.m)) - (leg ? SHIN : FORE)) > 0.012) bad.push(`${t} ${k} length`); if (![...s.a, ...s.m, ...s.b, ...s.d].every(Number.isFinite)) bad.push(`${t} ${k} not a number`); const y = Math.min(s.m[1], s.b[1]); if (y < 0.005) bad.push(`${t} ${k} joint ${(y * 100).toFixed(0)} cm`); if (leg && sole(s) < -0.03) bad.push(`${t} ${k} foot ${(sole(s) * 100).toFixed(0)} cm`); if (last) { const v = len(sub(s.b, limbs(last)[k as 'L'].b)); if (v > 0.45) bad.push(`${t} ${k} jumps ${v.toFixed(2)}`); } }
      last = b; } } expect([...new Set(bad.map(x => x.replace(/ at [\d.]+/, '')))]).toEqual([]);
  });
  it('keeps the foot still on the ground while running and walking, and loops without a seam', () => {
    for (const id of ['w-easy', 'w-walkrun']) {
      const c = clip(MOTIONS[id]), go = c.m.go![0], pose = (f: number) => at(c, f * c.total); let still = 0; const n = 80;
      for (let i = 0; i < n; i++) { const a = pose(i / n), b = pose((i + 0.999) / n); if (Math.abs(b.b.R.b[0] + b.went[0] - a.b.R.b[0] - a.went[0]) < 0.012 && sole(a.b.R) < 0.06) still++; }
      expect(still / n, id).toBeGreaterThan(id === 'w-easy' ? 0.15 : 0.4); expect(go).toBeGreaterThan(1);
      expect(len(sub(pose(0).b.R.b, pose(0.99999).b.R.b)), id).toBeLessThan(0.005);
    }
  });
  it('closes every finger round a handle without going through it', () => {
    const b = readFileSync('src/assets/runner.glb'), j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()).extras.joints; const v = (a: number[]) => new Vector3(...(a as [number, number, number]));
    for (const s of ['L', 'R']) for (const [shape, r] of [['grip', 0.014], ['fist', 0.014], ['cup', 0.052]] as const) {
      const g = new Hand(j[s]).shape(shape, r);
      for (let f = 1; f <= 5; f++) { let p = v(j[s][`f${f}1`]), near = Infinity; for (let i = 0; i < 3; i++) { const a = v(j[s][`f${f}${i + 1}`]), e = v(j[s][`f${f}${i < 2 ? i + 2 : 'e'}`]); const q = p.clone().add(e.sub(a).applyQuaternion(g.turns[(f - 1) * 3 + i])); for (let k = 1; k <= 6; k++) { const d = p.clone().lerp(q, k / 6).sub(g.at); near = Math.min(near, d.addScaledVector(g.axis, -d.dot(g.axis)).length()); } p = q; }
        expect(near - r, `${s} ${shape} finger ${f}`).toBeGreaterThan(0.002); expect(near - r, `${s} ${shape} finger ${f}`).toBeLessThan(f === 1 ? 0.035 : 0.016); }
    }
  });
  it('never turns a foot the wrong way round on its leg', () => {
    const bad = new Set<string>(); for (const [id, m] of Object.entries(MOTIONS)) { const c = clip(m); for (let i = 0; i < 12; i++) { const { b } = at(c, (i / 12) * c.total); for (const l of [b.L, b.R]) { const s = sub(l.b, l.m), n = [l.side[1] * l.d[2] - l.side[2] * l.d[1], l.side[2] * l.d[0] - l.side[0] * l.d[2], l.side[0] * l.d[1] - l.side[1] * l.d[0]]; if ((s[0] * n[0] + s[1] * n[1] + s[2] * n[2]) / len(s) > 0.35) bad.add(id); } } } expect([...bad]).toEqual([]);
  });
});

/** Where the body's weight is, from the usual share of each part, with whatever is held in the hands. */
function weight(b: Body, held = 0): V {
  const parts: [V, number][] = [[add(b.neck, b.head.u, 0.12), 0.081], [mix(b.hip, b.neck, 0.52), 0.43]]; for (const s of [b.L, b.R]) parts.push([mix(s.a, s.m, 0.42), 0.142], [mix(s.m, s.b, 0.44), 0.043], [add(s.b, s.d, 0.05), 0.014]); for (const s of [b.l, b.r]) parts.push([mix(s.a, s.m, 0.5), 0.027], [mix(s.m, s.b, 0.45), 0.016], [add(s.b, s.d, 0.06), 0.006 + held / 2]);
  const all = parts.reduce((n, p) => n + p[1], 0); return [0, 1, 2].map(k => parts.reduce((n, p) => n + p[0][k] * p[1], 0) / all) as V;
}
describe('balance', () => {
  it('keeps the weight over the feet that are on the floor', () => {
    const bad: string[] = [];
    for (const [id, held] of Object.entries({ 'goblet-squat': 0.14, rdl: 0.2, 'calf-raise': 0, 'quad-stretch': 0, 'leg-swing-front': 0, 'leg-swing-side': 0, 'a-march': 0, 'knee-hug': 0, 'open-gate': 0, 'ankle-circles': 0, 'hamstring-standing': 0 })) {
      const c = clip(MOTIONS[id]); for (let i = 0; i < 20; i++) { const { b } = at(c, (i / 20) * c.total), w = weight(b, held), down = [b.L, b.R].filter(s => sole(s) < 0.03); const x = down.map(s => s.b[0]), z = down.map(s => s.b[2]); const room = id === 'leg-swing-side' ? 0.13 : id === 'a-march' ? 0.09 : 0.06; // both hands on the wall; stepping from foot to foot
        if (w[0] < Math.min(...x) - 0.05 || w[0] > Math.max(...x) + 0.13 || w[2] < Math.min(...z) - room || w[2] > Math.max(...z) + room) bad.push(`${id} at ${i * 5}%: ${w.map(v => v.toFixed(2))}`); }
    }
    expect(bad).toEqual([]);
  });
  it('never slides a standing foot', () => {
    const bad: string[] = []; for (const id of ['goblet-squat', 'rdl', 'leg-swing-front', 'leg-swing-side', 'calf-stretch', 'quad-stretch', 'knee-hug', 'open-gate', 'ankle-circles', 'soleus-stretch', 'hamstring-standing', 'figure-4-chair']) { const c = clip(MOTIONS[id]), a = at(c, 0).b.L.b; for (let i = 1; i < 20; i++) if (len(sub(at(c, (i / 20) * c.total).b.L.b, a)) > 0.004) bad.push(id); } expect(bad).toEqual([]);
  });
});
