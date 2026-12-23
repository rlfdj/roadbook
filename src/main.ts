import './style.css';
import { MOBILITY } from './data/mobility';
import { MOTIONS } from './data/motions';
import { STRENGTH } from './data/strength';
import { begin, forget, prepare, saved, timing } from './clock';
import type { Stage } from './figure/render';
import { dateOf, dayPlan, DAYS, indexOf, PARTS, WEEKS, type Item } from './plan';

type Mark = 'done' | 'part' | 'missed';
interface How { start: string; steps: string[]; easier: string }
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const GUIDE: Record<string, How> = Object.fromEntries([...STRENGTH, ...MOBILITY].map(e => [e.id, e]));
const RUNNING: How = { start: 'Stand tall, shoulders loose, elbows bent.', steps: ['Take short, light steps.', 'Land with your foot under your hips, not far in front.', 'Lean slightly from the ankles, not the waist.', 'Keep a pace where you can speak in full sentences.'], easier: 'Slow down, or walk for a minute.' };
const WALKING: How = { start: 'Stand tall and let your arms swing.', steps: ['Start gently and settle into a steady rhythm.', 'Take quick, short steps.', 'Push off from the back foot.'], easier: 'Slow down.' };
const RESTING: How = { start: 'Rest is when your body gets stronger.', steps: ['Sleep as much as you can.', 'Drink water and eat normally.', 'Walk gently for 20 minutes if you feel like moving.'], easier: 'Do nothing at all.' };
/** What to say about dumbbells where the figure shows the movement without them. */
const WEIGHT: Record<string, string> = { 'reverse-lunge': 'Learn it with hands on hips, then hold a dumbbell in each hand.', 'glute-bridge': 'When it gets easy, rest a dumbbell across your hips.', 'calf-raise': 'When it gets easy, hold a dumbbell in one hand.' };
const LABEL: Record<Mark, string> = { done: 'Done', part: 'Did part', missed: 'Missed' }, SIGN: Record<Mark, string> = { done: '✓', part: '½', missed: '✕' };
const say = (d: Date, o: Intl.DateTimeFormatOptions) => d.toLocaleDateString('en-GB', o);
const full = (i: number) => say(dateOf(i), { weekday: 'long', day: 'numeric', month: 'long' });

// ---- Marks, kept in this browser
const KEY = 'marathon-marks'; let marks: Record<string, Mark> = {};
try { marks = JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {}; } catch { /* start empty */ }
const iso = (i: number) => { const d = dateOf(i), p = (n: number) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
function mark(m: Mark | undefined) { const s = iso(day); if (m) marks[s] = m; else delete marks[s]; try { localStorage.setItem(KEY, JSON.stringify(marks)); } catch { /* kept until the page closes */ } drawToday(); drawMonth(); }

const now = indexOf(new Date()), home = Math.min(Math.max(now, 0), DAYS - 1);
/** Months are counted from January 2027. Each shows whole weeks, so 28 December 2026 is in the first. */
const monthOf = (i: number) => Math.max(0, (dateOf(i).getFullYear() - 2027) * 12 + dateOf(i).getMonth());
let day = home, month = monthOf(day), step = 0;

// ---- The figure
let stage: Stage | undefined, shown = '', playing = !matchMedia('(prefers-reduced-motion: reduce)').matches, seen = true, raf = 0, last = 0, t = 0, broken = false;
const canvas = $<HTMLCanvasElement>('figure');
const frame = (at: number) => { raf = 0; if (!stage || !shown) return; if (last) t += Math.min(0.1, (at - last) / 1000); last = at; stage.draw(t); if (playing && seen) raf = requestAnimationFrame(frame); else last = 0; };
const wake = () => { if (!raf && stage && seen) raf = requestAnimationFrame(frame); };
function pose(id: string) { canvas.setAttribute('aria-label', `Animation: ${$('step').textContent}`); $('play').textContent = playing ? 'Pause' : 'Play'; if (!stage || shown === id) return; const first = !shown; shown = id; stage.play(MOTIONS[id]); t = playing ? 0 : stage.still; last = 0; if (!first) canvas.animate([{ opacity: 0.15 }, { opacity: 1 }], { duration: 260, easing: 'ease-out' }); wake(); }
const fail = () => { broken = true; stage = undefined; canvas.hidden = true; $('play').hidden = $('hint').hidden = true; $('wait').hidden = false; $('wait').textContent = 'The figure can’t be shown on this device. Tap How to do it for the written steps.'; };
// The figure loads after the page is already usable.
import('./figure/render').then(async r => { const s = new r.Stage(canvas); await s.ready(); stage = s; $('wait').hidden = true; canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); fail(); }); drawToday(); }).catch(fail);
new IntersectionObserver(e => { seen = e[e.length - 1].isIntersecting; if (seen) wake(); }).observe(canvas); new ResizeObserver(wake).observe(canvas);
let drag: [number, number] | undefined; const turn = (x: number, y: number) => { if (!stage) return; stage.turnBy -= x; stage.tiltBy = Math.max(-10, Math.min(50, stage.tiltBy + y)); $('hint').hidden = true; wake(); };
canvas.addEventListener('pointerdown', e => { drag = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', e => { if (!drag) return; turn((e.clientX - drag[0]) * 0.5, (e.clientY - drag[1]) * 0.3); drag = [e.clientX, e.clientY]; });
for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, () => { drag = undefined; });
canvas.addEventListener('keydown', e => { const k = { ArrowLeft: [-12, 0], ArrowRight: [12, 0], ArrowUp: [0, 6], ArrowDown: [0, -6] }[e.key]; if (k) { e.preventDefault(); turn(k[0], k[1]); } });
$('play').addEventListener('click', () => { playing = !playing; $('play').textContent = playing ? 'Pause' : 'Play'; wake(); });

// ---- Today
const stepsOf = (i: number): Item[] => { const p = dayPlan(i); if (p.kind === 'rest') return [{ name: 'Rest and recover', amount: 'All day', motion: 'breathing' }]; return [...p.items, ...(p.then?.items ?? []).map(x => ({ ...x, group: p.then!.title }))]; };
const howTo = (x: Item): How => (x.id ? GUIDE[x.id] : x.motion === 'breathing' ? RESTING : x.motion === 'w-walkrun' ? WALKING : RUNNING);
function drawToday() {
  const p = dayPlan(day), k = marks[iso(day)], list = stepsOf(day), x = list[step], lastStep = step === list.length - 1, rest = p.kind === 'rest'; $('today').dataset.kind = p.kind;
  $('date').innerHTML = `<b>${day === now ? 'Today, ' : day === now + 1 ? 'Tomorrow, ' : ''}${full(day)}</b><span>Week ${p.week} of ${WEEKS}${p.easier ? ', easier week' : ''}${day === home ? '' : ` · <button id="home">${now < 0 ? 'Go to day 1' : 'Go to today'}</button>`}</span>`;
  $<HTMLButtonElement>('prev').disabled = day === 0; $<HTMLButtonElement>('next').disabled = day === DAYS - 1;
  $('title').textContent = p.title; $('intro').textContent = p.intro; $('step').textContent = x.name; $('amount').textContent = x.amount; $('count').textContent = rest ? '' : `${x.group ? `${x.group}, ` : ''}${step + 1} of ${list.length}`;
  $('time').hidden = !x.timer; $('time').textContent = x.timer?.length === 1 && x.timer[0].name === 'Rest' ? 'Rest 1 min' : 'Start timer';
  $('steps').innerHTML = rest ? '' : list.map((s, i) => `${s.group && s.group !== list[i - 1]?.group ? `<li class="group">${s.group}</li>` : ''}<li><button data-step="${i}" ${i === step ? 'aria-current="step"' : ''} aria-label="${s.name}, ${s.amount}"><span>${s.name}</span><span>${s.amount}</span></button></li>`).join('');
  const g = howTo(x); $('how').innerHTML = `<h3>${x.name}</h3><p>${g.start}</p><ol>${g.steps.map(s => `<li>${s}</li>`).join('')}</ol>${x.id && WEIGHT[x.id] ? `<p>${WEIGHT[x.id]}</p>` : ''}${rest ? '' : `<p><b>Too hard?</b> ${g.easier}</p>`}${p.note && (!x.id || STRENGTH.some(e => e.id === x.id)) ? `<p>${p.note}</p>` : ''}`;
  $('today').querySelector<HTMLElement>('.go')!.hidden = rest; $<HTMLButtonElement>('back').disabled = step === 0; $('on').textContent = lastStep ? (k === 'done' ? 'Finished ✓' : 'Finish') : 'Next';
  $('marks').innerHTML = rest ? '' : (Object.keys(LABEL) as Mark[]).map(m => `<button data-mark="${m}" aria-pressed="${k === m}">${LABEL[m]}</button>`).join('');
  if (!broken) pose(x.id ?? x.motion!);
}
function go(i: number, s = 0) { day = Math.min(Math.max(i, 0), DAYS - 1); month = monthOf(day); step = s; drawToday(); drawMonth(); }
function openHow(on: boolean) { $('stage').classList.toggle('open', on); $('info').setAttribute('aria-expanded', String(on)); $('info').textContent = on ? 'Close' : 'How to do it'; }
const move = (s: number) => { step = s; $('how').scrollTop = 0; drawToday(); };
$('prev').addEventListener('click', () => go(day - 1)); $('next').addEventListener('click', () => go(day + 1)); $('date').addEventListener('click', e => { if ((e.target as Element).id === 'home') { go(home); $('next').focus(); } });
$('info').addEventListener('click', () => openHow(!$('stage').classList.contains('open')));
$('back').addEventListener('click', () => move(Math.max(0, step - 1))); $('on').addEventListener('click', () => { if (step < stepsOf(day).length - 1) move(step + 1); else mark('done'); });
/** A finished countdown moves on to the next step. A rest between sets stays where it is, because there may be another set. */
function count(from?: number, heldAt?: number) {
  const x = stepsOf(day)[step]; if (!x.timer) return; openHow(false);
  begin(x.timer, !x.id, { day: iso(day), step }, finished => { if (finished && x.timer!.length + (x.id ? 0 : 1) > 1 && step < stepsOf(day).length - 1) move(step + 1); else drawToday(); ($('time').hidden ? $('on') : $('time')).focus(); void refresh(); }, from, heldAt);
}
$('time').addEventListener('click', () => { prepare(); count(); });
$('steps').addEventListener('click', e => { const b = (e.target as Element).closest<HTMLElement>('[data-step]'); if (b) { move(+b.dataset.step!); $('steps').querySelector<HTMLElement>(`[data-step="${step}"]`)?.focus(); } });
$('marks').addEventListener('click', e => { const m = (e.target as Element).closest<HTMLElement>('[data-mark]')?.dataset.mark as Mark | undefined; if (m) { mark(marks[iso(day)] === m ? undefined : m); $('marks').querySelector<HTMLElement>(`[data-mark="${m}"]`)?.focus(); } });

// ---- Calendar
function drawMonth() {
  const first = new Date(2027, month, 1), end = indexOf(new Date(2027, month + 1, 0)); $('month').textContent = say(first, { month: 'long', year: 'numeric' }); $<HTMLButtonElement>('pm').disabled = month === 0; $<HTMLButtonElement>('nm').disabled = month === 11;
  let i = indexOf(first); i -= ((i % 7) + 7) % 7; let h = '';
  for (; i <= end && i < DAYS; i++) { const p = dayPlan(i), k = marks[iso(i)], d = dateOf(i); h += `<button class="d ${p.kind}${d.getMonth() === month ? '' : ' other'}" data-day="${i}"${i === day ? ' aria-pressed="true"' : ''}${i === now ? ' aria-current="date"' : ''} aria-label="${full(i)}: ${p.title}${k ? `. ${LABEL[k]}` : ''}"><i>${d.getDate()}</i>${p.short.map(s => `<span>${s.replace(/ (km|min)/, '\u00a0$1')}</span>`).join('')}${k ? `<em>${SIGN[k]}</em>` : ''}</button>`; }
  $('grid').innerHTML = h;
}
$('grid').addEventListener('click', e => { const b = (e.target as Element).closest<HTMLElement>('[data-day]'); if (b) { go(+b.dataset.day!); location.hash = 'today'; } });
$('pm').addEventListener('click', () => { month--; drawMonth(); }); $('nm').addEventListener('click', () => { month++; drawMonth(); });

// ---- Plan
const left = DAYS - 1 - now, short = (i: number) => say(dateOf(i), { day: 'numeric', month: 'short' }), week = Math.floor(home / 7) + 1;
$('left').textContent = left > 1 ? `${left} days to go` : left === 1 ? 'The race is tomorrow' : left === 0 ? 'Race day' : 'You made it'; if (now < 0) $('race').textContent += ' Training starts Monday 28 December.';
$('parts').innerHTML = PARTS.map(p => `<li${now >= 0 && week >= p.from && week <= p.to ? ' aria-current="step"' : ''}><h3>${p.name}</h3><span>${short((p.from - 1) * 7)} to ${short(Math.min(p.to * 7, DAYS) - 1)}</span><p>${p.about}</p></li>`).join('');

// ---- No pinch zoom. Safari ignores the page setting for it, so stop the gesture itself.
for (const n of ['gesturestart', 'gesturechange']) document.addEventListener(n, e => e.preventDefault(), { passive: false });

// ---- Tabs
const TABS = ['today', 'calendar', 'plan', 'help'];
function tab() { const id = TABS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'today'; for (const x of TABS) { $(x).hidden = x !== id; const a = document.querySelector(`[data-tab="${x}"]`)!; if (x === id) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); } scrollTo(0, 0); }
addEventListener('hashchange', tab); tab(); go(home);
// Pick a running timer up again if the phone closed the page.
{ const s = saved(), i = s ? Array.from({ length: DAYS }, (_, n) => n).find(n => iso(n) === s.day) : undefined; if (s && i !== undefined && stepsOf(i)[s.step]?.timer && Date.now() - s.from < 6 * 36e5) { go(i, s.step); location.hash = 'today'; tab(); count(s.from, s.heldAt); } else if (s) forget(); }

// ---- New versions. Phones keep a saved copy of the page for a while, so ask the site whether this one is still current.
declare const __BUILT__: string;
$('version').textContent = `Updated ${new Date(__BUILT__).toLocaleString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })}`;
async function refresh() {
  const mine = document.querySelector('script[src*="assets/"]')?.getAttribute('src'); if (!mine || timing() || document.visibilityState !== 'visible') return;
  try { const r = await fetch(location.pathname, { cache: 'no-cache' }); if (!r.ok) return; const next = /<script[^>]+src="([^"]*assets\/[^"]+)"/.exec(await r.text())?.[1]; if (next && next !== mine && !timing() && sessionStorage.getItem('tried') !== next) { sessionStorage.setItem('tried', next); location.reload(); } } catch { /* offline: carry on with this copy */ }
}
document.addEventListener('visibilitychange', refresh); refresh();
if (import.meta.env.PROD && document.querySelector('script[src*="assets/"]')) navigator.serviceWorker?.register('./sw.js', { updateViaCache: 'none' }).catch(() => { /* works online only */ });
