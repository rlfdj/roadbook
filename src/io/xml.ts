export const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
export const unesc = (s: string) => (s.includes('&') ? s.replace(/&(#x?[\da-f]+|\w+);/gi, (m, e) => (e[0] === '#' ? String.fromCodePoint(e[1] === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1))) : ENT[e] ?? m)) : s);
export function attrs(tag: string): Record<string, string> { const o: Record<string, string> = {}; const re = /([\w:]+)="([^"]*)"/g; let m; while ((m = re.exec(tag))) o[m[1]] = unesc(m[2]); return o; }
/** Text of the first <tag> inside a fragment, namespace prefixes ignored. */
export const inner = (s: string, tag: string) => { const m = new RegExp(`<(?:\\w+:)?${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:\\w+:)?${tag}>`).exec(s); return m ? unesc(m[1].trim()) : undefined; };
export function* blocks(s: string, tag: string): Generator<{ open: string; body: string }> { const re = new RegExp(`<(?:\\w+:)?${tag}((?:\\s[^>]*)?)>([\\s\\S]*?)</(?:\\w+:)?${tag}>`, 'g'); let m; while ((m = re.exec(s))) yield { open: m[1], body: m[2] }; }
