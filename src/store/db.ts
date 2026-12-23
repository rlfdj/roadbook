/** IndexedDB access. Schema changes go in MIGRATIONS and are never edited once released. */
export const DB_NAME = 'roadbook';
export const STORES = ['kv', 'activities', 'routes', 'checkins', 'pains', 'stats', 'races', 'blocks', 'shoes', 'imports'] as const;
export type StoreName = (typeof STORES)[number];
export const KEY: Record<StoreName, string> = { kv: 'k', activities: 'id', routes: 'id', checkins: 'date', pains: 'id', stats: 'id', races: 'id', blocks: 'id', shoes: 'id', imports: 'id' };

const MIGRATIONS: ((db: IDBDatabase, tx: IDBTransaction) => void)[] = [
  // v1
  db => { for (const s of STORES) if (s !== 'imports') db.createObjectStore(s, { keyPath: KEY[s] }); },
  // v2: import history, and a date index for long histories
  (db, tx) => { db.createObjectStore('imports', { keyPath: 'id' }); tx.objectStore('activities').createIndex('date', 'date'); },
];
export const DB_VERSION = MIGRATIONS.length;
let conn: Promise<IDBDatabase> | undefined;
export function open(): Promise<IDBDatabase> {
  return (conn ??= new Promise((res, rej) => {
    if (!('indexedDB' in globalThis)) return rej(new Error('This browser does not allow storage for this page. Private browsing can cause this.'));
    const r = indexedDB.open(DB_NAME, DB_VERSION);
    r.onupgradeneeded = e => { for (let v = e.oldVersion; v < DB_VERSION; v++) MIGRATIONS[v](r.result, r.transaction!); };
    r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); conn = undefined; }; r.result.onclose = () => { conn = undefined; }; res(r.result); };
    r.onerror = () => { conn = undefined; rej(r.error); }; r.onblocked = () => rej(new Error('Roadbook is open in another tab with an older version. Close the other tab and reload.'));
  }));
}
const done = (tx: IDBTransaction) => new Promise<void>((res, rej) => { tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error ?? new Error('Saving was interrupted')); });
export async function all<T>(s: StoreName): Promise<T[]> { const db = await open(); return new Promise((res, rej) => { const r = db.transaction(s).objectStore(s).getAll(); r.onsuccess = () => res(r.result as T[]); r.onerror = () => rej(r.error); }); }
export async function get<T>(s: StoreName, k: string): Promise<T | undefined> { const db = await open(); return new Promise((res, rej) => { const r = db.transaction(s).objectStore(s).get(k); r.onsuccess = () => res(r.result as T | undefined); r.onerror = () => rej(r.error); }); }
/** Several writes in one transaction: all succeed or none do. */
export async function write(ops: { s: StoreName; put?: unknown[]; del?: string[]; clear?: boolean }[]) {
  if (!ops.length) return; const db = await open(); const tx = db.transaction([...new Set(ops.map(o => o.s))], 'readwrite'); const p = done(tx);
  try { for (const o of ops) { const st = tx.objectStore(o.s); if (o.clear) st.clear(); o.del?.forEach(k => st.delete(k)); o.put?.forEach(v => st.put(v)); } } catch (e) { tx.abort(); await p.catch(() => {}); throw e; }
  await p;
}
export async function destroy() { const db = await open(); db.close(); conn = undefined; await new Promise<void>((res, rej) => { const r = indexedDB.deleteDatabase(DB_NAME); r.onsuccess = () => res(); r.onerror = () => rej(r.error); r.onblocked = () => res(); }); }
