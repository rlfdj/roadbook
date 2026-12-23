import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { deflateRawSync } from 'node:zlib';
import { HealthParser, hDate } from '../src/io/health';
import { listZip, entryStream } from '../src/io/zip';
import { parseFile, parseFit, parseGpx, parseTable, parseJson, toGpx, csv } from '../src/io/formats';
import { toIcs } from '../src/io/ics';
import { Track, metres, summarise } from '../src/track/gps';
import { check, isLocked, lock, makeBackup, restore, unlock } from '../src/store/backup';
import { all, open, write } from '../src/store/db';
import { FROM, mkPlan, mkProfile } from './helpers';

const rec = (type: string, src: string, s: string, e: string, v: string, unit = 'count') => `<Record type="${type}" sourceName="${src}" sourceVersion="1" device="&lt;&lt;HKDevice: 0x1&gt;, name:x&gt;" unit="${unit}" creationDate="${s}" startDate="${s}" endDate="${e}" value="${v}"/>\n`;
const SC = 'HKQuantityTypeIdentifierStepCount'; const D = (h: string) => `2026-12-20 ${h} +0400`;
const XML = `<?xml version="1.0"?><!DOCTYPE HealthData [<!ELEMENT HealthData (x)>]><HealthData locale="en_AE">\n` +
  rec(SC, 'iPhone', D('07:00:00'), D('07:15:00'), '1000') + rec(SC, 'Test Apple Watch', D('07:00:00'), D('07:15:00'), '1100') + rec(SC, 'iPhone', D('12:00:00'), D('12:15:00'), '500') + rec(SC, 'iPhone', D('23:55:00'), '2026-12-21 00:05:00 +0400', '100') +
  [0, 1, 2, 3].map(i => rec('HKQuantityTypeIdentifierHeartRate', 'Watch', D(`06:0${i}:00`), D(`06:0${i}:00`), String(140 + i * 10), 'count/min')).join('') + rec('HKQuantityTypeIdentifierHeartRate', 'Watch', 'broken', 'x', '1') +
  `<Record type="HKCategoryTypeIdentifierSleepAnalysis" sourceName="Watch" startDate="2026-12-19 23:00:00 +0400" endDate="2026-12-20 02:00:00 +0400" value="HKCategoryValueSleepAnalysisAsleepCore"/><Record type="HKCategoryTypeIdentifierSleepAnalysis" sourceName="Watch" startDate="2026-12-20 01:00:00 +0400" endDate="2026-12-20 05:00:00 +0400" value="HKCategoryValueSleepAnalysisAsleepDeep"/><Record type="HKCategoryTypeIdentifierSleepAnalysis" sourceName="iPhone" startDate="2026-12-19 22:00:00 +0400" endDate="2026-12-20 06:00:00 +0400" value="HKCategoryValueSleepAnalysisInBed"/>` +
  `<Workout workoutActivityType="HKWorkoutActivityTypeRunning" duration="30" durationUnit="min" sourceName="Test Apple Watch" device="Apple Watch" startDate="${D('06:00:00')}" endDate="${D('06:30:00')}"><MetadataEntry key="HKIndoorWorkout" value="0"/><MetadataEntry key="HKElevationAscended" value="1250 cm"/><WorkoutStatistics type="HKQuantityTypeIdentifierDistanceWalkingRunning" sum="5.02" unit="km"/><WorkoutStatistics type="${SC}" sum="4900" unit="count"/><WorkoutRoute sourceName="W"><FileReference path="/workout-routes/route_1.gpx"/></WorkoutRoute></Workout>` +
  `<Workout workoutActivityType="HKWorkoutActivityTypeRunning" duration="29.5" durationUnit="min" totalDistance="3.1" totalDistanceUnit="mi" sourceName="Strava" startDate="${D('06:00:20')}" endDate="${D('06:29:50')}"/>` +
  `<Workout workoutActivityType="HKWorkoutActivityTypeCycling" duration="40" durationUnit="min" sourceName="Watch" startDate="${D('17:00:00')}" endDate="${D('17:40:00')}"/></HealthData>`;
const zip = (files: [string, string][]) => { const parts: Buffer[] = [], cd: Buffer[] = []; let off = 0; for (const [n, t] of files) { const c = deflateRawSync(Buffer.from(t)); const nb = Buffer.from(n); const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(8, 8); h.writeUInt32LE(c.length, 18); h.writeUInt32LE(Buffer.byteLength(t), 22); h.writeUInt16LE(nb.length, 26); const d = Buffer.alloc(46); d.writeUInt32LE(0x02014b50, 0); d.writeUInt16LE(8, 10); d.writeUInt32LE(c.length, 20); d.writeUInt32LE(Buffer.byteLength(t), 24); d.writeUInt16LE(nb.length, 28); d.writeUInt32LE(off, 42); parts.push(h, nb, c); cd.push(d, nb); off += 30 + nb.length + c.length; } const cb = Buffer.concat(cd); const e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(files.length, 10); e.writeUInt32LE(cb.length, 12); e.writeUInt32LE(off, 16); return new Blob([Buffer.concat([...parts, cb, e])]); };
const parseHealth = (x: string, size = 977) => { const p = new HealthParser(); for (let i = 0; i < x.length; i += size) p.feed(x.slice(i, i + size)); return p.finish(); };

describe('Apple Health', () => {
  const r = parseHealth(XML);
  it('takes the larger source per slot instead of adding phone and watch', () => { expect(r.days.find(d => d.date === '2026-12-20')!.steps).toBe(1100 + 500 + 50); expect(r.days.find(d => d.date === '2026-12-21')!.steps).toBe(50); });
  it('merges duplicate workouts and prefers the watch', () => { const run = r.workouts.filter(w => w.type === 'easy'); expect(run).toHaveLength(1); expect(run[0].source).toMatch(/Watch/); expect(run[0].km).toBe(5.02); expect(r.duplicates).toBe(1); expect(run[0].elev).toBe(13); expect(run[0].route).toMatch(/route_1/); });
  it('fills heart rate from samples and counts bad records', () => { const run = r.workouts[0]; expect(run.avgHr).toBe(155); expect(run.maxHr).toBe(170); expect(r.bad).toBe(1); });
  it('merges overlapping sleep and ignores time in bed', () => expect(r.days.find(d => d.date === '2026-12-20')!.sleepMin).toBe(360));
  it('maps other sports to cross-training', () => expect(r.workouts.find(w => w.activity === 'Cycling')!.type).toBe('cross'));
  it('gives the same result for any chunk size', () => { for (const s of [1, 13, 4096]) expect(parseHealth(XML, s)).toEqual(r); });
  it('reads offsets', () => { expect(hDate('2026-12-20 06:00:00 +0400')).toEqual({ t: Date.UTC(2026, 11, 20, 2), tz: 240 }); expect(hDate('2026-12-20 06:00:00 -0530')!.tz).toBe(-330); });
  it('unzips the export', async () => { const z = zip([['apple_health_export/export_cda.xml', 'no'], ['apple_health_export/export.xml', XML]]); const es = await listZip(z); expect(es.map(e => e.name)).toHaveLength(2); expect(await new Response(await entryStream(z, es[1])).text()).toBe(XML); });
  it('handles 60 MB quickly', () => { const p = new HealthParser(); const b = rec(SC, 'iPhone', D('07:00:00'), D('07:15:00'), '10').repeat(4000); const t = Date.now(); for (let i = 0; i < 60; i++) p.feed(b); p.finish(); expect(Date.now() - t).toBeLessThan(15000); }, 20000);
});

const line = (n: number, stepM = 3, noise = 0) => Array.from({ length: n }, (_, i) => ({ t: 1e12 + i * 1000, lat: 25.2 + (i * stepM) / 111195 + (noise ? Math.sin(i * 7.3) * noise / 111195 : 0), lon: 55.27 + (noise ? Math.cos(i * 3.1) * noise / 100600 : 0), acc: 6 }));
describe('GPS track', () => {
  const run = (f: { t: number; lat: number; lon: number; acc: number }[], tr = new Track()) => { f.forEach(x => tr.add(x, x.t - 1e12)); return tr; };
  it('measures a straight line within 1%', () => { const t = run(line(1001)); expect(Math.abs(t.s.m - 3000)).toBeLessThan(30); expect(t.s.splits.length).toBeGreaterThanOrEqual(2); expect(Math.abs(t.s.splits[0].sec - 333)).toBeLessThan(5); });
  it('stays within 4% with realistic noise', () => { const t = run(line(1001, 3, 3)); expect(Math.abs(t.s.m - 3000) / 3000).toBeLessThan(0.04); });
  it('adds almost nothing while standing still', () => { const t = run(line(600, 0, 3)); expect(t.s.m).toBeLessThan(40); });
  it('rejects teleports and poor accuracy', () => { const f = line(200); f[100] = { ...f[100], lat: 26 }; f[120] = { ...f[120], acc: 120 }; const t = run(f); expect(Math.abs(t.s.m - 597)).toBeLessThan(15); expect(t.s.rejected).toBe(2); });
  it('bridges a short tunnel and reports it, but not a long impossible gap', () => { const f = line(300); const t = run([...f.slice(0, 100), ...f.slice(160)]); expect(Math.abs(t.s.m - 897)).toBeLessThan(15); expect(t.s.bridgedM).toBeGreaterThan(150); const far = line(100).map(x => ({ ...x, t: x.t + 1e6, lat: x.lat + 0.5 })); const t2 = run([...line(100), ...far]); expect(t2.s.m).toBeLessThan(620); });
  it('does not count distance covered while paused', () => { const tr = new Track(); const f = line(300); f.slice(0, 100).forEach(x => tr.add(x, x.t)); tr.pause(f[100].t); f.slice(100, 200).forEach(x => tr.add(x, x.t)); tr.resume(); f.slice(200).forEach(x => tr.add(x, x.t)); expect(Math.abs(tr.s.m - 594)).toBeLessThan(15); });
  it('continues after an interruption from saved state', () => { const f = line(200); const a = run(f.slice(0, 100)); const b = new Track(1, JSON.parse(JSON.stringify(a.s))); f.slice(110).forEach(x => b.add(x, x.t - 1e12)); expect(Math.abs(b.s.m - 597)).toBeLessThan(15); });
  it('haversine', () => expect(Math.abs(metres({ lat: 25, lon: 55 }, { lat: 26, lon: 55 }) - 111195)).toBeLessThan(5));
});
describe('file formats', () => {
  const pts = line(400).map((p, i) => ({ t: p.t, lat: p.lat, lon: p.lon, ele: 5 + i / 20, hr: 150 }));
  it('GPX round trip', async () => { const x = toGpx({ id: '1', type: 'easy', start: new Date(1e12).toISOString(), tz: 240, date: '2001-09-09', sec: 399, source: 'gps' }, pts); expect(parseGpx(x)).toHaveLength(400); const p = await parseFile(new File([x], 'run.gpx')); expect(Math.abs(p.activities[0].a.km! - 1.197)).toBeLessThan(0.01); expect(p.activities[0].a.avgHr).toBe(150); expect(summarise(pts).gain).toBeGreaterThan(8); });
  it('TCX', async () => { const x = `<TrainingCenterDatabase><Activities><Activity Sport="Running"><Id>2026-12-20T02:00:00Z</Id><Lap StartTime="x"><TotalTimeSeconds>1800</TotalTimeSeconds><DistanceMeters>5000</DistanceMeters><Calories>300</Calories><Track><Trackpoint><Time>2026-12-20T02:00:00Z</Time><HeartRateBpm><Value>150</Value></HeartRateBpm></Trackpoint></Track></Lap></Activity></Activities></TrainingCenterDatabase>`; const p = await parseFile(new File([x], 'a.tcx')); expect(p.activities[0].a).toMatchObject({ sec: 1800, km: 5, avgHr: 150, type: 'easy' }); });
  it('FIT session message', () => { const b = new DataView(new ArrayBuffer(100)); let o = 14; const u8 = (x: number) => b.setUint8(o++, x), u16 = (x: number) => { b.setUint16(o, x, true); o += 2; }, u32 = (x: number) => { b.setUint32(o, x, true); o += 4; }; u8(0x40); u8(0); u8(0); u16(18); u8(6); for (const f of [[253, 4, 0x86], [2, 4, 0x86], [5, 1, 0], [7, 4, 0x86], [9, 4, 0x86], [16, 1, 2]]) f.forEach(u8); u8(0); const t = Date.UTC(2026, 11, 20, 2) / 1000 - 631065600; u32(t + 1800); u32(t); u8(1); u32(1800000); u32(502000); u8(151); b.setUint8(0, 14); b.setUint32(4, o - 14, true); '.FIT'.split('').forEach((c, i) => b.setUint8(8 + i, c.charCodeAt(0))); const p = parseFit(b.buffer.slice(0, o)); expect(p.activities[0].a).toMatchObject({ sec: 1800, km: 5.02, avgHr: 151, type: 'easy', start: '2026-12-20T02:00:00.000Z' }); expect(() => parseFit(new ArrayBuffer(20))).toThrow(); });
  it('CSV of workouts, bare step lines and bad rows', () => { const p = parseTable('Date,Type,Distance km,Duration,Avg HR,Notes\n2026-12-20,Run,5.0,28:30,150,"Felt good, easy"\nnonsense,Run,1,10,,\n'); expect(p.activities[0].a).toMatchObject({ km: 5, sec: 1710, notes: 'Felt good, easy' }); expect(p.problems).toHaveLength(1); expect(parseTable('2026-12-20,8421\n21/12/2026,"9,000"').stats.map(s => s.steps)).toEqual([8421, 9000]); expect(() => parseTable('a,b\n1,2')).toThrow(/date/); });
  it('Shortcut JSON', () => { const p = parseJson({ steps: [{ date: '2026-12-20', steps: '8,421' }, { date: 'x', steps: 1 }], sleep: [{ date: '2026-12-20', hours: 7.5 }], workouts: [{ start: '2026-12-20T06:00:00+04:00', type: 'Running', minutes: 30, km: 5 }] }); expect(p.stats[0]).toMatchObject({ steps: 8421, sleepMin: 450 }); expect(p.activities).toHaveLength(1); expect(p.problems).toHaveLength(1); });
  it('CSV output neutralises formulas', () => expect(csv(['a'], [['=1+1'], ['-5'], ['x,y']])).toContain("'=1+1\r\n-5\r\n\"x,y\""));
  it('calendar export is valid and stable', () => { const ss = mkPlan(mkProfile('building')).sessions.slice(0, 14); const x = toIcs(ss, { time: '05:30', alarmMin: 60, optional: false }); expect(x).toContain('UID:' + ss.find(s => s.type !== 'rest' && !s.optional)!.id); expect(x.match(/BEGIN:VEVENT/g)!.length).toBe(ss.filter(s => s.type !== 'rest' && !s.optional).length); expect(x).toContain('T053000'); expect(x.split('\r\n').every(l => new TextEncoder().encode(l).length <= 75)).toBe(true); expect(x).toContain('TRIGGER:-PT60M'); });
});
describe('storage and backup', () => {
  it('round-trips a full backup, encrypted and plain', async () => {
    await open(); const a = { id: 'a1', type: 'easy', start: '2026-12-20T02:00:00.000Z', tz: 240, date: '2026-12-20', sec: 1800, km: 5, source: 'manual' };
    await write([{ s: 'activities', put: [a] }, { s: 'routes', put: [{ id: 'a1', pts: line(5) }] }, { s: 'kv', put: [{ k: 'settings', v: { units: 'km' } }, { k: 'session', v: 1 }] }]);
    const b = await makeBackup(); expect(b.data.kv).toHaveLength(1); const enc = await lock(b, 'correct horse'); expect(isLocked(enc)).toBe(true); expect(JSON.stringify(enc)).not.toContain('activities'); await expect(unlock(enc, 'wrong')).rejects.toThrow(/password/); const dec = await unlock(enc, 'correct horse'); expect(dec).toEqual(b);
    await write([{ s: 'activities', clear: true }, { s: 'routes', clear: true }]); const c = check(JSON.parse(JSON.stringify(dec))); expect(c.counts[0]).toEqual({ label: 'Workouts', n: 1 }); await restore(c.backup, 'replace'); expect(await all('activities')).toEqual([a]); expect(((await all('routes'))[0] as any).pts).toHaveLength(5);
    await write([{ s: 'activities', put: [{ ...a, km: 6 }] }]); await restore(c.backup, 'merge'); expect(((await all('activities'))[0] as any).km).toBe(6);
  }, 20000);
  it('rejects foreign files and drops malformed records', () => { expect(() => check({})).toThrow(/not a Roadbook/); expect(() => check({ app: 'roadbook', format: 99, data: {} })).toThrow(/newer/); expect(check({ app: 'roadbook', format: 1, data: { activities: [{ id: 'x' }, null], stats: [{ id: 'd', date: '2026-01-01', steps: 5 }] } })).toMatchObject({ dropped: 2 }); });
  it('plan start date is stored as text', () => expect(mkPlan(mkProfile('building')).startDate).toBe(FROM));
});
