/** Asks YouTube whether every instructional video is still public. Run it every few months: npm run videos:check
 *  It cannot confirm what a video shows. Watch any replacement before adding it to src/data/videos.ts. */
import { VIDEOS, watchUrl } from '../src/data/videos.ts';

let bad = 0, unknown = 0, ok = 0;
for (const [exercise, list] of Object.entries(VIDEOS)) for (const [id, channel, title] of list) {
  let state;
  try { state = (await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(watchUrl(id))}`, { signal: AbortSignal.timeout(15000) })).status; } catch (e) { state = e.cause?.code ?? e.name; }
  if (state === 200) ok++;
  else if ([400, 401, 403, 404].includes(state)) { bad++; console.log(`GONE     ${exercise}: ${channel}, "${title}" ${watchUrl(id)} (${state})`); }
  else { unknown++; console.log(`NO REPLY ${exercise}: ${watchUrl(id)} (${state})`); }
}
console.log(`\n${ok} available, ${bad} removed, private or not embeddable, ${unknown} could not be checked`);
process.exit(bad ? 1 : unknown ? 2 : 0);
