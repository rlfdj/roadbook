/** GPS track building: noise filtering, gap handling, distance, splits and elevation. No browser calls here, so all of it is testable. */
import type { Split, TrackPoint } from '../engine/types';

const R = 6371008.8, rad = Math.PI / 180;
export function metres(a: { lat: number; lon: number }, b: { lat: number; lon: number }) { const dLat = (b.lat - a.lat) * rad, dLon = (b.lon - a.lon) * rad; const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2; return 2 * R * Math.asin(Math.min(1, Math.sqrt(h))); }
export interface Fix { t: number; lat: number; lon: number; acc: number; ele?: number | null; eleAcc?: number | null }
export const MAX_ACC = 35, MAX_SPEED = 9, GAP_S = 15, BRIDGE_S = 180, BRIDGE_SPEED = 6;

export interface TrackState { pts: TrackPoint[]; m: number; movingMs: number; bridgedM: number; splits: Split[]; laps: { km: number; sec: number }[]; gain: number; rejected: number; lastFixT?: number; lastAcc?: number; eleOk: boolean }
export class Track {
  s: TrackState; private v = 0; private lat = 0; private lon = 0; private vt = 0; private anchor?: TrackPoint; private jump: Fix[] = []; private ele?: number; private eleRef?: number; private win: { t: number; m: number }[] = [];
  private splitStart = { m: 0, ms: 0 }; private lapStart = { m: 0, ms: 0 }; private pausedAt?: number; private breakNext = false;
  /** splitKm: 1 for kilometres, 1.609344 for miles. activeMs: running clock without pauses, supplied by the session. */
  constructor(public splitKm = 1, saved?: TrackState) { this.s = saved ?? { pts: [], m: 0, movingMs: 0, bridgedM: 0, splits: [], laps: [], gain: 0, rejected: 0, eleOk: false }; if (saved) { const p = saved.pts[saved.pts.length - 1]; if (p) { this.anchor = p; this.breakNext = false; } const done = saved.splits.reduce((a, x) => a + x.km * 1000, 0); this.splitStart = { m: done, ms: saved.splits.reduce((a, x) => a + x.sec * 1000, 0) }; this.lapStart = { m: saved.laps.reduce((a, x) => a + x.km * 1000, 0), ms: saved.laps.reduce((a, x) => a + x.sec * 1000, 0) }; } }
  pause(t: number) { this.pausedAt = t; } resume() { this.pausedAt = undefined; this.breakNext = true; this.win = []; }
  /** Returns the completed splits this fix produced. */
  add(f: Fix, activeMs: number): Split[] {
    const s = this.s; s.lastFixT = f.t; s.lastAcc = f.acc; if (this.pausedAt !== undefined) return [];
    if (!Number.isFinite(f.lat) || !Number.isFinite(f.lon) || Math.abs(f.lat) > 90 || Math.abs(f.lon) > 180 || (f.lat === 0 && f.lon === 0) || !(f.acc > 0) || f.acc > MAX_ACC) { s.rejected++; return []; }
    const a = this.anchor; if (a && f.t <= a.t) return [];
    if (!a || !this.vt) { const dt0 = a ? (f.t - a.t) / 1000 : 0; if (a && !this.breakNext) return this.gap(f, a, dt0, activeMs); this.seed(f); this.anchor = this.push(f, !!a); return []; }
    if (this.breakNext) { this.breakNext = false; this.seed(f); this.anchor = this.push(f, true); return []; }
    const since = (f.t - this.vt) / 1000; const sinceA = (f.t - a.t) / 1000;
    if (since > GAP_S) return this.gap(f, a, sinceA, activeMs);
    const d = metres({ lat: this.lat, lon: this.lon }, f);
    if (d / Math.max(since, 0.5) > MAX_SPEED && d > f.acc) { // implausible jump: accept only when several fixes agree
      this.jump.push(f); s.rejected++; if (this.jump.length >= 4 && this.jump.every((x, i, j) => !i || metres(j[i - 1], x) / Math.max(1, (x.t - j[i - 1].t) / 1000) < MAX_SPEED)) { this.jump = []; this.seed(f); this.anchor = this.push(f, true); } return [];
    }
    this.jump = [];
    // Kalman filter with the reported accuracy as measurement noise and 3 m/s of process noise
    this.v += since * 9; const k = this.v / (this.v + f.acc * f.acc); this.lat += k * (f.lat - this.lat); this.lon += k * (f.lon - this.lon); this.v *= 1 - k; this.vt = f.t; this.elev(f);
    const p = { lat: this.lat, lon: this.lon }; const step = metres(a, p); if (step < Math.min(8, Math.max(3, f.acc * 0.35))) return []; // still inside the noise
    const speed = step / Math.max(0.5, sinceA); if (speed >= 0.5) s.movingMs += f.t - a.t; else if (step / 0.5 > 0) s.movingMs += Math.min(f.t - a.t, (step / 1.2) * 1000);
    this.anchor = this.push({ ...f, ...p }, false); return this.advance(step, activeMs, f.t);
  }
  private seed(f: Fix) { this.lat = f.lat; this.lon = f.lon; this.v = f.acc * f.acc; this.vt = f.t; this.elev(f); }
  private push(f: Fix, gap: boolean): TrackPoint { const p: TrackPoint = { t: f.t, lat: +f.lat.toFixed(6), lon: +f.lon.toFixed(6), acc: Math.round(f.acc) }; if (this.ele !== undefined) p.ele = Math.round(this.ele * 10) / 10; if (gap) p.gap = true; this.s.pts.push(p); return p; }
  /** Signal loss: join with a straight line only if short and plausible, and record how much was bridged. */
  private gap(f: Fix, a: TrackPoint, dt: number, ms: number): Split[] { const d = metres(a, f); this.seed(f); this.anchor = this.push(f, true); if (dt <= BRIDGE_S && d / Math.max(1, dt) <= BRIDGE_SPEED && d > 10) { this.s.bridgedM += d; this.s.movingMs += dt * 1000; return this.advance(d, ms, f.t); } return []; }
  private elev(f: Fix) { if (f.ele === null || f.ele === undefined || !f.eleAcc || f.eleAcc > 12) return; this.ele = this.ele === undefined ? f.ele : this.ele + 0.15 * (f.ele - this.ele); this.s.eleOk = true; if (this.eleRef === undefined) this.eleRef = this.ele; else if (this.ele - this.eleRef > 3) { this.s.gain += this.ele - this.eleRef; this.eleRef = this.ele; } else if (this.eleRef - this.ele > 3) this.eleRef = this.ele; }
  private advance(d: number, ms: number, t: number): Split[] { const s = this.s; s.m += d; this.win.push({ t, m: s.m }); while (this.win.length > 2 && t - this.win[0].t > 25000) this.win.shift(); const out: Split[] = []; const L = this.splitKm * 1000;
    while (s.m - this.splitStart.m >= L) { const cross = this.splitStart.m + L; const fr = d ? (s.m - cross) / d : 0; const prevMs = this.prevMs ?? ms; const at = ms - fr * Math.max(0, ms - prevMs); const sp = { km: this.splitKm, sec: (at - this.splitStart.ms) / 1000 }; s.splits.push(sp); out.push(sp); this.splitStart = { m: cross, ms: at }; }
    this.prevMs = ms; return out; }
  private prevMs?: number;
  lap(ms: number) { const l = { km: (this.s.m - this.lapStart.m) / 1000, sec: (ms - this.lapStart.ms) / 1000 }; this.s.laps.push(l); this.lapStart = { m: this.s.m, ms }; return l; }
  /** Seconds per km over the last 25 seconds, or undefined when there is not enough recent movement. */
  currentPace(now: number) { const w = this.win; if (w.length < 2 || now - w[w.length - 1].t > 12000) return undefined; const d = w[w.length - 1].m - w[0].m, t = (w[w.length - 1].t - w[0].t) / 1000; return d > 12 && t > 4 ? (t / d) * 1000 : undefined; }
}
/** Distance, moving time, splits and climb for an imported track. Imported points are already filtered by the recording device. */
export function summarise(pts: TrackPoint[], splitKm = 1) {
  let m = 0, moving = 0, gain = 0, ref: number | undefined, e: number | undefined, sStart = { m: 0, t: pts[0]?.t ?? 0 }; const splits: Split[] = [];
  for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i]; const d = metres(a, b), dt = (b.t - a.t) / 1000; if (dt <= 0 || b.gap && dt > BRIDGE_S || d / dt > 12) continue; m += d; if (d / dt >= 0.5 && dt < 60) moving += dt; if (b.ele !== undefined) { e = e === undefined ? b.ele : e + 0.3 * (b.ele - e); if (ref === undefined) ref = e; else if (e - ref > 3) { gain += e - ref; ref = e; } else if (ref - e > 3) ref = e; } while (m - sStart.m >= splitKm * 1000) { const fr = d ? (m - sStart.m - splitKm * 1000) / d : 0; const at = b.t - fr * dt * 1000; splits.push({ km: splitKm, sec: (at - sStart.t) / 1000 }); sStart = { m: sStart.m + splitKm * 1000, t: at }; } }
  const hr = pts.map(p => p.hr).filter((x): x is number => !!x); return { km: m / 1000, movingSec: Math.round(moving), sec: pts.length > 1 ? Math.round((pts[pts.length - 1].t - pts[0].t) / 1000) : 0, gain: ref === undefined ? undefined : Math.round(gain), splits, avgHr: hr.length ? Math.round(hr.reduce((a, b) => a + b, 0) / hr.length) : undefined, maxHr: hr.length ? Math.max(...hr) : undefined };
}
/** Drop points that add nothing to the drawn line (Douglas–Peucker, tolerance in metres). */
export function simplify(p: TrackPoint[], tol = 4): TrackPoint[] { if (p.length < 3) return p; const keep = new Uint8Array(p.length); keep[0] = keep[p.length - 1] = 1; const st: [number, number][] = [[0, p.length - 1]]; const kx = Math.cos(p[0].lat * rad) * 111320, ky = 110540; while (st.length) { const [a, b] = st.pop()!; const ax = p[a].lon * kx, ay = p[a].lat * ky, dx = p[b].lon * kx - ax, dy = p[b].lat * ky - ay, L = Math.hypot(dx, dy) || 1e-9; let mx = 0, mi = 0; for (let i = a + 1; i < b; i++) { const x = p[i].lon * kx - ax, y = p[i].lat * ky - ay; const t = Math.max(0, Math.min(1, (x * dx + y * dy) / (L * L))); const d = Math.hypot(x - t * dx, y - t * dy); if (p[i].gap) keep[i] = 1; if (d > mx) { mx = d; mi = i; } } if (mx > tol) { keep[mi] = 1; st.push([a, mi], [mi, b]); } } return p.filter((_, i) => keep[i]); }
