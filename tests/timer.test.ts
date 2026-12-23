import { describe, expect, it } from 'vitest';
import { dayPlan, DAYS } from '../src/plan';
import { clockText, holdBeats, place, REST, runWalkBeats, total } from '../src/timer';

const all = Array.from({ length: DAYS }, (_, i) => dayPlan(i));
describe('countdowns', () => {
  it('alternates running and walking as the day says', () => {
    const b = runWalkBeats(1, 2, 8); expect(total(b)).toBe(5 + 24 * 60); expect(b.filter(x => x.name === 'Run')).toHaveLength(8);
    expect(b[place(b, 0)!.i].kind).toBe('ready'); expect(place(b, 5)).toMatchObject({ i: 1, left: 60 }); expect(b[place(b, 64.9)!.i].name).toBe('Run'); expect(b[place(b, 65)!.i].name).toBe('Walk'); expect(b[place(b, 185)!.i].note).toBe('2 of 8');
    expect(place(b, total(b) - 0.1)!.i).toBe(16); expect(place(b, total(b))).toBeUndefined();
  });
  it('holds each side and rests one minute between sets, not after the last', () => {
    const b = holdBeats(20, 2, true); expect(b.filter(x => x.kind === 'go')).toHaveLength(4); expect(b.at(-1)!.kind).toBe('go'); const i = b.findIndex(x => x.name === 'Rest'); expect(b[i].sec + b[i + 1].sec).toBe(REST);
  });
  it('shows time the way a clock does', () => { expect(clockText(60)).toBe('1:00'); expect(clockText(59.2)).toBe('1:00'); expect(clockText(9)).toBe('0:09'); expect(clockText(0.4)).toBe('0:01'); });
  it('has a countdown for every step given in minutes or seconds, and matches it', () => {
    for (const d of all) for (const x of [...d.items, ...(d.then?.items ?? [])]) {
      const m = /(\d+) (min|sec)/.exec(x.amount); if (!m) continue; expect(x.timer, x.name).toBeTruthy(); expect(x.timer!.find(b => b.kind !== 'ready')!.sec, x.name).toBe(+m[1] * (m[2] === 'min' ? 60 : 1));
    }
  });
  it('warms up before every run and the race, and cools down after every run', () => {
    for (const d of all.filter(x => ['run', 'long', 'race'].includes(x.kind))) { const g = d.items.map(x => x.group); expect(d.items[0].name).toBe('Walk briskly'); expect(g.indexOf('Warm-up')).toBeLessThan(g.findIndex(x => x === 'Run' || x === 'Race')); if (d.kind !== 'race') expect(g.at(-1)).toBe('Cool-down'); }
  });  it('changes the routine from one running day to the next, and stretches the whole leg every week', () => {
    const names = (d: (typeof all)[number], g: string) => d.items.filter(x => x.group === g).map(x => x.name).join();
    for (let w = 0; w < 50; w++) { const [tue, thu, sat] = [1, 3, 5].map(d => all[w * 7 + d]); expect(new Set([tue, thu, sat].map(d => names(d, 'Warm-up'))).size, `week ${w + 1}`).toBe(3);
      const ids = new Set(all.slice(w * 7, w * 7 + 7).flatMap(d => (d.then?.items ?? []).map(x => x.id))); for (const id of ['calf-stretch', 'quad-stretch', 'hip-flexor-stretch', 'hamstring-standing', 'figure-4-chair']) expect(ids.has(id), `week ${w + 1} ${id}`).toBe(true); }
  });
  it('warms up before every strength day', () => { for (const d of all.filter(x => x.kind === 'lift')) { expect(d.items.slice(0, 3).every(x => x.group === 'Warm-up')).toBe(true); expect(d.items[3].group).toBe('Strength'); } });
});
