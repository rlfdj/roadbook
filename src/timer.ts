/** The countdowns: what each timed step is made of, and where you are after a number of seconds. */
export interface Beat { name: string; note?: string; sec: number; /** go: work, easy: recover, ready: get into place */ kind: 'go' | 'easy' | 'ready' }
export const REST = 60, READY = 5;

const ready = (name = 'Get ready'): Beat => ({ name, sec: READY, kind: 'ready' });
export const steady = (name: string, min: number, kind: Beat['kind']): Beat[] => [{ name, sec: min * 60, kind }];
export const restOnly = (): Beat[] => [{ name: 'Rest', sec: REST, kind: 'easy' }];
export const runWalkBeats = (run: number, walk: number, times: number): Beat[] => [ready(), ...Array.from({ length: times }, (_, i): Beat[] => [
  { name: 'Run', note: `${i + 1} of ${times}`, sec: run * 60, kind: 'go' }, { name: 'Walk', note: `${i + 1} of ${times}`, sec: walk * 60, kind: 'easy' }]).flat()];
/** Holds: a few seconds to get into place, each side if there are two, and a rest between sets. */
export const holdBeats = (sec: number, sets = 1, sides = false, name = 'Hold'): Beat[] => Array.from({ length: sets }, (_, i): Beat[] => {
  const set = sets > 1 ? `set ${i + 1} of ${sets}` : ''; const go = (side: string): Beat => ({ name, note: [side, set].filter(Boolean).join(', '), sec, kind: 'go' });
  return [...(i ? [{ name: 'Rest', sec: REST - READY, kind: 'easy' } as Beat] : []), ready(), ...(sides ? [go('first side'), ready('Switch sides'), go('second side')] : [go('')])];
}).flat();

export const total = (beats: Beat[]) => beats.reduce((n, b) => n + b.sec, 0);
/** The part you are in after `sec` seconds, with the seconds left in it and in the whole timer. Undefined once it is over. */
export function place(beats: Beat[], sec: number): { i: number; from: number; left: number; togo: number } | undefined {
  let from = 0; for (let i = 0; i < beats.length; i++) { const end = from + beats[i].sec; if (sec < end) return { i, from, left: end - sec, togo: total(beats) - sec }; from = end; }
  return undefined;
}
export const clockText = (sec: number) => { const s = Math.ceil(sec - 1e-6); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
export const lengthText = (sec: number) => (sec % 60 ? `${sec} sec` : `${sec / 60} min`);
