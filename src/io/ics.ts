/** iCalendar export (RFC 5545). Times are floating: 05:30 stays 05:30 local time when you travel. */
import { addDays } from '../engine/dates';
import type { PlannedSession } from '../engine/types';
const e = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
const fold = (l: string) => { const b = new TextEncoder().encode(l); if (b.length <= 74) return l; const out: string[] = []; let cur = '', n = 0; for (const ch of l) { const k = new TextEncoder().encode(ch).length; if (n + k > (out.length ? 73 : 74)) { out.push(cur); cur = ''; n = 0; } cur += ch; n += k; } out.push(cur); return out.join('\r\n '); };
export interface IcsOptions { time: string; alarmMin: number | null; optional: boolean }
export function toIcs(sessions: PlannedSession[], o: IcsOptions, now = new Date()): string {
  const stamp = now.toISOString().replace(/[-:]|\.\d+/g, ''); const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Roadbook//Training plan//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:Roadbook training']; const used = new Map<string, number>();
  for (const s of sessions) { if (s.type === 'rest' || (s.optional && !o.optional)) continue; const [h, m] = o.time.split(':').map(Number); const start0 = (used.get(s.date) ?? h * 60 + m); const dur = Math.max(10, s.min + (s.warmup ? 5 : 0) + (s.cooldown ? 8 : 0)); const t = (min: number) => { const d = addDays(s.date, Math.floor(min / 1440)).replace(/-/g, ''); const r = min % 1440; return `${d}T${String(Math.floor(r / 60)).padStart(2, '0')}${String(r % 60).padStart(2, '0')}00`; }; const st = s.type === 'strength' && used.has(s.date) ? Math.max(start0, 18 * 60) : start0; used.set(s.date, st + dur);
    L.push('BEGIN:VEVENT', `UID:${s.id}@roadbook.local`, `DTSTAMP:${stamp}`, `DTSTART:${t(st)}`, `DTEND:${t(st + dur)}`, `SUMMARY:${e(`${s.title}${s.km && s.type !== 'walkrun' && s.type !== 'walk' ? `, ${s.km} km` : ''}`)}`, `DESCRIPTION:${e([s.objective, `About ${s.min} minutes, effort ${s.rpe[0]}–${s.rpe[1]} out of 10.`, ...s.alternatives.slice(0, 1)].join('\n'))}`, 'CATEGORIES:TRAINING'); if (o.alarmMin !== null) L.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${e(s.title)}`, `TRIGGER:-PT${o.alarmMin}M`, 'END:VALARM'); L.push('END:VEVENT'); }
  L.push('END:VCALENDAR'); return L.map(fold).join('\r\n') + '\r\n';
}
