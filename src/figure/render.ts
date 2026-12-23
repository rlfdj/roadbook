/** The stage: soft studio light, a floor shadow, the figure and its equipment. */
import { BoxGeometry, Color, CylinderGeometry, DirectionalLight, Group, HemisphereLight, Mesh, MeshStandardMaterial, NeutralToneMapping, OrthographicCamera, PCFSoftShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Quaternion, Scene, ShadowMaterial, SphereGeometry, Vector3, WebGLRenderer, type Object3D } from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import runner from '../assets/runner.glb?url';
import { Human, type Hands, type Rest } from './human';
import type { Col, Prim } from './props';
import { at, clip, points, stillTime, type Clip, type Motion } from './play';
import type { V } from './rig';

let model: Promise<{ scene: Object3D; rest: Rest }> | undefined;
/** The figure is one 0.5 MB file, loaded once. */
export const load = () => (model ??= new GLTFLoader().loadAsync(runner).then(g => ({ scene: g.scene, rest: g.parser.json.extras as Rest })).catch(e => { model = undefined; throw e; }));

const COLOR: Record<Col, string> = { steel: '#b9bec2', dark: '#34393d', accent: '#d8432a', pad: '#5a5f63', wall: '#c4c6c7', line: '#6d7276' };
const UP = new Vector3(0, 1, 0);

export class Stage {
  private gl: WebGLRenderer; private scene = new Scene(); private cam = new PerspectiveCamera(24, 1, 0.1, 60); private human?: Human; private clip!: Clip; private kit = new Group(); private pool: Mesh[] = []; private mats = {} as Record<Col, MeshStandardMaterial>; private sun: DirectionalLight; private see: [Vector3, number][] = []; private round = new CylinderGeometry(1, 1, 1, 28); private cube = new BoxGeometry(1, 1, 1); private ball = new SphereGeometry(1, 28, 18); turnBy = 0; tiltBy = 0; private floor: Mesh;
  constructor(readonly canvas: HTMLCanvasElement) {
    const gl = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' }); this.gl = gl; gl.toneMapping = NeutralToneMapping; gl.toneMappingExposure = 0.95; gl.shadowMap.enabled = true; gl.shadowMap.type = PCFSoftShadowMap;
    const pm = new PMREMGenerator(gl); this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.05).texture; this.scene.environmentIntensity = 0.38; pm.dispose();
    this.scene.add(new HemisphereLight('#ffffff', '#5a5450', 0.35)); const sun = new DirectionalLight('#fff6ec', 2.6); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 7; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.035; const c = sun.shadow.camera as OrthographicCamera; c.left = c.bottom = -1.7; c.right = c.top = 1.7; c.near = 0.5; c.far = 9; this.scene.add(sun, sun.target); this.sun = sun; const rim = new DirectionalLight('#dfe9ff', 1.1); rim.position.set(-3, 2.5, -4); this.scene.add(rim);
    this.floor = new Mesh(new PlaneGeometry(30, 30), new ShadowMaterial({ opacity: 0.34 })); this.floor.rotation.x = -Math.PI / 2; this.floor.receiveShadow = true; this.scene.add(this.floor, this.kit);
    for (const k of Object.keys(COLOR) as Col[]) this.mats[k] = new MeshStandardMaterial({ color: new Color(COLOR[k]), roughness: k === 'steel' ? 0.32 : 0.62, metalness: k === 'steel' ? 0.85 : k === 'dark' ? 0.25 : 0 });
  }
  async ready() { const { scene, rest } = await load(); this.human = new Human(scene, rest); this.scene.add(this.human.group); }
  play(m: Motion) { this.clip = clip(m); this.turnBy = this.tiltBy = 0; this.frame(); }
  get total() { return this.clip.total; }
  get still() { return stillTime(this.clip); }
  /** Points covering the whole movement, so the view never jumps. */
  private frame() {
    const see: [Vector3, number][] = [], c = this.clip; const put = (p: V, r: number) => see.push([new Vector3(...p), r]);
    for (let i = 0; i < 24; i++) { const t = (i / 24) * c.total, { b } = at(c, t); if (c.m.near) { put(b.R.b, 0.13); put(b.R.m, 0); continue; } points(b).forEach(p => put(p, 0.08)); for (const p of c.m.props?.(b, t) ?? []) { if (p.k === 'box') { if (p.col !== 'wall' && p.col !== 'line') put(p.c, 0.18); } else if (p.k === 'ball') put(p.c, p.r); else { put(p.a, 0.05); put(p.b, 0.05); } } }
    this.see = see;
  }
  draw(time: number) {
    const cv = this.canvas, w = Math.max(1, cv.clientWidth), h = Math.max(1, cv.clientHeight), m = this.clip.m; const pr = Math.min(2, devicePixelRatio || 1); if (this.gl.getPixelRatio() !== pr) this.gl.setPixelRatio(pr); if (cv.width !== Math.floor(w * pr) || cv.height !== Math.floor(h * pr)) this.gl.setSize(w, h, false);
    const { b, went } = at(this.clip, time); const props = m.props?.(b, time) ?? []; const hands: Hands = m.hands ?? (m.grip ? (m.go && !m.props ? 'fist' : 'grip') : 'relaxed'); this.human?.set(b, hands, props);
    const list = [...props]; if (m.go) { const side = Math.abs(m.go[2]) > Math.abs(m.go[0]), L = Math.hypot(m.go[0], m.go[2]), gap = L / Math.max(1, Math.round(L / 0.6)), o = side ? went[2] : went[0]; for (let i = -7; i <= 7; i++) { const p = i * gap - (o % gap); list.push({ k: 'box', c: side ? [0.5, 0.001, p] : [p, 0.001, 0.5], s: side ? [0.035, 0.002, gap * 0.45] : [gap * 0.45, 0.002, 0.035], col: 'line' }); } } this.equip(list);
    const [az, el = 9] = m.cam ?? [35]; const a = ((az + this.turnBy) * Math.PI) / 180, e = (Math.max(2, Math.min(60, el + 3 + this.tiltBy)) * Math.PI) / 180; const F = new Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)), R = new Vector3().crossVectors(UP, F).normalize(), U = new Vector3().crossVectors(F, R); const cam = this.cam; cam.aspect = w / h; const half = Math.tan((cam.fov * Math.PI) / 360);
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z = 0; for (const [p, r] of this.see) { const x = p.dot(R), y = p.dot(U); x0 = Math.min(x0, x - r); x1 = Math.max(x1, x + r); y0 = Math.min(y0, y - r); y1 = Math.max(y1, y + r); z += p.dot(F) / this.see.length; }
    const mid = new Vector3().addScaledVector(R, (x0 + x1) / 2).addScaledVector(U, (y0 + y1) / 2).addScaledVector(F, z); let dist = 0; for (const [p, r] of this.see) { const q = p.clone().sub(mid); dist = Math.max(dist, q.dot(F) + (Math.abs(q.dot(U)) + r) / half, q.dot(F) + (Math.abs(q.dot(R)) + r) / (half * cam.aspect)); } dist *= 1.06;
    cam.position.copy(mid).addScaledVector(F, dist); cam.up.copy(UP); cam.lookAt(mid); cam.updateProjectionMatrix(); list.forEach((p, i) => { if (p.k !== 'box' || p.col !== 'wall') return; const k = p.s.indexOf(Math.min(...p.s)); const from = cam.position.toArray() as V; this.pool[i].visible = ![b.hip, b.neck, b.L.m, b.R.m].some(q => { const t = (p.c[k] - from[k]) / (q[k] - from[k]); return t > 0 && t < 1 && [0, 1, 2].every(a => a === k || Math.abs(from[a] + (q[a] - from[a]) * t - p.c[a]) < p.s[a] / 2); }); }); /* no wall between you and the figure */ this.sun.target.position.copy(mid); this.sun.position.copy(mid).addScaledVector(R, -1.5).addScaledVector(F, 1.6); this.sun.position.y = mid.y + 4; this.gl.render(this.scene, cam);
  }
  private equip(ps: Prim[]) {
    ps.forEach((p, i) => { let o = this.pool[i]; if (!o) { o = new Mesh(this.cube, this.mats.steel); o.castShadow = o.receiveShadow = true; this.pool.push(o); this.kit.add(o); } o.visible = true; o.material = this.mats[p.col ?? 'steel']; o.castShadow = p.col !== 'line' && p.col !== 'wall';
      if (p.k === 'rod') { const a = new Vector3(...p.a), b = new Vector3(...p.b), d = b.clone().sub(a); o.geometry = this.round; o.position.copy(a).add(b).multiplyScalar(0.5); o.quaternion.setFromUnitVectors(UP, d.clone().normalize()); o.scale.set(p.r, d.length(), p.r); } else if (p.k === 'box') { o.geometry = this.cube; o.position.set(...p.c); o.quaternion.copy(new Quaternion()); if (p.n) o.quaternion.setFromUnitVectors(UP, new Vector3(...p.n).normalize()); o.scale.set(...p.s); } else { o.geometry = this.ball; o.position.set(...p.c); o.quaternion.identity(); o.scale.setScalar(p.r); } });
    for (let i = ps.length; i < this.pool.length; i++) this.pool[i].visible = false;
  }
  free() { this.human?.free(); this.scene.environment?.dispose(); this.round.dispose(); this.cube.dispose(); this.ball.dispose(); Object.values(this.mats).forEach(m => m.dispose()); this.gl.dispose(); }
}
