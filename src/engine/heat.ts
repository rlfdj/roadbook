/** Heat stress, air quality and UV. Heat index: NWS / Rothfusz regression. */
export function heatIndexC(tC: number, rh: number): number {
  const T = tC * 9 / 5 + 32; let hi = 0.5 * (T + 61 + (T - 68) * 1.2 + rh * 0.094); hi = (hi + T) / 2;
  if (hi >= 80) {
    hi = -42.379 + 2.04901523 * T + 10.14333127 * rh - 0.22475541 * T * rh - 0.00683783 * T * T - 0.05481717 * rh * rh + 0.00122874 * T * T * rh + 0.00085282 * T * rh * rh - 0.00000199 * T * T * rh * rh;
    if (rh < 13 && T >= 80 && T <= 112) hi -= ((13 - rh) / 4) * Math.sqrt((17 - Math.abs(T - 95)) / 17);
    if (rh > 85 && T >= 80 && T <= 87) hi += ((rh - 85) / 10) * ((87 - T) / 5);
  }
  return (hi - 32) * 5 / 9;
}
export interface Conditions { tempC: number; rh: number; uv?: number; aqi?: number; wind?: number; sun?: boolean }
export type Band = 'good' | 'care' | 'hard' | 'avoid';
export interface HeatAdvice { band: Band; hi: number; title: string; reasons: string[]; actions: string[]; paceAdd: [number, number] }
/** Direct sun can raise the heat index by up to about 8 °C (NWS). Half of that is added when the sun is up and UV is 3 or more. */
export function assessConditions(c: Conditions): HeatAdvice {
  const hi = heatIndexC(c.tempC, c.rh); const felt = hi + (c.sun && (c.uv ?? 5) >= 3 ? 4 : 0); const reasons: string[] = []; const actions: string[] = []; let b = 0; let pace: [number, number] = [0, 0];
  const up = (n: number) => { b = Math.max(b, n); };
  if (felt >= 41) { up(3); reasons.push(`Heat index ${Math.round(hi)} °C${felt > hi ? ' in the shade, higher in the sun' : ''}. Cooling by sweat barely works at this level.`); actions.push('Run indoors, or postpone.'); }
  else if (felt >= 32) { up(2); pace = [20, 45]; reasons.push(`Heat index ${Math.round(hi)} °C${felt > hi ? ' in the shade, higher in the sun' : ''}. Heat exhaustion becomes possible with longer efforts.`); actions.push('Easy effort only, and shorten long runs by a quarter or more.', 'Carry water, stay close to home or shade, and stop if you feel dizzy or chilled.'); }
  else if (felt >= 27) { up(1); pace = [10, 20]; reasons.push(`Heat index ${Math.round(hi)} °C. Warm enough to raise your heart rate.`); actions.push('Run by effort and expect a slower pace.', 'Drink to thirst.'); }
  if (c.aqi !== undefined) { if (c.aqi > 200) { up(3); reasons.push(`Air quality index ${Math.round(c.aqi)}, very unhealthy.`); actions.push('Train indoors with the windows closed.'); } else if (c.aqi > 150) { up(3); reasons.push(`Air quality index ${Math.round(c.aqi)}, unhealthy.`); actions.push('Move the session indoors.'); } else if (c.aqi > 100) { up(2); reasons.push(`Air quality index ${Math.round(c.aqi)}, unhealthy for sensitive people.`); actions.push('Keep it short and easy. Choose indoors if you have asthma, or notice coughing.'); } }
  if (c.uv !== undefined && c.uv >= 8 && c.sun) { up(1); reasons.push(`UV index ${Math.round(c.uv)}, very high.`); actions.push('Cap, sunglasses and sunscreen, or wait until later.'); }
  if (c.tempC < 5) { up(1); reasons.push('Cold air. Warm up for longer.'); }
  const band = (['good', 'care', 'hard', 'avoid'] as const)[b];
  return { band, hi, paceAdd: pace, reasons: reasons.length ? reasons : [`Heat index ${Math.round(hi)} °C, with no heat, UV or air-quality warnings.`], actions: actions.length ? actions : ['No changes needed for the weather.'], title: { good: 'Good conditions', care: 'Run with care', hard: 'Reduce the session', avoid: 'Not outdoors' }[band] };
}
export interface Hour extends Conditions { time: string }
/** Best run of consecutive hours for a session, preferring lower heat, then cleaner air. */
export function bestWindow(hours: Hour[], needMin: number, earliest = 4, latest = 22): { from: Hour; to: Hour; advice: HeatAdvice } | undefined {
  const n = Math.max(1, Math.ceil(needMin / 60)); let best: { i: number; s: number } | undefined; const bandV = { good: 0, care: 10, hard: 25, avoid: 60 };
  for (let i = 0; i + n <= hours.length; i++) { const h = hours.slice(i, i + n); const hr = Number(h[0].time.slice(11, 13)); if (hr < earliest || hr + n > latest + 1) continue; const s = h.reduce((a, x) => { const v = assessConditions(x); return a + bandV[v.band] + Math.max(0, v.hi - 15) + (x.aqi ?? 50) / 25; }, 0); if (!best || s < best.s - 0.01) best = { i, s }; }
  if (!best) return undefined; const h = hours.slice(best.i, best.i + n); const worst = h.map(assessConditions).sort((a, b) => bandV[b.band] - bandV[a.band])[0]; return { from: h[0], to: h[n - 1], advice: worst };
}
