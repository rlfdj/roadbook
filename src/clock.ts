/** Runs a countdown on the page: big numbers, sounds at every change, and the screen kept on. It goes by the time of day, so it is still right after the phone has been locked. */
import { clockText, lengthText, place, type Beat } from './timer';

const $ = (id: string) => document.getElementById(id) as HTMLElement;
interface Run { beats: Beat[]; big: boolean; /** when it started, moved along by pauses and skips */ from: number; heldAt?: number; save: { day: string; step: number }; done: (finished: boolean) => void }
export interface Saved { day: string; step: number; from: number; heldAt?: number }
const KEY = 'marathon-timer'; let run: Run | undefined, every = 0, lastBeat = -1, lastTick = -1;
export const timing = () => !!run;
const store = () => { try { if (run) localStorage.setItem(KEY, JSON.stringify({ ...run.save, from: run.from, heldAt: run.heldAt })); else localStorage.removeItem(KEY); } catch { /* works without it */ } };
export function saved(): Saved | undefined { try { const s = JSON.parse(localStorage.getItem(KEY) ?? 'null'); return s && typeof s.from === 'number' ? s : undefined; } catch { return undefined; } }
export const forget = () => { try { localStorage.removeItem(KEY); } catch { /* nothing kept */ } };

// ---- Sound. Phones allow it only after a tap, and mixed in, so that music keeps playing.
let audio: AudioContext | undefined;
function unlock() { try { const session = (navigator as { audioSession?: { type: string } }).audioSession; if (session) session.type = 'transient'; audio ??= new AudioContext(); if (audio.state !== 'running') void audio.resume().catch(() => {}); } catch { /* silent */ } }
function beep(notes: number[], each: number, loud = 0.5) {
  if (!audio || audio.state !== 'running') return; let t = audio.currentTime + 0.02;
  for (const hz of notes) { const o = audio.createOscillator(), g = audio.createGain(); o.type = 'triangle'; o.frequency.value = hz; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(loud, t + 0.01); g.gain.setValueAtTime(loud, t + each - 0.04); g.gain.linearRampToValueAtTime(0, t + each); o.connect(g).connect(audio.destination); o.start(t); o.stop(t + each); t += each + 0.05; }
}
const CUE = { go: () => { beep([880, 1320], 0.22); buzz([180, 90, 180]); }, easy: () => { beep([660, 440], 0.34); buzz([500]); }, ready: () => beep([660], 0.12, 0.3), end: () => { beep([880, 1100, 1320], 0.2); buzz([150, 80, 150, 80, 400]); }, tick: () => beep([990], 0.07, 0.3) };
const buzz = (p: number[]) => { try { navigator.vibrate?.(p); } catch { /* no motor */ } };

// ---- Keeping the screen on
let lock: WakeLockSentinel | undefined;
async function awake() {
  if (!run || lock || document.visibilityState !== 'visible') return; let on = false;
  try { lock = await navigator.wakeLock.request('screen'); on = true; lock.addEventListener('release', () => { lock = undefined; }); if (!run) void lock?.release(); } catch { /* old phone or low battery */ }
  if (run?.big) $('awake').textContent = on ? 'The screen stays on. Turn silent mode off to hear the beeps.' : 'Set your phone’s Auto-Lock to Never while you use this, and turn silent mode off to hear the beeps.';
}

const elapsed = () => ((run!.heldAt ?? Date.now()) - run!.from) / 1000;
function draw(force = false) {
  if (!run) return; const p = place(run.beats, elapsed()); if (!p) return end(true);
  const b = run.beats[p.i], next = run.beats[p.i + 1], s = Math.ceil(p.left - 1e-6), held = run.heldAt !== undefined, quick = run.beats.length === 1 && b.name === 'Rest';
  if (p.i !== lastBeat) { if (!held) CUE[b.kind](); lastBeat = p.i; force = true; } else if (s !== lastTick && s <= 3 && !held && b.sec > 5) CUE.tick();
  if (s === lastTick && !force) return; lastTick = s;
  $('clock').dataset.kind = b.kind; $('tick').textContent = clockText(p.left); $('fill').style.transform = `scaleX(${1 - p.left / b.sec})`;
  $('togo').textContent = run.beats.length > 1 && run.big ? `${clockText(p.togo)} left in total` : '';
  if (!force) return;
  $('word').textContent = held ? 'Paused' : b.name; const note = held ? [b.name, b.note].filter(Boolean).join(', ') : b.note ?? ''; $('part').textContent = note && note[0].toUpperCase() + note.slice(1); $('after').textContent = next ? `Next: ${next.name.toLowerCase()}, ${lengthText(next.sec)}` : '';
  $('hold').hidden = quick; $('hold').textContent = held ? 'Carry on' : 'Pause'; $('skip').hidden = !quick && (!held || !next); $('skip').textContent = quick ? 'Skip rest' : 'Skip'; $('stop').hidden = !held;
}
function end(finished: boolean) {
  const r = run; if (!r) return; if (finished) CUE.end(); run = undefined; clearInterval(every); void lock?.release().catch(() => {}); lock = undefined; store();
  $('clock').hidden = true; document.body.classList.remove('timing', 'big'); r.done(finished);
}
export function begin(beats: Beat[], big: boolean, save: Run['save'], done: Run['done'], from = Date.now(), heldAt?: number) {
  run = { beats, big, save, done, from, heldAt }; lastBeat = lastTick = -1; $('awake').textContent = ''; $('clock').hidden = false; document.body.classList.add('timing'); document.body.classList.toggle('big', big);
  store(); clearInterval(every); every = window.setInterval(draw, 100); draw(true); void awake(); (heldAt === undefined && $('hold').hidden ? $('skip') : $('hold')).focus();
}
/** Called straight from the tap that starts a timer, or sound stays off. */
export const prepare = unlock;
$('hold').addEventListener('click', () => { if (!run) return; if (run.heldAt === undefined) run.heldAt = Date.now(); else { run.from += Date.now() - run.heldAt; run.heldAt = undefined; } store(); draw(true); });
$('skip').addEventListener('click', () => { if (!run) return; const p = place(run.beats, elapsed()); if (!p) return; if (run.beats.length === 1) return end(false); run.from -= p.left * 1000; store(); draw(true); });
$('stop').addEventListener('click', () => end(false));
addEventListener('pointerdown', () => { if (run) unlock(); });
document.addEventListener('visibilitychange', () => { if (run && document.visibilityState === 'visible') { unlock(); void awake(); draw(true); } });
