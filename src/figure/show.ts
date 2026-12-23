/** Plays one looping demonstration in a canvas. It stops when off screen or paused, and starts paused for people who ask for less motion. */
import type { Motion } from './play';
import { Stage } from './render';

export interface Player { toggle(): boolean; readonly playing: boolean; free(): void }
export function show(canvas: HTMLCanvasElement, motion: Motion, failed: () => void): Player | undefined {
  let stage: Stage; try { stage = new Stage(canvas, motion); } catch { failed(); return; }
  let playing = !matchMedia('(prefers-reduced-motion: reduce)').matches, seen = true, raf = 0, last = 0, t = playing ? 0 : stage.still;
  const frame = (now: number) => { raf = 0; if (last) t += Math.min(0.1, (now - last) / 1000); last = now; stage.draw(t); if (playing && seen) raf = requestAnimationFrame(frame); else last = 0; };
  const wake = () => { if (!raf) raf = requestAnimationFrame(frame); };
  const io = new IntersectionObserver(e => { seen = e[e.length - 1].isIntersecting; if (seen) wake(); }); io.observe(canvas);
  const ro = new ResizeObserver(wake); ro.observe(canvas);
  const lost = (e: Event) => { e.preventDefault(); cancelAnimationFrame(raf); failed(); }; canvas.addEventListener('webglcontextlost', lost); wake();
  return { get playing() { return playing; }, toggle() { playing = !playing; wake(); return playing; }, free() { canvas.removeEventListener('webglcontextlost', lost); cancelAnimationFrame(raf); raf = 1; io.disconnect(); ro.disconnect(); stage.free(); } };
}
