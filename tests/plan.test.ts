import { describe, expect, it } from 'vitest';
import { MOBILITY } from '../src/data/mobility';
import { MOTIONS } from '../src/data/motions';
import { STRENGTH } from '../src/data/strength';
import { dateOf, dayPlan, DAYS, indexOf, PARTS, WEEKS } from '../src/plan';

const all = Array.from({ length: DAYS }, (_, i) => dayPlan(i));
const km = (i: number) => (all[i].short[1].endsWith('km') ? parseFloat(all[i].short[1]) : 0);
const weekKm = (w: number) => Array.from({ length: 7 }, (_, d) => km((w - 1) * 7 + d)).reduce((a, b) => a + b, 0);
describe('training plan', () => {
  it('starts on a Monday and ends with the race on Saturday 18 December 2027', () => {
    expect(dateOf(0).getDay()).toBe(1); expect(dateOf(DAYS - 1).toDateString()).toBe('Sat Dec 18 2027'); expect(all[DAYS - 1].kind).toBe('race');
    for (let i = 0; i < DAYS; i++) expect(indexOf(dateOf(i))).toBe(i);
  });
  it('has an animation and a written guide for every exercise it uses', () => {
    const known = new Set([...STRENGTH, ...MOBILITY].map(e => e.id));
    for (const d of all) for (const x of [...d.items, ...(d.then?.items ?? [])]) { if (x.id) { expect(known.has(x.id), x.id).toBe(true); expect(MOTIONS[x.id], x.id).toBeTruthy(); } if (x.motion) expect(MOTIONS[x.motion], x.motion).toBeTruthy(); }
  });
  it('needs only dumbbells', () => {
    for (const d of all) for (const x of [...d.items, ...(d.then?.items ?? [])]) { const e = STRENGTH.find(s => s.id === x.id); if (e) expect(e.equip.every(q => q === 'dumbbell'), e.id).toBe(true); }
  });
  it('rests before and after every long run', () => { for (let i = 5; i < DAYS - 1; i += 7) { expect(all[i - 1].kind).toBe('rest'); expect(all[i].kind).toBe('long'); expect(all[i + 1].kind).toBe('rest'); } });
  it('builds gradually, to 32 km three weeks before the race', () => {
    let far = 5, most = weekKm(13); for (let w = 14; w <= 50; w++) { const long = km((w - 1) * 7 + 5); expect(long - far, `week ${w} long run`).toBeLessThanOrEqual(3); expect(weekKm(w), `week ${w}`).toBeLessThanOrEqual(most * 1.18); far = Math.max(far, long); most = Math.max(most, weekKm(w)); }
    expect(far).toBe(32); expect(km(47 * 7 + 5)).toBe(32); expect(weekKm(49)).toBeLessThan(most * 0.8); expect(weekKm(50)).toBeLessThan(weekKm(49));
  });
  it('covers every week in the five parts', () => { expect(PARTS[0].from).toBe(1); expect(PARTS.at(-1)!.to).toBe(WEEKS); PARTS.slice(1).forEach((p, i) => expect(p.from).toBe(PARTS[i].to + 1)); });
});
