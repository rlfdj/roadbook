/** Hash routing. Works under any GitHub Pages subpath and needs no server rewrites. */
import { useEffect, useState } from 'preact/hooks';
export interface Route { path: string[]; q: URLSearchParams; raw: string }
export const parse = (h = location.hash): Route => { const [p, q = ''] = h.replace(/^#\/?/, '').split('?'); return { path: p.split('/').filter(Boolean).map(decodeURIComponent), q: new URLSearchParams(q), raw: h }; };
export function useRoute() { const [r, set] = useState(parse()); useEffect(() => { const f = () => { set(parse()); window.scrollTo(0, 0); }; addEventListener('hashchange', f); /* the address may have changed between the first draw and now */ if (location.hash !== r.raw) f(); return () => removeEventListener('hashchange', f); }, []); return r; }
export const go = (p: string, replace = false) => { if (replace) location.replace('#' + p); else location.hash = p; };
let depth = 0; addEventListener('hashchange', () => { depth++; });
export const back = (fallback: string) => { if (depth > 0) { depth -= 2; history.back(); } else go(fallback, true); };
