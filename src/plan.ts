/** The whole training year: what to do on each day from Monday 28 December 2026 to the race on Saturday 18 December 2027. */
import { holdBeats, restOnly, runWalkBeats, steady, type Beat } from './timer';

export interface Item { name: string; amount: string; /** heading it belongs under */ group?: string; /** countdown for this step, or for the rest after a set */ timer?: Beat[]; /** exercise id, for its animation and written guide */ id?: string; /** animation only */ motion?: string }
export interface Day {
  week: number; easier: boolean; kind: 'run' | 'long' | 'lift' | 'rest' | 'race';
  /** two short lines for the calendar */ short: [string, string]; title: string; intro: string; items: Item[]; note?: string; then?: { title: string; items: Item[] };
}
export const WEEKS = 51, DAYS = WEEKS * 7 - 1; // the last week ends on race day, a Saturday
export const dateOf = (i: number) => new Date(2026, 11, 28 + i);
export const indexOf = (d: Date) => Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() - dateOf(0).getTime()) / 864e5);

/** Weeks 1 to 12, in minutes: run, walk, repeats on Tuesday and Thursday, repeats on Saturday. */
const RUN_WALK = [[1, 2, 8, 10], [2, 2, 6, 8], [2, 1, 8, 10], [2, 2, 6, 6], [3, 2, 5, 6], [3, 1, 6, 7], [5, 2, 4, 5], [3, 1, 5, 6], [8, 2, 3, 4], [12, 2, 2, 3], [15, 1, 2, 2], [10, 1, 2, 0]];
/** Weeks 13 to 32, in km: Tuesday, Thursday, Saturday. */
const THREE_RUNS = [[3, 3, 5], [3, 3, 6], [4, 3, 7], [3, 3, 5], [4, 4, 7], [4, 4, 8], [5, 4, 9], [4, 3, 6], [5, 4, 9], [5, 4, 10], [5, 5, 10], [5, 5, 11], [6, 5, 12], [5, 4, 8], [6, 5, 12], [6, 5, 13], [6, 6, 14], [5, 5, 10], [6, 6, 15], [6, 6, 16]];
/** Weeks 33 to 50, in km: Tuesday, Wednesday, Thursday, Saturday. */
const FOUR_RUNS = [[5, 6, 4, 14], [5, 7, 4, 17], [5, 8, 5, 18], [5, 6, 4, 14], [6, 8, 5, 19], [6, 8, 5, 21], [5, 7, 5, 16], [6, 10, 5, 22], [6, 10, 5, 24], [5, 8, 5, 18], [6, 11, 5, 26], [6, 12, 6, 28], [5, 8, 5, 20], [6, 12, 6, 30], [6, 8, 5, 22], [6, 10, 5, 32], [6, 8, 5, 20], [5, 6, 4, 12]];
const EASIER = new Set([4, 8, 16, 20, 26, 30, 36, 39, 42, 45, 47]);

export const PARTS: { from: number; to: number; name: string; about: string }[] = [
  { from: 1, to: 12, name: 'Learn to run', about: 'Mix running and walking until you can run 30 minutes without stopping.' },
  { from: 13, to: 22, name: 'Reach 10 km', about: 'Three runs a week. The Saturday run grows from 5 km to 10 km.' },
  { from: 23, to: 32, name: 'Reach 16 km', about: 'The same three runs, a little longer. Dumbbells stay twice a week.' },
  { from: 33, to: 48, name: 'Marathon build', about: 'Four runs a week. 21 km in week 38, and the longest run, 32 km, in week 48.' },
  { from: 49, to: 51, name: 'Ease off and race', about: 'Shorter runs, so you reach the start line fresh.' },
];

type Dose = 'main' | 'sec' | number;
const A: [string, string, Dose, side?: boolean][] = [['goblet-squat', 'Goblet squat', 'main'], ['rdl', 'Romanian deadlift', 'main'], ['row', 'Single-arm row', 'main', true], ['push-up', 'Push-up', 'main'], ['calf-raise', 'Calf raise', 15], ['front-plank', 'Forearm plank', 'sec']];
const B: typeof A = [['reverse-lunge', 'Reverse lunge', 'main', true], ['glute-bridge', 'Glute bridge', 12], ['farmers-carry', 'Farmer’s carry', 'sec'], ['dead-bug', 'Dead bug', 8, true], ['tibialis-raise', 'Tibialis raise', 15], ['side-plank', 'Side plank', 'sec', true]];
const light = (w: number) => w < 5 || w > 32 || EASIER.has(w);
const lifts = (w: number, list: typeof A): Item[] => list.map(([id, name, dose, side]) => {
  const sets = light(w) ? 2 : 3; const much = dose === 'main' ? String(w < 13 ? 10 : 8) : dose === 'sec' ? `${w < 5 ? 20 : w < 13 ? 30 : 40} sec` : String(dose);
  const timer = dose === 'sec' ? holdBeats(parseInt(much), sets, side, id === 'farmers-carry' ? 'Walk' : 'Hold') : restOnly();
  return { id, name, timer, amount: `${sets} × ${much}${side ? ' each side' : ''}` };
});
const STRETCH = { title: 'Stretch', items: [['calf-stretch', 'Calf stretch'], ['quad-stretch', 'Quad stretch'], ['hip-flexor-stretch', 'Hip flexor stretch']].map(([id, name]) => ({ id, name, amount: '30 sec each side', timer: holdBeats(30, 1, true) })) };
/** Before every run: get warm first, then loosen the hips and wake up the legs. About 9 minutes. */
const WARM_UP: Item[] = [
  { name: 'Walk briskly', amount: '5 min', motion: 'w-walkrun', timer: steady('Walk', 5, 'easy') },
  { id: 'leg-swing-front', name: 'Leg swings, front to back', amount: '10 each leg' },
  { id: 'leg-swing-side', name: 'Leg swings, side to side', amount: '10 each leg' },
  { id: 'a-march', name: 'March with high knees', amount: '30 sec', timer: holdBeats(30, 1, false, 'March') },
  { id: 'butt-kicks', name: 'Jog with heel flicks', amount: '30 sec', timer: holdBeats(30, 1, false, 'Jog') },
].map(x => ({ ...x, group: 'Warm-up' }));
const around = (run: Item): Item[] => [...WARM_UP, { ...run, group: 'Run' }, { name: 'Walk slowly', amount: '5 min', motion: 'w-walkrun', group: 'Cool-down', timer: steady('Walk', 5, 'easy') }];
const time = (m: number) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`);

type Part = Omit<Day, 'week' | 'easier'>;
const runWalk = (run: number, walk: number, times: number, sat: boolean): Part => ({ kind: sat ? 'long' : 'run', short: ['Run', `${(run + walk) * times} min`], title: `Run ${run} min, walk ${walk} min`, intro: `${times} times, about ${Math.ceil(((run + walk) * times + 14) / 5) * 5} min with warm-up and cool-down`, items: around({ name: `Run ${run} min, then walk ${walk} min`, amount: `× ${times}`, motion: 'w-easy', timer: runWalkBeats(run, walk, times) }), note: 'Run slowly enough to talk. If it feels too fast, it is.', then: STRETCH });
const runKm = (km: number, sat: boolean): Part => ({ kind: sat ? 'long' : 'run', short: [sat ? 'Long' : 'Run', `${km} km`], title: `${sat ? 'Long' : 'Easy'} run, ${km} km`, intro: `About ${time(Math.round((km * 8) / 5) * 5)}, slower is fine`, items: around({ name: 'Run at a pace where you can talk', amount: `${km} km`, motion: sat ? 'w-long' : 'w-easy' }),
  note: 'Walk for a minute whenever you need to.' + (sat && km >= 14 ? ' Carry water, and eat something small every 30 to 40 minutes, such as a gel or dates.' : '') + (sat && km >= 26 ? ' Stop at 3 h 30 min even if you haven’t covered the full distance.' : ''), then: STRETCH });
const lift = (w: number, b: boolean): Part => ({ kind: 'lift', short: [`Lift ${b ? 'B' : 'A'}`, ''], title: `Strength ${b ? 'B' : 'A'}`, intro: `Dumbbells, about ${light(w) ? 25 : 35} minutes`, items: lifts(w, b ? B : A), note: 'Pick a weight that makes the last two repeats hard but still tidy. Rest about a minute between sets.' });
const rest = (intro = 'Nothing to do. A gentle 20 minute walk is fine if you feel like it.'): Part => ({ kind: 'rest', short: ['Rest', ''], title: 'Rest day', intro, items: [] });

function raceWeek(d: number): Part {
  if (d === 0) return rest('Race week. Rest and sleep well.'); if (d === 1) return runKm(4, false); if (d === 2) return rest(); if (d === 3) return runKm(3, false);
  if (d === 4) return rest('The race is tomorrow. Lay out your kit, eat what you normally eat and go to bed early.');
  return { kind: 'race', short: ['Race', '42.2 km'], title: 'Marathon, 42.2 km', intro: 'Start slower than feels right. Walk through the water stations.', items: [...WARM_UP.slice(0, 3), ...[{ name: 'First 10 km', amount: 'Hold back', motion: 'w-long' }, { name: '10 to 30 km', amount: 'Steady, eat and drink', motion: 'w-long' }, { name: '30 km to the finish', amount: 'Run, walk, keep moving', motion: 'w-walkrun' }].map(x => ({ ...x, group: 'Race' }))], note: 'Wear and eat only what you have already used in training.' };
}
function pick(w: number, d: number): Part {
  if (w === WEEKS) return raceWeek(d); if (d === 0) return lift(w, false);
  if (d === 4) return rest(w > 12 ? 'Nothing to do. The long run is tomorrow, so eat well and sleep early.' : undefined);
  if (d === 6) return rest('Yesterday was the longest run of the week. Let your legs recover.');
  if (w < 33 && d === 2) return lift(w, true);
  if (w === 12 && d === 5) return { kind: 'long', short: ['Run', '30 min'], title: 'Run 30 min without stopping', intro: 'The goal of the first 12 weeks', items: around({ name: 'Run slowly, no walking', amount: '30 min', motion: 'w-easy', timer: steady('Run', 30, 'go') }), note: 'If you need to walk, walk. Try again next week.', then: STRETCH };
  if (w < 13) { const [r, k, week, sat] = RUN_WALK[w - 1]; return runWalk(r, k, d === 5 ? sat : week, d === 5); }
  if (w < 33) { const [tue, thu, sat] = THREE_RUNS[w - 13]; return runKm(d === 1 ? tue : d === 3 ? thu : sat, d === 5); }
  const [tue, wed, thu, sat] = FOUR_RUNS[w - 33]; const run = runKm(d === 1 ? tue : d === 2 ? wed : d === 3 ? thu : sat, d === 5);
  if (d === 3 && w < 50) return { ...run, short: ['Run + lift', `${thu} km`], title: `Run ${thu} km, then strength`, then: { title: 'Strength', items: lifts(w, B.filter(x => !['farmers-carry', 'tibialis-raise'].includes(x[0]))) } };
  return run;
}
export function dayPlan(i: number): Day { const week = Math.floor(i / 7) + 1; return { week, easier: EASIER.has(week), ...pick(week, i % 7) }; }
