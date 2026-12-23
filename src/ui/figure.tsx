import { useEffect, useRef, useState } from 'preact/hooks';
import { MOTIONS } from '../data/motions';
import { Stage } from '../figure/render';
import { Icon } from './icons';

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** A looping demonstration drawn on the device. It stops when it is off screen, when paused, and by default for people who ask for less motion. */
export function Figure({ id, name, tall }: { id: string; name: string; tall?: boolean }) {
  const cv = useRef<HTMLCanvasElement>(null); const [on, setOn] = useState(() => !still()); const [ok, setOk] = useState(true); const live = useRef({ on, t: 0, wake: () => {} }); const m = MOTIONS[id];
  useEffect(() => {
    const c = cv.current; if (!c || !m) return; let s: Stage; try { s = new Stage(c, m); setOk(true); } catch { setOk(false); return; } const L = live.current; L.t = L.on ? 0 : s.still; let raf = 0, last = 0, seen = true;
    const frame = (now: number) => { raf = 0; if (last) L.t += Math.min(0.1, (now - last) / 1000); last = now; s.draw(L.t); if (L.on && seen) raf = requestAnimationFrame(frame); else last = 0; };
    L.wake = () => { if (!raf) raf = requestAnimationFrame(frame); }; const io = new IntersectionObserver(e => { seen = e[e.length - 1].isIntersecting; if (seen) L.wake(); }); io.observe(c); const ro = new ResizeObserver(() => L.wake()); ro.observe(c); const lost = (e: Event) => { e.preventDefault(); cancelAnimationFrame(raf); setOk(false); }; c.addEventListener('webglcontextlost', lost); L.wake();
    return () => { c.removeEventListener('webglcontextlost', lost); cancelAnimationFrame(raf); raf = 1; io.disconnect(); ro.disconnect(); L.wake = () => {}; s.free(); };
  }, [id]);
  if (!m) return null; const toggle = () => { live.current.on = !on; setOn(!on); live.current.wake(); };
  return <div class={`fig ${tall ? 'tall' : ''}`}><canvas key={id} ref={cv} role="img" aria-label={`Animation: ${name}`} hidden={!ok} />{ok ? <button type="button" class="figb" aria-label={on ? 'Pause the animation' : 'Play the animation'} onClick={toggle}><Icon n={on ? 'pause' : 'play'} /></button> : <p>The animation cannot be shown on this device. The written steps cover the whole movement.</p>}</div>;
}
