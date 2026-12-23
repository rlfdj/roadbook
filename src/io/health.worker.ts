import { HealthParser } from './health';
import { entryStream, listZip, type Entry } from './zip';
/** Runs off the main thread so the app stays responsive while a large export is read. */
let file: Blob | undefined; let routes = new Map<string, Entry>();
const post = (m: unknown) => (self as unknown as Worker).postMessage(m);
self.onmessage = async (ev: MessageEvent) => {
  const m = ev.data; try {
    if (m.kind === 'parse') { file = m.file as File; routes = new Map(); let stream: ReadableStream<Uint8Array>, size: number; const zip = /\.zip$/i.test((file as File).name) || (new DataView(await file.slice(0, 4).arrayBuffer()).getUint32(0, true) === 0x04034b50);
      if (zip) { const es = await listZip(file); es.filter(e => /\.gpx$/i.test(e.name)).forEach(e => routes.set(e.name.split('/').pop()!, e)); const x = es.filter(e => /\.xml$/i.test(e.name) && !/_cda/i.test(e.name)).sort((a, b) => b.size - a.size)[0]; if (!x) throw new Error('No Health data found in this ZIP. Export it again from the Health app.'); stream = await entryStream(file, x); size = x.size; } else { stream = file.stream() as any; size = file.size; }
      const p = new HealthParser(m.since); const td = new TextDecoder(); const r = stream.getReader(); let read = 0, last = 0, head = ''; for (;;) { const { done, value } = await r.read(); if (done) break; read += value.length; const t = td.decode(value, { stream: true }); if (head.length < 4000) { head += t; if (head.length >= 4000 && !/HealthData|<Record|<!DOCTYPE/.test(head)) throw new Error('This file is not an Apple Health export.'); } p.feed(t); if (read - last > 4_000_000) { last = read; post({ kind: 'progress', share: size ? Math.min(1, read / size) : 0 }); } }
      post({ kind: 'result', result: p.finish() }); }
    if (m.kind === 'routes') { const out: Record<string, string> = {}; for (const n of m.names as string[]) { const e = routes.get(n.split('/').pop()!); if (e && file && e.size < 60_000_000) out[n] = await new Response(await entryStream(file, e)).text(); } post({ kind: 'routes', out }); }
  } catch (e) { post({ kind: 'error', message: (e as Error)?.message ?? 'The file could not be read.' }); }
};
