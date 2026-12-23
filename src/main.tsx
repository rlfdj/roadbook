import { options, render } from 'preact';
import './styles/app.css';
import { App } from './ui/App';
import { load } from './store/app';
import { current } from './track/live';

// Preact 11 no longer adds "px" to numeric style values. Restore that here so components can use plain numbers.
const UNITLESS = /^(lineHeight|fontWeight|opacity|zIndex|flex|flexGrow|flexShrink|order|aspectRatio)$/; const prev = options.vnode;
options.vnode = v => { const p = v.props as any; if (typeof v.type === 'string' && p?.style && typeof p.style === 'object') { const o: Record<string, unknown> = {}; for (const k in p.style) { const x = p.style[k]; o[k] = typeof x === 'number' && x !== 0 && !UNITLESS.test(k) ? `${x}px` : x; } p.style = o; } prev?.(v); };

void load(); render(<App />, document.getElementById('root')!);
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  addEventListener('load', async () => {
    try {
      const reg = await navigator.serviceWorker.register('./sw.js', { scope: './', updateViaCache: 'none' }); const tell = (w: ServiceWorker | null) => { if (w && navigator.serviceWorker.controller) dispatchEvent(new CustomEvent('rb-update', { detail: w })); };
      tell(reg.waiting); reg.addEventListener('updatefound', () => { const w = reg.installing; w?.addEventListener('statechange', () => { if (w.state === 'installed') tell(w); }); }); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && !current) reg.update().catch(() => {}); });
      let once = false; const had = !!navigator.serviceWorker.controller; navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && !once && !current) { once = true; location.reload(); } });
    } catch (e) { console.warn('Offline support is not available', e); }
  });
}
