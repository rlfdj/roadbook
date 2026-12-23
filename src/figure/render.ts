/** Draws the figure with WebGL. No library, no images and no network. */
import { add, cross, dot, norm, type Body, type V } from './rig';
import { body, Mesh, type Prim } from './mesh';
import { at, clip, points, stillTime, type Clip, type Motion } from './play';

const VS = `attribute vec3 p,n,c;uniform vec3 R,U,F,O;uniform vec2 S;uniform float D;uniform float sh;varying vec3 N,C,W;void main(){vec3 q=p;if(sh>.5){q=vec3(p.x+p.y*.18,0.,p.z-p.y*.12);}vec3 v=q-O;float z=D-dot(v,F);gl_Position=vec4(dot(v,R)*S.x*D,dot(v,U)*S.y*D,(z-D)*.12*z,z);N=n;C=c;W=normalize(F*D-v);}`;
const FS = `precision highp float;varying vec3 N,C,W;uniform float sh;uniform vec3 G,F,R;void main(){if(sh>.5){gl_FragColor=vec4(G,1.);return;}vec3 n=normalize(N);vec3 k=normalize(vec3(0.,.75,0.)+F*.75-R*.55);float d=max(dot(n,k),0.);float s=.5+.5*n.y;float rim=pow(1.-max(dot(n,normalize(W)),0.),2.6);float g=pow(max(dot(n,normalize(k+W)),0.),26.);vec3 c=C*(.2+.2*s+.74*d)+vec3(.09,.1,.1)*rim*(.4+s)+.05*g;gl_FragColor=vec4(c,1.);}`;
export const BG: V = [0.114, 0.082, 0.071];
const SHADOW: V = [0.067, 0.047, 0.039];

export class Stage {
  private gl: WebGLRenderingContext; private u: Record<string, WebGLUniformLocation | null> = {}; private buf: WebGLBuffer[]; private ib: WebGLBuffer; private mesh = new Mesh(); private floor = new Mesh(); private c: Clip; private box: [number, number, number, number, number]; private R: V; private U: V; private F: V;
  constructor(private cv: HTMLCanvasElement, m: Motion) {
    const gl = cv.getContext('webgl', { antialias: true, alpha: false, powerPreference: 'low-power' }); if (!gl) throw new Error('no webgl'); this.gl = gl; const pr = gl.createProgram()!; for (const [t, s] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]] as [number, string][]) { const x = gl.createShader(t)!; gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(x) ?? 'shader'); gl.attachShader(pr, x); }
    ['p', 'n', 'c'].forEach((a, i) => gl.bindAttribLocation(pr, i, a)); gl.linkProgram(pr); gl.useProgram(pr); for (const k of ['R', 'U', 'F', 'O', 'S', 'D', 'sh', 'G']) this.u[k] = gl.getUniformLocation(pr, k); this.buf = [0, 1, 2].map(() => gl.createBuffer()!); this.ib = gl.createBuffer()!; gl.enable(gl.DEPTH_TEST);
    this.c = clip(m); const [az, el = 9, roll = 0] = m.cam ?? [35]; const r = Math.PI / 180; const F: V = [Math.sin(az * r) * Math.cos(el * r), Math.sin(el * r), Math.cos(az * r) * Math.cos(el * r)]; const R0 = norm(cross([0, 1, 0], F)), U0 = cross(F, R0); const c = Math.cos(roll * r), s = Math.sin(roll * r); this.R = add([R0[0] * c, R0[1] * c, R0[2] * c], U0, s); this.U = cross(F, this.R); this.F = F; this.box = this.fit();
  }
  get total() { return this.c.total; }
  get still() { return stillTime(this.c); }
  /** The frame that holds the whole movement, so the view never jumps. */
  private fit(): [number, number, number, number, number] {
    let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity, e = Infinity, f = -Infinity; const see = (p: V, r = 0.07) => { const x = dot(p, this.R), y = dot(p, this.U), z = dot(p, this.F); e = Math.min(e, z); f = Math.max(f, z); a = Math.min(a, x - r); b = Math.max(b, x + r); c = Math.min(c, y - r); d = Math.max(d, y + r); };
    for (let i = 0; i < 24; i++) { const t = (i / 24) * this.c.total; const { b: q } = at(this.c, t); if (this.c.m.near) { see(q.R.b, 0.1); see(add(q.R.b, q.R.d, 0.17), 0.04); see(add(q.R.b, [0, 0.16, 0]), 0.05); continue; } points(q).forEach(p => see(p)); for (const p of this.props(q, t)) { if (p.k === 'box') { if (p.col !== 'wall' && p.col !== 'line') see(p.c, 0.1); } else if (p.k === 'ball') see(p.c, p.r); else if (p.col !== 'line') { see(p.a, 0.03); see(p.b, 0.03); } } }
    return [a, b, c, d, (e + f) / 2];
  }
  private props(b: Body, t: number): Prim[] { return this.c.m.props?.(b, t) ?? []; }
  draw(time: number) {
    const gl = this.gl, cv = this.cv; const dpr = Math.min(2, devicePixelRatio || 1); const w = Math.max(1, Math.round(cv.clientWidth * dpr)), h = Math.max(1, Math.round(cv.clientHeight * dpr)); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } gl.viewport(0, 0, w, h); gl.clearColor(BG[0], BG[1], BG[2], 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const { b, went } = at(this.c, time); const m = this.mesh; m.clear(); body(m, b, !!this.c.m.grip); const ps = this.props(b, time); ps.filter(p => p.col !== 'wall' && p.col !== 'line').forEach(p => m.prim(p)); const [x0, x1, y0, y1, cz] = this.box; const fill = this.c.m.near ? 1.64 : 1.82; const k = Math.min(fill / ((x1 - x0) / (w / h)), fill / (y1 - y0)); const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2; const O = add(add(add([0, 0, 0], this.R, cx), this.U, cy), this.F, cz); const D = this.c.m.near ? 2.4 : 7;
    const set = (n: string, v: V) => gl.uniform3f(this.u[n], v[0], v[1], v[2]); set('R', this.R); set('U', this.U); set('F', this.F); set('O', O); set('G', SHADOW); gl.uniform2f(this.u.S, k / (w / h), k); gl.uniform1f(this.u.D, D);
    const back = this.floor; back.clear(); if (this.c.m.go) { const g = this.c.m.go, side = Math.abs(g[2]) > Math.abs(g[0]); const L = Math.hypot(g[0], g[2]); const gap = L / Math.max(1, Math.round(L / 0.6)); const o = side ? went[2] : went[0]; for (let i = -5; i <= 5; i++) { const p = i * gap - (o % gap); back.prim({ k: 'box', c: side ? [0.42, -0.012, p] : [p, -0.012, 0.42], s: side ? [0.05, 0.01, gap * 0.5] : [gap * 0.5, 0.01, 0.05], col: 'line' }); } } ps.filter(p => p.col === 'wall' || p.col === 'line').forEach(p => back.prim(p));
    if (back.n) { this.push(back); gl.uniform1f(this.u.sh, 0); gl.drawElements(gl.TRIANGLES, back.idx.length, gl.UNSIGNED_SHORT, 0); }
    this.push(m); gl.depthMask(false); gl.uniform1f(this.u.sh, 1); gl.drawElements(gl.TRIANGLES, m.idx.length, gl.UNSIGNED_SHORT, 0); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT); gl.uniform1f(this.u.sh, 0); gl.drawElements(gl.TRIANGLES, m.idx.length, gl.UNSIGNED_SHORT, 0);
  }
  private push(m: Mesh) { const gl = this.gl; [new Float32Array(m.pos), m.normals(), new Float32Array(m.col)].forEach((d, i) => { gl.bindBuffer(gl.ARRAY_BUFFER, this.buf[i]); gl.bufferData(gl.ARRAY_BUFFER, d, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 0, 0); }); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(m.idx), gl.DYNAMIC_DRAW); }
  free() { this.gl.getExtension('WEBGL_lose_context')?.loseContext(); }
}
