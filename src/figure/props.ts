/** Equipment is described with three simple shapes. */
import type { V } from './rig';

export type Prim =
  | { k: 'box'; c: V; s: V; /** direction of the box's own up, for tilted pads */ n?: V; col?: Col }
  | { k: 'rod'; a: V; b: V; r: number; col?: Col }
  | { k: 'ball'; c: V; r: number; col?: Col };
export type Col = 'steel' | 'dark' | 'accent' | 'pad' | 'wall' | 'line';
