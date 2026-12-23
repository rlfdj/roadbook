import { describe, expect, it } from 'vitest';
import { EXERCISES } from '../src/data/exercises';
import { MOTIONS } from '../src/data/motions';
import { GUIDE } from '../src/data/workouts';
import { at, clip } from '../src/figure/play';
import { FORE, len, SHIN, sole, solve, sub, THIGH, UPPER, type Body } from '../src/figure/rig';

const limbs = (b: Body) => ({ L: b.L, R: b.R, l: b.l, r: b.r });
describe('demonstration figure', () => {
  it('has a movement for every exercise and every guide that shows one', () => {
    for (const e of EXERCISES) expect(MOTIONS[e.id], e.id).toBeTruthy(); for (const w of Object.values(GUIDE)) if (w.motion) expect(MOTIONS[w.motion], w.id).toBeTruthy();
  });
  it('reaches every target it is given', () => {
    const far: string[] = []; for (const [id, m] of Object.entries(MOTIONS)) m.keys.forEach((k, i) => { for (const [n, s] of Object.entries(limbs(solve(k)))) if (s.miss > 0.025) far.push(`${id} key ${i} ${n}: ${(s.miss * 100).toFixed(1)} cm`); }); expect(far).toEqual([]);
  });
  it('keeps its proportions, moves smoothly and stays above the floor', () => {
    const bad: string[] = []; for (const [id, m] of Object.entries(MOTIONS)) { const c = clip(m); let last: Body | undefined; const n = Math.ceil(c.total / 0.04); for (let i = 0; i <= n; i++) { const { b } = at(c, (i / n) * c.total * 0.9999); const t = `${id} at ${((i / n) * c.total).toFixed(2)}`;
      for (const [k, s] of Object.entries(limbs(b))) { const leg = k === 'L' || k === 'R'; if (Math.abs(len(sub(s.m, s.a)) - (leg ? THIGH : UPPER)) > 0.005 || Math.abs(len(sub(s.b, s.m)) - (leg ? SHIN : FORE)) > 0.012) bad.push(`${t} ${k} length`); if (![...s.a, ...s.m, ...s.b, ...s.d].every(Number.isFinite)) bad.push(`${t} ${k} not a number`); const y = Math.min(s.m[1], s.b[1]); if (y < 0.005) bad.push(`${t} ${k} joint ${(y * 100).toFixed(0)} cm`); if (leg && sole(s) < -0.03) bad.push(`${t} ${k} foot ${(sole(s) * 100).toFixed(0)} cm`); if (last) { const v = len(sub(s.b, limbs(last)[k as 'L'].b)); if (v > 0.45) bad.push(`${t} ${k} jumps ${v.toFixed(2)}`); } }
      last = b; } } expect([...new Set(bad.map(x => x.replace(/ at [\d.]+/, '')))]).toEqual([]);
  });
});
