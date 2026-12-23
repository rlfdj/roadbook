/** Writes the reference table in docs/VIDEOS.md from src/data/videos.ts: npm run videos:doc */
import { readFileSync, writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
// The source uses extensionless imports, as bundlers expect.
registerHooks({ resolve: (s, c, next) => { try { return next(s, c); } catch (e) { if (s.startsWith('.')) return next(`${s}.ts`, c); throw e; } } });
const { VIDEOS, watchUrl } = await import('../src/data/videos.ts');
const { EXERCISES } = await import('../src/data/exercises.ts');
const all = Object.values(EXERCISES); const name = new Map(all.map(e => [e.id, e.name]));
const mmss = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; const esc = s => s.replaceAll('|', '\\|');
const rows = Object.entries(VIDEOS).flatMap(([k, v]) => v.map(([id, ch, t, sec], i) => `| ${i ? '' : name.get(k) ?? `Running guide: ${k}`} | ${i ? 'Alternative' : 'Main'} | [${esc(t)}](${watchUrl(id)}) | ${esc(ch)} | ${mmss(sec)} |`));
const missing = all.filter(e => !VIDEOS[e.id]?.length).map(e => e.id); if (missing.length) { console.error('No video:', missing); process.exit(1); }
const f = new URL('../docs/VIDEOS.md', import.meta.url); const s = readFileSync(f, 'utf8'); const mark = '<!-- table -->';
writeFileSync(f, `${s.slice(0, s.indexOf(mark) + mark.length)}\n\n| Exercise | Use | Video | Channel | Length |\n|---|---|---|---|---|\n${rows.join('\n')}\n`);
console.log(`${all.length} exercises, ${rows.length} videos`);
