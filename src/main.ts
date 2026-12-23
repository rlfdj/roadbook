import './style.css';
import { MOBILITY } from './data/mobility';
import { MOTIONS } from './data/motions';
import { STRENGTH } from './data/strength';
import { show, type Player } from './figure/show';
import { dateOf, dayPlan, DAYS, indexOf, PARTS, WEEKS, type Item } from './plan';

type Mark = 'done' | 'part' | 'missed';
const $ = (id: string) => document.getElementById(id)!;
const GUIDE = Object.fromEntries([...STRENGTH, ...MOBILITY].map(e => [e.id, e]));
const RUN_GUIDE = { start: 'Stand tall, shoulders loose, elbows bent.', steps: ['Take short, light steps.', 'Land with your foot under your hips, not far in front.', 'Lean slightly from the ankles, not the waist.', 'Keep a pace where you can speak in full sentences.'], easier: 'Slow down, or walk for a minute.' };
/** What to say for dumbbells where the animation shows the movement without them. */
const WEIGHT: Record<string, string> = { 'reverse-lunge': 'Learn it with hands on hips, then hold a dumbbell in each hand.', 'glute-bridge': 'When it gets easy, rest a dumbbell across your hips.', 'calf-raise': 'When it gets easy, hold a dumbbell in one hand.' };
const SAID: Record<Mark, string> = { done: 'Nice work. See you at the next one.', part: 'That counts. Carry on with the next day as written.', missed: 'That’s OK. Leave it, and do the next day as written.' };
const LABEL: Record<Mark, string> = { done: 'Done', part: 'Did part of it', missed: 'Missed it' }, SIGN: Record<Mark, string> = { done: '✓', part: '½', missed: '✕' };
const say = (d: Date, o: Intl.DateTimeFormatOptions) => d.toLocaleDateString('en-GB', o);
const full = (i: number) => say(dateOf(i), { weekday: 'long', day: 'numeric', month: 'long' });

// ---- Marks, kept in this browser
const KEY = 'marathon-marks'; let marks: Record<string, Mark> = {};
try { marks = JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {}; } catch { /* start empty */ }
const iso = (i: number) => { const d = dateOf(i), p = (n: number) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };

const now = indexOf(new Date()), home = Math.min(Math.max(now, 0), DAYS - 1);
/** Months are counted from January 2027. Each shows whole weeks, so 28 December 2026 is in the first. */
const monthOf = (i: number) => Math.max(0, (dateOf(i).getFullYear() - 2027) * 12 + dateOf(i).getMonth());
let day = home, month = monthOf(day), open = 0, player: Player | undefined;

// ---- Today
const showable = (x: Item) => x.id ?? x.motion;
function row(x: Item, n: number) {
  const line = `<span>${x.name}</span><span>${x.amount}</span>`; if (!showable(x)) return `<li><p class="row">${line}</p></li>`;
  if (n !== open) return `<li><button class="row" data-open="${n}" aria-expanded="false">${line}</button></li>`;
  const g = x.id ? GUIDE[x.id] : RUN_GUIDE;
  return `<li><button class="row" data-open="${n}" aria-expanded="true">${line}</button><div class="fig"><canvas role="img" aria-label="Animation: ${x.name}"></canvas><button id="play"></button></div>
  <div class="how"><p>${g.start}</p><ol>${g.steps.map(s => `<li>${s}</li>`).join('')}</ol>${x.id && WEIGHT[x.id] ? `<p>${WEIGHT[x.id]}</p>` : ''}<p><b>Too hard?</b> ${g.easier}</p></div></li>`;
}
function drawDay() {
  player?.free(); player = undefined; const p = dayPlan(day), k = marks[iso(day)], el = $('day'); el.className = p.kind; const count = p.items.length; const list = [...p.items, ...(p.then?.items ?? [])];
  const rel = day === now ? 'Today, ' : day === now + 1 ? 'Tomorrow, ' : '';
  el.innerHTML = `<div class="nav"><button id="prev" aria-label="Previous day">←</button><p>${rel}${full(day)}<br>Week ${p.week} of ${WEEKS}${p.easier ? ', easier week' : ''}</p>${day === home ? '' : `<button id="home">${now < 0 ? 'Day 1' : 'Today'}</button>`}<button id="next" aria-label="Next day">→</button></div>
  <h2>${p.title}</h2><p class="intro">${p.intro}</p>${count ? `<ul class="items">${p.items.map(row).join('')}</ul>` : ''}${p.note ? `<p class="note">${p.note}</p>` : ''}
  ${p.then ? `<h3>${p.then.title}</h3><ul class="items">${p.then.items.map((x, i) => row(x, count + i)).join('')}</ul>` : ''}
  ${p.kind === 'rest' ? '' : `<div class="marks">${(Object.keys(LABEL) as Mark[]).map(m => `<button data-mark="${m}" aria-pressed="${k === m}">${LABEL[m]}</button>`).join('')}</div>${k ? `<p class="said" role="status">${SAID[k]}</p>` : ''}`}`;
  const cv = el.querySelector('canvas'), x = list[open]; if (!cv || !x) return;
  player = show(cv, MOTIONS[showable(x)!], () => { cv.parentElement!.hidden = true; }); label();
}
function label() { const b = $('play'); if (b && player) { b.textContent = player.playing ? 'Pause' : 'Play'; } }
/** The first thing on the day that has an animation. */
const firstOpen = (i: number) => dayPlan(i).items.findIndex(showable);

// ---- Calendar
function drawMonth() {
  const first = new Date(2027, month, 1), end = indexOf(new Date(2027, month + 1, 0)); $('month').textContent = say(first, { month: 'long', year: 'numeric' });
  ($('back') as HTMLButtonElement).disabled = month === 0; ($('on') as HTMLButtonElement).disabled = month === 11;
  let i = indexOf(first); i -= ((i % 7) + 7) % 7; let h = '';
  for (; i <= end && i < DAYS; i++) {
    const p = dayPlan(i), k = marks[iso(i)], d = dateOf(i); const other = d.getMonth() !== month;
    h += `<button class="d ${p.kind}" data-day="${i}" aria-pressed="${i === day}"${i === now ? ' aria-current="date"' : ''} aria-label="${full(i)}: ${p.title}${k ? `. ${LABEL[k]}` : ''}"><i>${d.getDate()}${other ? ` ${say(d, { month: 'short' })}` : ''}</i>${p.short.map(s => `<span>${s.replace(/ (km|min)/, '\u00a0$1')}</span>`).join('')}${k ? `<em>${SIGN[k]}</em>` : ''}</button>`;
  }
  $('grid').innerHTML = h;
}
function go(i: number) { day = Math.min(Math.max(i, 0), DAYS - 1); month = monthOf(day); open = firstOpen(day); drawDay(); drawMonth(); }

$('day').addEventListener('click', e => {
  const b = (e.target as Element).closest('button'); if (!b) return;
  if (b.id === 'play') { player?.toggle(); label(); return; }
  if (b.dataset.open) { const n = +b.dataset.open; open = n === open ? -1 : n; drawDay(); const r = $('day').querySelector<HTMLElement>(`[data-open="${n}"]`)!; r.focus({ preventScroll: true }); if (r.getBoundingClientRect().top < 0) r.scrollIntoView(); return; }
  if (b.dataset.mark) { const m = b.dataset.mark as Mark, s = iso(day); if (marks[s] === m) delete marks[s]; else marks[s] = m; try { localStorage.setItem(KEY, JSON.stringify(marks)); } catch { /* kept until the page closes */ } drawDay(); drawMonth(); $('day').querySelector<HTMLElement>(`[data-mark="${m}"]`)!.focus({ preventScroll: true }); return; }
  go(b.id === 'prev' ? day - 1 : b.id === 'next' ? day + 1 : home); document.getElementById(b.id)?.focus({ preventScroll: true });
});
$('grid').addEventListener('click', e => { const b = (e.target as Element).closest<HTMLElement>('[data-day]'); if (!b) return; go(+b.dataset.day!); $('grid').querySelector<HTMLElement>(`[data-day="${day}"]`)?.focus({ preventScroll: true }); if ($('day').getBoundingClientRect().top < 0) $('day').scrollIntoView(); });
$('back').addEventListener('click', () => { month--; drawMonth(); }); $('on').addEventListener('click', () => { month++; drawMonth(); });

const left = DAYS - 1 - now; $('count').textContent = `Race day is Saturday 18 December 2027${left > 1 ? `, ${left} days to go` : left === 1 ? ', tomorrow' : ''}.${now < 0 ? ' Training starts Monday 28 December.' : ''}`;
const short = (i: number) => say(dateOf(i), { day: 'numeric', month: 'short' });
$('parts').innerHTML = PARTS.map(p => `<li><h3>${p.name}</h3><span>${short((p.from - 1) * 7)} to ${short(Math.min(p.to * 7, DAYS) - 1)}</span><p>${p.about}</p></li>`).join('');
go(home);
