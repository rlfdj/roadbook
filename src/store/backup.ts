/** Full backup and restore. Format is versioned; older formats are upgraded on the way in. */
import { all, KEY, STORES, write, type StoreName } from './db';
export const FORMAT = 2;
export interface Backup { app: 'roadbook'; format: number; exportedAt: string; data: Partial<Record<StoreName, any[]>> }
interface Locked { app: 'roadbook'; encrypted: true; format: number; salt: string; iv: string; iterations: number; body: string }
const SKIP_KV = new Set(['session', 'weather']);

export async function makeBackup(): Promise<Backup> { const data: Backup['data'] = {}; for (const s of STORES) data[s] = await all<any>(s); data.kv = data.kv!.filter(x => !SKIP_KV.has(x.k)); return { app: 'roadbook', format: FORMAT, exportedAt: new Date().toISOString(), data }; }
const b64 = (b: ArrayBuffer | Uint8Array) => { const u = new Uint8Array(b); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
const un64 = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function key(pw: string, salt: Uint8Array, iterations: number) { const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']); return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: salt as BufferSource, iterations, hash: 'SHA-256' }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); }
export async function lock(b: Backup, pw: string): Promise<Locked> { const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12)); const iterations = 600000; const c = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(pw, salt, iterations), new TextEncoder().encode(JSON.stringify(b))); return { app: 'roadbook', encrypted: true, format: b.format, salt: b64(salt), iv: b64(iv), iterations, body: b64(c) }; }
export async function unlock(l: Locked, pw: string): Promise<Backup> { try { const p = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: un64(l.iv) }, await key(pw, un64(l.salt), l.iterations), un64(l.body)); return JSON.parse(new TextDecoder().decode(p)); } catch { throw new Error('That password does not open this backup.'); } }
export const isLocked = (x: any): x is Locked => !!x && x.app === 'roadbook' && x.encrypted === true;

export interface Checked { backup: Backup; counts: { label: string; n: number }[]; dropped: number }
/** Validates structure, drops malformed records and upgrades older formats. Throws a readable error when the file is not a backup. */
export function check(x: any): Checked {
  if (!x || x.app !== 'roadbook' || typeof x.format !== 'number' || typeof x.data !== 'object' || !x.data) throw new Error('This is not a Roadbook backup file.');
  if (x.format > FORMAT) throw new Error('This backup was made by a newer version of Roadbook. Update the app, then try again.');
  const data: Backup['data'] = {}; let dropped = 0;
  for (const s of STORES) { const rows = Array.isArray(x.data[s]) ? x.data[s] : []; const good = rows.filter((r: any) => r && typeof r === 'object' && typeof r[KEY[s]] === 'string' && (s !== 'activities' || (typeof r.start === 'string' && /^\d{4}-\d\d-\d\d$/.test(r.date) && Number.isFinite(r.sec))) && (s !== 'routes' || Array.isArray(r.pts))); dropped += rows.length - good.length; data[s] = good; }
  // format 1 kept daily figures without a source
  if (x.format < 2) data.stats = data.stats!.map(r => ({ source: 'manual', ...r }));
  data.kv = data.kv!.filter(r => !SKIP_KV.has(r.k));
  const c = (s: StoreName) => data[s]!.length; const plan = data.kv!.find(r => r.k === 'plan')?.v;
  return { backup: { app: 'roadbook', format: FORMAT, exportedAt: x.exportedAt, data }, dropped, counts: [{ label: 'Workouts', n: c('activities') }, { label: 'Routes', n: c('routes') }, { label: 'Planned sessions', n: plan?.sessions?.length ?? 0 }, { label: 'Check-ins', n: c('checkins') }, { label: 'Sleep and heart-rate days', n: c('stats') }, { label: 'Pain entries', n: c('pains') }, { label: 'Races', n: c('races') }, { label: 'Shoes and equipment', n: c('shoes') }].filter(r => r.n) };
}
/** replace: this device becomes a copy of the file. merge: adds records that are missing here and never overwrites. */
export async function restore(b: Backup, mode: 'replace' | 'merge') {
  if (mode === 'replace') return write(STORES.map(s => ({ s, clear: true, put: b.data[s] ?? [] })));
  const ops = []; for (const s of STORES) { const have = new Set((await all<any>(s)).map(r => r[KEY[s]])); const add = (b.data[s] ?? []).filter(r => !have.has(r[KEY[s]])); if (add.length) ops.push({ s, put: add }); } await write(ops);
}
export async function storageInfo() { const e = await navigator.storage?.estimate?.().catch(() => undefined); const p = await navigator.storage?.persisted?.().catch(() => undefined); return { used: e?.usage, quota: e?.quota, persisted: p }; }
export const askPersist = () => navigator.storage?.persist?.().catch(() => false);
