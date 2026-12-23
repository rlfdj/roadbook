/** Race pacing, fuelling and timeline. */
import { RACE_KM, type RaceDist } from './types';
export type Strategy = 'even' | 'negative' | 'cautious';
export interface KmSplit { km: number; dist: number; sec: number; total: number }
/** Splits always add up to the target. "Negative" runs the second half about 1.5% faster than the first; "cautious" also holds back for the first 5 km. */
export function raceSplits(distKm: number, target: number, strategy: Strategy, unitKm = 1): KmSplit[] {
  const n = Math.ceil(distKm / unitKm - 1e-9); const w: number[] = [], d: number[] = [];
  for (let i = 0; i < n; i++) { const dist = Math.min(unitKm, distKm - i * unitKm); const midKm = i * unitKm + dist / 2; const firstHalf = midKm < distKm / 2; let f = 1; if (strategy !== 'even') f = firstHalf ? 1.0075 : 0.9925; if (strategy === 'cautious' && midKm < Math.min(5, distKm * 0.2)) f += 0.015; w.push(f * dist); d.push(dist); }
  const k = target / w.reduce((a, b) => a + b, 0); let total = 0; return w.map((x, i) => { const sec = x * k; total += sec; return { km: Math.min(distKm, (i + 1) * unitKm), dist: d[i], sec, total }; });
}
export interface FuelStop { atMin: number; km: number; text: string }
export function fuelPlan(dist: RaceDist, targetSec: number, carbsPerHour: number, gelG = 25): { stops: FuelStop[]; total: number; note: string } {
  const min = targetSec / 60; if (min < 75) return { stops: [], total: 0, note: 'Under about 75 minutes, a normal meal beforehand is enough. Drink if you are thirsty.' };
  const every = Math.max(15, Math.round((gelG / carbsPerHour) * 60 / 5) * 5); const stops: FuelStop[] = []; for (let t = Math.min(30, every); t <= min - 20; t += every) stops.push({ atMin: t, km: Math.round((t / min) * RACE_KM[dist] * 2) / 2, text: `${gelG} g carbohydrate with a few sips of water` });
  return { stops, total: stops.length * gelG, note: 'Use only products and amounts you have practised on long runs. Drink to thirst; do not try to replace every drop you sweat.' };
}
export function timeline(start: string, dist: RaceDist): { at: string; text: string }[] {
  const [h, m] = start.split(':').map(Number); const at = (off: number) => { const t = ((h * 60 + m - off) % 1440 + 1440) % 1440; return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; }; const long = dist === 'marathon' || dist === 'half';
  return [{ at: at(long ? 180 : 150), text: 'Wake up. Eat the breakfast you have practised, mostly carbohydrate, and drink a glass of water.' }, { at: at(long ? 120 : 100), text: 'Dress, sunscreen, anti-chafe. Pin your bib and fix the timing chip.' }, { at: at(90), text: 'Leave, with time for road closures and parking.' }, { at: at(60), text: 'Arrive. Bag drop, then the toilet queue.' }, { at: at(25), text: dist === 'marathon' ? 'Easy walk and the race warm-up. No running needed.' : 'Race warm-up, with five minutes of easy jogging.' }, { at: at(15), text: long ? 'Last sips of water. Gel now if you have practised it.' : 'Two or three short strides.' }, { at: at(10), text: 'Go to your start area. Stand further back than you think.' }, { at: start, text: 'Start. The first kilometre should feel too easy.' }];
}
export const CHECKLISTS: { title: string; items: [string, string][] }[] = [
  { title: 'Kit', items: [['bib', 'Race bib, pins and timing chip'], ['shoes', 'Shoes with at least 50 km on them, and none new'], ['socks', 'Socks you have used on long runs'], ['top', 'Top and shorts tested over distance'], ['cap', 'Cap and sunglasses'], ['chafe', 'Anti-chafe balm and plasters'], ['watch', 'Watch charged'], ['gels', 'Gels or chews, plus one spare']] },
  { title: 'Getting there', items: [['route', 'Route, road closures and parking checked'], ['transport', 'Transport booked, or driver agreed'], ['id', 'Emirates ID or other ID, phone and some cash'], ['meet', 'Meeting point agreed for afterwards'], ['alarm', 'Two alarms set'], ['bag', 'Bag drop: dry clothes, sandals, snack']] },
  { title: 'The week before', items: [['sleep', 'Two early nights before the last one'], ['food', 'Carbohydrate at every meal in the last two days'], ['weather', 'Forecast checked, goal adjusted for heat'], ['plan', 'Pacing plan written down or memorised'], ['nails', 'Toenails trimmed several days ahead'], ['contact', 'Emergency contact written on the back of the bib']] },
];
