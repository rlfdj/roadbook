import { serve, launch, PHONE, setup } from './lib.mjs'; import { mkdirSync } from 'node:fs';
const out = process.argv[2] ?? '/tmp/shots'; mkdirSync(out, { recursive: true }); const s = await serve(4181); const b = await launch(); const errs = [];
const c = await b.newContext({ ...PHONE, permissions: ['geolocation'], geolocation: { latitude: 25.2, longitude: 55.27, accuracy: 6 } }); const p = await c.newPage(); p.on('pageerror', e => errs.push('page: ' + e.message)); p.on('console', m => m.type() === 'error' && errs.push('console: ' + m.text()));
const shot = async (n, full = false) => { await p.waitForTimeout(250); await p.screenshot({ path: `${out}/${n}.png`, fullPage: full, scale: 'css' }); };
await p.goto(s.url); await shot('welcome'); await setup(p, process.argv[3] ?? 'established', { shot: n => shot(n, true) }); await shot('today', true);
for (const [n, h, f] of [['plan', '#/plan', 1], ['month', '#/plan/month', 1], ['year', '#/plan/year', 1], ['progress-empty', '#/progress', 0], ['learn', '#/learn', 0], ['exercise', '#/learn/exercise/rdl', 1], ['checkin', '#/checkin', 1], ['more', '#/more', 0], ['workout', '#/learn/workout/tempo', 0], ['race-new', '#/race/new', 0], ['data', '#/data', 1], ['record', '#/record', 0]]) { await p.goto(s.url + h); await shot(n, !!f); }
console.log(errs.join('\n') || 'no errors'); await b.close(); s.close();
