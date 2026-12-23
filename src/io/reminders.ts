/** In-app reminders. Runs only while the app is open; nothing here pretends to be a background scheduler. */
import { diffDays, today } from '../engine/dates';
import { assessConditions } from '../engine/heat';
import { isRun, RACE_NAME } from '../engine/types';
import { state } from '../store/app';
import { cached, nowHour } from './weather';
export type NState = 'granted' | 'denied' | 'default' | 'unsupported';
export const notifyState = (): NState => (typeof Notification === 'undefined' ? 'unsupported' : (Notification.permission as NState));
export const askNotify = async (): Promise<NState> => (typeof Notification === 'undefined' ? 'unsupported' : ((await Notification.requestPermission()) as NState));
export interface Reminder { id: string; at: string; title: string; text: string; href: string }
const shift = (t: string, m: number) => { const [h, q] = t.split(':').map(Number); const x = Math.max(0, Math.min(1439, h * 60 + q + m)); return `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`; };
export function due(): Reminder[] {
  const { plan, settings: g } = state; if (!plan) return []; const t = today(); const r = g.reminders; const o: Reminder[] = []; const d = plan.sessions.filter(s => s.date === t && s.status === 'planned'); const run = d.find(s => isRun(s.type) || s.type === 'walk'); const enc = encodeURIComponent;
  if (r.checkin && d.some(s => !['rest', 'mobility'].includes(s.type)) && !state.checkins.some(c => c.date === t)) o.push({ id: 'checkin', at: shift(g.runTime, -30), title: 'Check in before training', text: 'Thirty seconds, and the session is adjusted if it should be.', href: '#/checkin' });
  if (r.workout && run) o.push({ id: run.id, at: shift(g.runTime, -15), title: run.title, text: run.objective, href: `#/session/${enc(run.id)}` });
  const st = d.find(s => s.type === 'strength'); if (r.strength && st) o.push({ id: st.id, at: run ? '18:00' : g.runTime, title: st.title, text: `About ${st.min} minutes.`, href: `#/session/${enc(st.id)}` }); const mo = d.find(s => s.type === 'mobility'); if (r.mobility && mo) o.push({ id: mo.id, at: '20:00', title: mo.title, text: 'Ten quiet minutes.', href: `#/session/${enc(mo.id)}` });
  if (r.recovery && d.length && d.every(s => s.type === 'rest')) o.push({ id: 'rest-' + t, at: g.runTime, title: 'Rest day', text: 'Nothing to do. That is the training.', href: '#/' });
  const ms = plan.milestones.find(m => m.kind === 'milestone' && diffDays(t, m.date) === 3); if (r.milestone && ms) o.push({ id: 'ms-' + ms.date, at: '19:00', title: `First ${RACE_NAME[ms.dist].toLowerCase()} in three days`, text: 'Keep the days before it easy.', href: '#/plan' });
  const race = state.races.find(x => [21, 14, 7, 3, 1].includes(diffDays(t, x.date)) && !x.resultSec); if (r.race && race) o.push({ id: `race-${race.id}-${diffDays(t, race.date)}`, at: '19:00', title: `${race.name} in ${diffDays(t, race.date)} ${diffDays(t, race.date) === 1 ? 'day' : 'days'}`, text: 'Open the checklists.', href: `#/race/${race.id}` }); return o;
}
let shown = new Set<string>(); let day = '';
export function startReminders(show: (r: Reminder) => void) {
  const tick = async () => { const t = today(); if (t !== day) { day = t; try { shown = new Set(JSON.parse(localStorage.getItem('rb-shown-' + t) ?? '[]')); } catch { shown = new Set(); } } const now = new Date().toTimeString().slice(0, 5); const list = due().filter(r => r.at <= now && shift(r.at, 90) >= now && !shown.has(r.id)); if (state.settings.reminders.weather && state.settings.weatherOn && !shown.has('wx') && state.plan?.sessions.some(s => s.date === t && s.status === 'planned' && isRun(s.type))) { const w = await cached().catch(() => undefined); const h = w && !w.manual && nowHour(w); if (h && assessConditions(h).band === 'avoid') list.push({ id: 'wx', at: now, title: 'Not outdoors right now', text: assessConditions(h).reasons[0], href: '#/weather' }); }
    for (const r of list) { shown.add(r.id); show(r); if (state.settings.notify && notifyState() === 'granted') { const g = await navigator.serviceWorker?.getRegistration().catch(() => undefined); try { g ? await g.showNotification(r.title, { body: r.text, tag: r.id, icon: 'icons/icon-192.png', data: { href: r.href } }) : new Notification(r.title, { body: r.text }); } catch { /* the in-app message already appeared */ } } } if (list.length) try { localStorage.setItem('rb-shown-' + t, JSON.stringify([...shown])); } catch { /* only affects repeats */ } };
  setTimeout(tick, 4000); return setInterval(tick, 60000);
}
