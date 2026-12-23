import type { ISODate } from './types';
/** Calendar-day arithmetic on 'YYYY-MM-DD' strings. Works in UTC so daylight saving never shifts a day. */
const DAY = 86400000;
const toMs = (d: ISODate) => { const [y, m, dd] = d.split('-').map(Number); return Date.UTC(y, m - 1, dd); };
const fromMs = (ms: number): ISODate => new Date(ms).toISOString().slice(0, 10);
export const addDays = (d: ISODate, n: number) => fromMs(toMs(d) + n * DAY);
export const diffDays = (a: ISODate, b: ISODate) => Math.round((toMs(b) - toMs(a)) / DAY);
/** 0 = Monday … 6 = Sunday */
export const dow = (d: ISODate) => (new Date(toMs(d)).getUTCDay() + 6) % 7;
export const weekStart = (d: ISODate) => addDays(d, -dow(d));
export const month = (d: ISODate) => Number(d.slice(5, 7));
/** Local calendar day of an instant, at a given offset (minutes east of UTC) or the device's own. */
export function localDate(at: Date | number = new Date(), tz?: number): ISODate {
  const d = new Date(at);
  const off = tz ?? -d.getTimezoneOffset();
  return new Date(d.getTime() + off * 60000).toISOString().slice(0, 10);
}
export const today = () => localDate();
export const deviceTz = (at: Date | number = new Date()) => -new Date(at).getTimezoneOffset();
export const isDate = (s: unknown): s is ISODate => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(toMs(s)) && fromMs(toMs(s)) === s;
export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const DAYS3 = DAYS.map(d => d.slice(0, 3));
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const MONTHS3 = MONTHS.map(m => m.slice(0, 3));
export const fmtDay = (d: ISODate) => `${DAYS3[dow(d)]} ${Number(d.slice(8))} ${MONTHS3[month(d) - 1]}`;
export const fmtDate = (d: ISODate) => `${Number(d.slice(8))} ${MONTHS3[month(d) - 1]} ${d.slice(0, 4)}`;
export const range = (from: ISODate, to: ISODate) => { const out: ISODate[] = []; for (let d = from; d <= to; d = addDays(d, 1)) out.push(d); return out; };
export const addMonths = (d: ISODate, n: number): ISODate => {
  const [y, m] = d.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 10);
};
