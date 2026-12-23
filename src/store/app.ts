/** In-memory state with write-through to IndexedDB. Screens read from here; only this module writes. */
import { useEffect, useReducer } from 'preact/hooks';
import { all, destroy, get, write, type StoreName } from './db';
import { addDays, deviceTz, diffDays, localDate, today } from '../engine/dates';
import { paceModel, type PaceModel } from '../engine/paces';
import { generatePlan, applyBlocks, tally, type FitnessState } from '../engine/plan';
import { fitnessNow, applyOp, type CoachInput, type CoachOp } from '../engine/coach';
import { paceBasis } from '../engine/progress';
import { isRun, type Activity, type Block, type CheckIn, type DayStat, type PainLog, type Plan, type PlannedSession, type Profile, type Race, type SessionType, type Shoe, type TrackPoint } from '../engine/types';

export interface Settings {
  theme: 'system' | 'light' | 'dark'; units: 'km' | 'mi'; stepGoal: number; runTime: string; voice: boolean; beeps: boolean; vibrate: boolean; keepAwake: boolean; countdown: number; announceEvery: number; mapTiles: boolean;
  loc?: { name: string; lat: number; lon: number }; weatherOn: boolean;
  reminders: Record<'workout' | 'strength' | 'mobility' | 'checkin' | 'recovery' | 'milestone' | 'race' | 'weather', boolean>; notify: boolean;
  lastBackup?: string; backupEvery: number; dismissed: Record<string, string>; installHint?: boolean;
}
export const DEFAULTS: Settings = { theme: 'system', units: 'km', stepGoal: 8000, runTime: '05:30', voice: true, beeps: true, vibrate: true, keepAwake: true, countdown: 5, announceEvery: 1, mapTiles: false, weatherOn: false, reminders: { workout: true, strength: true, mobility: false, checkin: true, recovery: true, milestone: true, race: true, weather: true }, notify: false, backupEvery: 14, dismissed: {} };
export interface ImportRecord { id: string; at: string; file: string; kind: string; added: { activities: number; days: number; routes: number }; skipped: number; ids: string[]; statIds: string[] }
export interface State { ready: boolean; error?: string; profile?: Profile; settings: Settings; plan?: Plan; activities: Activity[]; checkins: CheckIn[]; pains: PainLog[]; stats: DayStat[]; races: Race[]; blocks: Block[]; shoes: Shoe[]; imports: ImportRecord[]; toast?: { text: string; undo?: () => void; bad?: boolean; n: number } }

export const state: State = { ready: false, settings: DEFAULTS, activities: [], checkins: [], pains: [], stats: [], races: [], blocks: [], shoes: [], imports: [] };
const subs = new Set<() => void>(); let version = 0; export const emit = () => { version++; subs.forEach(f => f()); };
/** Subscribes after mount, then checks whether anything changed in between, so a fast load is never missed. */
export function useApp(): State { const [, tick] = useReducer((x: number) => x + 1, 0); const seen = version; useEffect(() => { const f = () => tick(0); subs.add(f); if (version !== seen) f(); return () => { subs.delete(f); }; }, []); return state; }

let toastN = 0;
export function toast(text: string, o: { undo?: () => void; bad?: boolean } = {}) { state.toast = { text, ...o, n: ++toastN }; emit(); const n = toastN; setTimeout(() => { if (state.toast?.n === n) { state.toast = undefined; emit(); } }, o.undo || o.bad ? 8000 : 3500); }
const fail = (e: unknown) => { console.error(e); const q = (e as Error)?.name === 'QuotaExceededError'; toast(q ? 'Not saved: this device is out of storage. Export a backup, then delete old routes in Data.' : `Not saved: ${(e as Error)?.message ?? 'storage error'}`, { bad: true }); };

export async function load() {
  try {
    const [kv, activities, checkins, pains, stats, races, blocks, shoes, imports] = await Promise.all([all<{ k: string; v: any }>('kv'), all<Activity>('activities'), all<CheckIn>('checkins'), all<PainLog>('pains'), all<DayStat>('stats'), all<Race>('races'), all<Block>('blocks'), all<Shoe>('shoes'), all<ImportRecord>('imports')]);
    const m = new Map(kv.map(x => [x.k, x.v])); const s = m.get('settings') ?? {};
    Object.assign(state, { profile: m.get('profile'), plan: m.get('plan'), settings: { ...DEFAULTS, ...s, reminders: { ...DEFAULTS.reminders, ...s.reminders } }, activities, checkins, pains, stats, races, blocks, shoes, imports, error: undefined });
  } catch (e) { state.error = (e as Error)?.message ?? 'Storage is not available.'; }
  state.ready = true; emit();
}
type Coll = 'activities' | 'checkins' | 'pains' | 'stats' | 'races' | 'blocks' | 'shoes' | 'imports';
const keyOf = (c: Coll) => (c === 'checkins' ? 'date' : 'id');
/** Optimistic update; rolled back if the write fails. */
export async function save(c: Coll, items: any[], extra: { s: StoreName; put?: unknown[]; del?: string[] }[] = []): Promise<boolean> {
  const k = keyOf(c); const prev = state[c]; const m = new Map((prev as any[]).map(x => [x[k], x])); items.forEach(i => m.set(i[k], i)); (state as any)[c] = [...m.values()]; emit();
  try { await write([{ s: c, put: items }, ...extra]); return true; } catch (e) { (state as any)[c] = prev; emit(); fail(e); return false; }
}
export async function remove(c: Coll, ids: string[], extra: { s: StoreName; put?: unknown[]; del?: string[] }[] = []) {
  const k = keyOf(c); const prev = state[c]; const gone = new Set(ids); (state as any)[c] = (prev as any[]).filter(x => !gone.has(x[k])); emit();
  try { await write([{ s: c, del: ids }, ...extra]); return true; } catch (e) { (state as any)[c] = prev; emit(); fail(e); return false; }
}
export async function setKv(k: 'profile' | 'settings' | 'plan', v: any) { const prev = (state as any)[k]; (state as any)[k] = v; emit(); try { await write([{ s: 'kv', put: [{ k, v }] }]); return true; } catch (e) { (state as any)[k] = prev; emit(); fail(e); return false; } }
export const setSettings = (p: Partial<Settings>) => setKv('settings', { ...state.settings, ...p });
export const kvGet = async <T,>(k: string) => (await get<{ k: string; v: T }>('kv', k))?.v;
export const kvPut = (k: string, v: unknown) => write([{ s: 'kv', put: [{ k, v }] }]);
export const kvDel = (k: string) => write([{ s: 'kv', del: [k] }]);
export const route = async (id: string) => (await get<{ id: string; pts: TrackPoint[] }>('routes', id))?.pts;
export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2, 10));

export const pace = (): PaceModel => paceModel(state.profile!, paceBasis(state.activities, today()));
export const coachInput = (): CoachInput => ({ today: today(), profile: state.profile!, plan: state.plan!, activities: state.activities, checkins: state.checkins, pains: state.pains, stats: state.stats, races: state.races, blocks: state.blocks, pace: pace() });

/** Builds the future part of the plan again. Everything before today, and anything already done, is kept as it was. */
export function draftPlan(o: { profile?: Profile; races?: Race[]; blocks?: Block[]; resume?: number; hold?: number; fresh?: boolean; from?: string } = {}): Plan {
  const p = o.profile ?? state.profile!; const from = o.from ?? (p.startDate > today() ? p.startDate : today()); const old = state.plan;
  const st: FitnessState | undefined = o.fresh || !old ? undefined : fitnessNow({ today: today(), plan: old, activities: state.activities, profile: p });
  const model = paceModel(p, paceBasis(state.activities, today()));
  const next = generatePlan({ profile: p, races: o.races ?? state.races, blocks: o.blocks ?? state.blocks, pace: model, from, state: st, resume: o.resume, hold: o.hold });
  if (!old) return next;
  const kept = old.sessions.filter(s => s.date < from || s.status !== 'planned'); const doneRun = new Set(kept.filter(s => s.date >= from && s.status === 'done' && isRun(s.type)).map(s => s.date)); const ids = new Set(kept.map(s => s.id));
  const fresh = next.sessions.filter(s => !ids.has(s.id) && !(doneRun.has(s.date) && isRun(s.type)) && !(kept.some(k => k.date === s.date) && s.type === 'rest'));
  const pastWeeks = old.weeks.filter(w => w.start < next.startDate); const off = pastWeeks.length;
  const sessions = [...kept, ...fresh.map(s => ({ ...s, week: s.week + off }))].sort((a, b) => a.date.localeCompare(b.date));
  return { ...next, startDate: pastWeeks[0]?.start ?? next.startDate, weeks: [...pastWeeks, ...next.weeks].map((w, i) => (i === off ? tally({ ...w, index: i }, sessions) : { ...w, index: i })), sessions, milestones: [...old.milestones.filter(m => m.date < from && m.kind !== 'projected'), ...next.milestones] };
}
export async function rebuild(o: Parameters<typeof draftPlan>[0] = {}) { return setKv('plan', draftPlan(o)); }
export async function runOp(op: CoachOp) {
  const plan = state.plan!; const before = plan;
  if (op.kind === 'regenerate') await rebuild({ resume: op.resume }); else if (op.kind === 'repeat-week') await rebuild({ hold: 1 }); else if (op.kind === 'reassess' || op.kind === 'goal') return; else await setKv('plan', { ...plan, sessions: applyOp(op, plan) });
  toast('Plan updated', { undo: () => setKv('plan', before) });
}
export const patchSession = (id: string, p: Partial<PlannedSession>) => setKv('plan', { ...state.plan!, sessions: state.plan!.sessions.map(s => (s.id === id ? { ...s, ...p } : s)) });
export const replaceSession = (s: PlannedSession) => patchSession(s.id, s);

/** Find the planned session an activity belongs to: same day and kind first, then a neighbouring day for runs. */
export function matchSession(a: Pick<Activity, 'date' | 'type' | 'km' | 'sec'>, plan = state.plan, used = new Set<string>()): PlannedSession | undefined {
  if (!plan) return undefined; const kind = (t: SessionType) => (isRun(t) ? 'run' : t); const k = kind(a.type);
  const c = plan.sessions.filter(s => s.status !== 'done' && !used.has(s.id) && s.type !== 'rest' && kind(s.type) === k && Math.abs(diffDays(s.date, a.date)) <= (k === 'run' ? 1 : 0));
  const score = (s: PlannedSession) => Math.abs(diffDays(s.date, a.date)) * 10 + (a.km && s.km ? Math.abs(a.km - s.km) / s.km : Math.abs(a.sec / 60 - s.min) / Math.max(10, s.min));
  return c.sort((x, y) => score(x) - score(y)).find(s => score(s) < 11);
}
/** Saves an activity and keeps the linked planned session in step, in one transaction. */
export async function saveActivity(a: Activity, pts?: TrackPoint[]) {
  const plan = state.plan; let np = plan;
  if (plan) { const old = state.activities.find(x => x.id === a.id); np = { ...plan, sessions: plan.sessions.map(s => (s.id === a.sessionId ? { ...s, status: 'done' as const, activityId: a.id } : old?.sessionId === s.id && s.activityId === a.id ? { ...s, status: 'planned' as const, activityId: undefined } : s)) }; }
  if (pts) a.hasRoute = pts.length > 1;
  const okk = await save('activities', [a], [...(np !== plan ? [{ s: 'kv' as const, put: [{ k: 'plan', v: np }] }] : []), ...(pts && pts.length > 1 ? [{ s: 'routes' as const, put: [{ id: a.id, pts }] }] : [])]);
  if (okk && np) { state.plan = np; emit(); } return okk;
}
export async function deleteActivity(id: string) {
  const a = state.activities.find(x => x.id === id); if (!a) return; const pts = await route(id); const plan = state.plan; const np = plan && { ...plan, sessions: plan.sessions.map(s => (s.activityId === id ? { ...s, status: 'planned' as const, activityId: undefined } : s)) };
  if (await remove('activities', [id], [{ s: 'routes', del: [id] }, ...(np ? [{ s: 'kv' as const, put: [{ k: 'plan', v: np }] }] : [])])) { if (np) state.plan = np; emit(); toast('Workout deleted', { undo: () => saveActivity(a, pts) }); }
}
export const blankActivity = (o: Partial<Activity> = {}): Activity => { const now = new Date(); return { id: uid(), type: 'easy', start: now.toISOString(), tz: deviceTz(now), date: localDate(now), sec: 0, source: 'manual', ...o }; };

/** Adds or removes pauses and unavailable days, then re-lays the remaining plan. */
export async function saveBlock(b: Block) {
  const blocks = [...state.blocks.filter(x => x.id !== b.id), b]; if (!(await save('blocks', [b]))) return; if (b.kind === 'event' || !state.plan) return;
  const len = diffDays(b.from, b.to) + 1;
  if (b.kind === 'pause' && len >= 7) return void (await rebuildAfterPause(b, blocks));
  const S = state.plan.sessions.map(s => structuredClone(s)); const past = S.filter(s => s.date < today() || s.status !== 'planned'); const fut = S.filter(s => !past.includes(s)); applyBlocks(fut, [b], state.profile!); await setKv('plan', { ...state.plan, sessions: [...past, ...fut].sort((x, y) => x.date.localeCompare(y.date)) });
}
/** A pause of a week or more also needs a gentler return, so the weeks after it are generated again at reduced load. */
async function rebuildAfterPause(b: Block, blocks: Block[]) {
  const days = diffDays(b.from, b.to) + 1; const resume = days < 14 ? 0.8 : days < 28 ? 0.65 : 0.5; const after = addDays(b.to, 1); const old = state.plan!; const cur = old.weeks.find(w => w.start <= b.from && addDays(w.start, 6) >= b.from); const base = fitnessNow({ today: today(), plan: old, activities: state.activities, profile: state.profile! }) ?? (cur && cur.km ? { vol: cur.km, long: cur.longKm, rung: cur.phase === 'foundation' ? 0 : 99 } : undefined);
  if (after <= today()) return void (await rebuild({ blocks, resume }));
  const next = generatePlan({ profile: state.profile!, races: state.races, blocks, pace: pace(), from: after, state: cur?.phase === 'foundation' ? fitnessNow({ today: today(), plan: old, activities: state.activities, profile: state.profile! }) : base, resume });
  const keep = old.sessions.filter(s => s.date < after).map(s => structuredClone(s)); applyBlocks(keep.filter(s => s.status === 'planned' && s.date >= today()), blocks, state.profile!); const pw = old.weeks.filter(w => w.start < next.startDate);
  await setKv('plan', { ...next, startDate: old.startDate, weeks: [...pw, ...next.weeks].map((w, i) => ({ ...w, index: i })), sessions: [...keep, ...next.sessions.map(s => ({ ...s, week: s.week + pw.length }))], milestones: [...old.milestones.filter(m => m.date < after && m.kind !== 'projected'), ...next.milestones] });
}
export async function removeBlock(id: string) { if (await remove('blocks', [id])) if (state.plan) await rebuild(); }

export async function resetAll() { await destroy(); try { localStorage.clear(); } catch { /* blocked storage is already empty */ } location.hash = ''; location.reload(); }
export const shoeKm = (s: Shoe) => s.startKm + state.activities.filter(a => a.shoeId === s.id).reduce((x, a) => x + (a.km ?? 0), 0);
