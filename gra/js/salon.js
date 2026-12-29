// Garaż: kolarz kręci na rolkach, a podest obraca się pod palcem. Rysuje go to samo płótno co jazdę, tylko w innej scenie,
// więc tablet nie utrzymuje kolejnego obrazu 3D. Obraz widać przez okno w ekranie garażu.

import * as THREE from 'three';
import { clamp, lerp, rng } from './util.js';
import { Builder, box, cone, cyl, tube } from './props.js';
import { Peloton } from './cyclists.js';
import { propMaterial, shared } from './materials.js';

const PI = Math.PI, FOV = 28, TOP = 0.1, LIFT = TOP + 0.108, SHIFT = -0.08; // rower stoi na rolkach, a środek obrotu wypada w połowie jego długości
/** Na co patrzy kamera: punkt modelu, ile metrów ma się zmieścić w pionie i w poziomie i jak obrócony jest podest. */
const VIEWS = {
  calosc: { at: [0, 0.98], tall: 2.2, wide: 2.4, turn: -0.62 },
  postac: { at: [0.2, 1.5], tall: 1.02, wide: 1.1, turn: -0.98 },
  twarz: { at: [0.29, 1.5], tall: 0.62, wide: 0.66, turn: -1.05 },
  wlosy: { at: [0.16, 1.52], tall: 1.02, wide: 1.1, turn: 0.42, ahead: true }, // z boku i trochę z tyłu, bo kucyk chowa się za głową
  jersey: { at: [0.08, 1.34], tall: 1.3, wide: 1.35, turn: -0.5 },
  bike: { at: [0, 0.82], tall: 1.7, wide: 2.05, turn: -0.3 },
  helmet: { at: [0.24, 1.6], tall: 0.86, wide: 0.95, turn: -0.7 },
  // W warsztacie rower stoi sam, żeby nogi niczego nie zasłaniały.
  rama: { at: [0, 0.74], tall: 1.3, wide: 1.95, turn: -0.3, solo: true },
  kola: { at: [0, 0.6], tall: 1.05, wide: 1.95, turn: -0.42, solo: true },
  opony: { at: [0.5, 0.56], tall: 0.86, wide: 0.92, turn: -0.7, solo: true },
  naped: { at: [-0.3, 0.52], tall: 0.62, wide: 0.82, turn: -0.22, solo: true },
  lancuch: { at: [-0.28, 0.5], tall: 0.5, wide: 0.78, turn: -0.3, solo: true },
  kolka: { at: [-0.44, 0.47], tall: 0.36, wide: 0.42, turn: -0.3, solo: true },
  kierownica: { at: [0.46, 1.1], tall: 0.62, wide: 0.72, turn: -0.95, solo: true },
  siodlo: { at: [-0.28, 1.14], tall: 0.5, wide: 0.6, turn: 0.75, solo: true },
};
/** Światło w garażu nie zależy od pogody i pory dnia na trasie, więc na czas rysowania podmienia wspólne wartości. */
const AIR = { uTime: 0, uCloud: 0, uCold: 0, uNight: 0, uGrain: 1, uMist: new THREE.Vector3(), uSnow: new THREE.Vector2() }, SKY = new THREE.Color(0xc9dcea), GRADE = new THREE.Vector3(1.04, 0.2, 0);

/** Ściana z desek, tablica z narzędziami, zapasowe koła i stół. Jedna siatka, jedno polecenie rysowania. */
function room() {
  const b = new Builder(12), r = rng(5), Z = -2.4, glow = (x, y, z) => clamp(1.16 - Math.hypot(x * 0.8, (y - 1.5) * 0.9, (z + 0.6) * 0.55) * 0.23, 0.3, 1.1);
  const steel = { gloss: 0.7 }, rubber = { gloss: 0.12 }, flat = { shade: glow };
  b.add(new THREE.PlaneGeometry(16, 5, 40, 14), 0x8d6a49, { at: [0, 2.5, Z], grain: 'pion', shade: glow });
  b.add(new THREE.PlaneGeometry(16, 12, 40, 30).rotateX(-PI / 2), 0x8b918d, { at: [0, 0, 3.6], shade: glow });
  for (const x of [-3, 0, 3]) b.add(box(0.018, 0.004, 8), 0x4b524f, { at: [x + 0.75, 0.001, 0.4], ...flat });
  b.add(box(16, 0.004, 0.018), 0x4b524f, { at: [0, 0.001, -1.5], ...flat }).add(box(16, 0.16, 0.05), 0x6b4d33, { at: [0, 0.08, Z + 0.03], ...flat }).add(box(16, 0.13, 0.1), 0x5d4531, { at: [0, 2.72, Z + 0.05], ...flat });
  // Tablica z narzędziami
  const T = [-1.4, 1.92, Z + 0.03];
  b.add(box(1.24, 0.86, 0.03), 0x24473c, { at: T, ...flat }).add(box(1.3, 0.05, 0.06), 0x5d4531, { at: [T[0], T[1] + 0.45, T[2]] }).add(box(1.3, 0.05, 0.06), 0x5d4531, { at: [T[0], T[1] - 0.45, T[2]] });
  const hang = (x, y) => [T[0] + x, T[1] + y, Z + 0.075];
  [0.34, 0.29, 0.24, 0.2].forEach((len, i) => { // klucze płaskie, od największego
    const [x, y, z] = hang(-0.5 + i * 0.105, 0.32), k = 0.7 + len;
    tube(b, [x, y, z], [x, y - len, z], 0.011 * k, 0.011 * k, 0xb9c1c6, { ...steel, sides: 6 });
    for (const [q, s] of [[0, 1], [len, 0.85]]) b.add(new THREE.TorusGeometry(0.026 * k * s, 0.01 * k, 6, 14), 0xc6cdd1, { at: [x, y - q, z], soft: 'gladko', ...steel });
  });
  [0xd7263d, 0xffc400, 0x1f6fd1].forEach((c, i) => { const [x, y, z] = hang(0.02 + i * 0.1, 0.3); b.add(cyl(0.02, 0.024, 0.13, 10), c, { at: [x, y - 0.04, z], soft: 'gladko', gloss: 0.4 }); tube(b, [x, y - 0.1, z], [x, y - 0.27, z], 0.007, 0.006, 0xc6cdd1, steel); });
  { const [x, y, z] = hang(0.44, 0.3); tube(b, [x, y + 0.02, z], [x, y - 0.3, z], 0.015, 0.018, 0xa4713f, { sides: 8 }); b.add(box(0.17, 0.055, 0.05), 0x3a4146, { at: [x, y + 0.03, z], ...steel }); }
  { const [x, y, z] = hang(-0.16, -0.26); tube(b, [x - 0.3, y, z], [x + 0.24, y, z], 0.021, 0.021, 0xe8ecee, { sides: 10, gloss: 0.6 }); tube(b, [x + 0.24, y, z], [x + 0.34, y, z], 0.01, 0.01, 0x9aa2a7, steel); b.add(cyl(0.02, 0.02, 0.13, 8), 0x1d2124, { at: [x + 0.35, y, z], soft: 'gladko' }); }
  { const [x, y, z] = hang(0.42, -0.24); b.add(new THREE.TorusGeometry(0.085, 0.014, 6, 22), 0x1d2124, { at: [x, y, z], soft: 'gladko', ...rubber }).add(new THREE.TorusGeometry(0.06, 0.012, 6, 20), 0x33383c, { at: [x + 0.02, y - 0.01, z + 0.02], soft: 'gladko', ...rubber }); }
  // Zapasowe koła
  for (const [x, y, rim] of [[1.24, 2.02, 0xffc400], [2.06, 1.86, 0xe9edef]]) {
    b.add(new THREE.TorusGeometry(0.33, 0.017, 8, 40), 0x1b1e21, { at: [x, y, Z + 0.1], soft: 'gladko', ...rubber }).add(new THREE.TorusGeometry(0.305, 0.016, 8, 40), rim, { at: [x, y, Z + 0.1], soft: 'gladko', gloss: 0.6 }).add(cyl(0.022, 0.022, 0.07, 10), 0x2a2e33, { at: [x, y, Z + 0.1], rot: [PI / 2, 0, 0], soft: 'gladko', ...steel });
    for (let i = 0; i < 18; i++) { const a = (i / 18) * 2 * PI, q = a + (i % 2 ? 0.3 : -0.3); tube(b, [x + Math.cos(q) * 0.02, y + Math.sin(q) * 0.02, Z + 0.1 + (i % 4 < 2 ? 0.02 : -0.02)], [x + Math.cos(a) * 0.3, y + Math.sin(a) * 0.3, Z + 0.1], 0.0028, 0.0028, 0xd4dadd, { sides: 3, ...steel }); }
    b.add(cyl(0.012, 0.012, 0.14, 6), 0x3a4146, { at: [x, y + 0.29, Z + 0.06], rot: [PI / 2, 0, 0] });
  }
  // Znak szlaku namalowany na desce i chorągiewki pod belką
  [0xf2f2ee, 0xd7263d, 0xf2f2ee].forEach((c, i) => b.add(box(0.26, 0.105, 0.012), c, { at: [2.92, 2.03 - i * 0.105, Z + 0.012], ...flat }));
  for (let i = 0; i < 27; i++) { const u = i / 26, x = lerp(-3.9, 3.9, u), y = 2.63 - 0.17 * Math.sin(((u * 3) % 1) * PI), c = [0xffc400, 0xd7263d, 0xf2f2ee, 0x1f6fd1, 0x1f8a4c][i % 5]; b.face([[x - 0.075, y, Z + 0.13], [x + 0.075, y, Z + 0.13], [x, y - 0.17, Z + 0.14]], c, { out: [0, 0, 1], normal: [0, 0.2, 0.98] }); }
  // Stół z imadłem i skrzynką, a z drugiej strony opony i pompka
  const S = -2.75; b.add(box(1.7, 0.07, 0.62), 0xa77a4c, { at: [S, 0.86, Z + 0.36], ...flat });
  for (const x of [-0.76, 0.76]) for (const z of [0.12, 0.6]) b.add(box(0.08, 0.83, 0.08), 0x6d4e33, { at: [S + x, 0.415, Z + z], ...flat });
  b.add(box(1.5, 0.04, 0.5), 0x6d4e33, { at: [S, 0.28, Z + 0.36], ...flat }).add(box(0.46, 0.2, 0.26), 0xc42a35, { at: [S - 0.36, 1.0, Z + 0.33], gloss: 0.3 }).add(box(0.2, 0.03, 0.03), 0x2a2e33, { at: [S - 0.36, 1.14, Z + 0.33] }).add(box(0.15, 0.13, 0.13), 0x35608c, { at: [S + 0.52, 0.96, Z + 0.5], gloss: 0.3 }).add(box(0.05, 0.17, 0.15), 0x35608c, { at: [S + 0.63, 0.99, Z + 0.5], gloss: 0.3 });
  tube(b, [S + 0.4, 0.97, Z + 0.5], [S + 0.24, 0.97, Z + 0.5], 0.012, 0.012, 0xb9c1c6, steel);
  [0xf2f2ee, 0x1f8a4c, 0xffc400].forEach((c, i) => b.add(cyl(0.035, 0.038, 0.17, 12), c, { at: [S + 0.02 + i * 0.1, 0.98, Z + 0.24 + (i % 2) * 0.06], soft: 'gladko', gloss: 0.4 }).add(cone(0.03, 0.05, 10), 0x1d2124, { at: [S + 0.02 + i * 0.1, 1.09, Z + 0.24 + (i % 2) * 0.06] }));
  for (let i = 0; i < 4; i++) b.add(new THREE.TorusGeometry(0.31, 0.05, 8, 32), i % 2 ? 0x24282b : 0x1b1e21, { at: [2.7 + r.range(-0.03, 0.03), 0.05 + i * 0.095, Z + 0.5 + r.range(-0.03, 0.03)], rot: [PI / 2, 0, 0], soft: 'gladko', ...rubber });
  const P = [1.72, 0, Z + 0.55]; b.add(box(0.3, 0.03, 0.14), 0x2a2e33, { at: [P[0], 0.015, P[2]] }); tube(b, [P[0], 0.02, P[2]], [P[0], 0.52, P[2]], 0.03, 0.03, 0xffc400, { sides: 12, gloss: 0.5 }); tube(b, [P[0], 0.52, P[2]], [P[0], 0.7, P[2]], 0.009, 0.009, 0xc6cdd1, steel); b.add(cyl(0.02, 0.02, 0.32, 10), 0x1d2124, { at: [P[0], 0.71, P[2]], rot: [0, 0, PI / 2], soft: 'gladko' }).add(cyl(0.05, 0.05, 0.03, 16), 0xf2f2ee, { at: [P[0], 0.16, P[2] + 0.05], rot: [PI / 2, 0, 0], soft: 'gladko' });
  return b.build(false);
}
/** Podest i rolki: tylne koło leży na dwóch wałkach, przednie na jednym. */
function stand() {
  const b = new Builder(3), rail = { gloss: 0.5 }, X = x => x + SHIFT;
  b.add(cyl(1.1, 1.14, TOP, 64), 0x3a4541, { at: [0, TOP / 2, 0], shade: [0.7, 1], gloss: 0.15 }).add(cyl(1.03, 1.03, 0.004, 64), 0x55625d, { at: [0, TOP + 0.002, 0] });
  for (const z of [-0.25, 0.25]) { b.add(box(1.5, 0.05, 0.035), 0xe9edef, { at: [X(0.1), TOP + 0.045, z], ...rail }); for (const x of [-0.6, 0.15, 0.78]) b.add(box(0.07, 0.03, 0.06), 0x1d2124, { at: [X(x), TOP + 0.015, z] }); }
  for (const [x, y] of [[-0.55, 0.075], [-0.29, 0.075], [0.58, 0.053]]) { b.add(cyl(0.055, 0.055, 0.45, 22), 0x2f3539, { at: [X(x), TOP + y, 0], rot: [PI / 2, 0, 0], soft: 'gladko', gloss: 0.6 }); for (const z of [-0.2, 0.2]) b.add(cyl(0.0565, 0.0565, 0.03, 22, true), 0xffc400, { at: [X(x), TOP + y, z], rot: [PI / 2, 0, 0], soft: 'gladko', gloss: 0.4 }); }
  for (const y of [0.024, 0.118]) b.add(box(0.87, 0.005, 0.012), 0x15181a, { at: [X(0.145), TOP + y, 0.17], rot: [0, 0, -0.022] });
  return b.build();
}

export class Salon {
  constructor(stage) {
    this.stage = stage; this.calm = stage.calm;
    const scene = (this.scene = new THREE.Scene()); scene.background = new THREE.Color(0x14211d);
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.3, 30);
    const props = propMaterial(), walls = new THREE.Mesh(room(), props), table = (this.table = new THREE.Group()), base = new THREE.Mesh(stand(), props);
    walls.receiveShadow = base.receiveShadow = base.castShadow = true; table.add(base);
    this.riders = new Peloton(table, propMaterial({}, 'kolarz'), { max: 1, blobs: false, fine: true });
    table.traverse(o => { if (o.isInstancedMesh) o.castShadow = o.receiveShadow = true; });
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(1.065, 0.012, 6, 96).rotateX(PI / 2), new THREE.MeshBasicMaterial()); this.ring.position.y = TOP + 0.004; table.add(this.ring);
    this.key = new THREE.DirectionalLight(0xfff1dc, 2.7); this.key.position.set(-2.2, 5.2, 4.4); this.key.castShadow = true;
    const s = this.key.shadow; s.mapSize.set(2048, 2048); s.bias = -0.0004; s.normalBias = 0.012; s.radius = 2.5; Object.assign(s.camera, { left: -2.3, right: 2.3, top: 2.3, bottom: -2.3, near: 2, far: 11 });
    const rim = new THREE.DirectionalLight(0xbfe0ff, 1.5); rim.position.set(3.2, 2.6, -1.9);
    scene.add(walls, table, this.key, rim, new THREE.HemisphereLight(0xf1f5f7, 0x8a7a68, 1.35));
    this.rider = { x: SHIFT, y: LIFT, z: 0, heading: 0, pitch: 0, lean: 0, crank: 0.9, wheel: 0, stand: 0, look: 0.5 };
    this.lift = 0; // ile pikseli u dołu okna zasłania tabliczka z ceną
    this.eye = { x: 0, y: 0, tall: 0, wide: 0 }; this.time = 0; this.tilt = 0.11;
    // Barwniki kompilują się w tle, a do tego czasu okno jest zasłonięte.
    const ready = () => { this.ready = true; };
    this.riders.update([this.rider]); this.#light(() => stage.renderer.compileAsync(scene, this.camera).then(ready, ready));
  }

  /** Wstawia model w okno `box`. Rysowanie kończy się samo, gdy okno zniknie z ekranu. */
  open(box, kit) {
    this.box = box; this.flash = 0; this.rest = 0; this.near = false; this.held = false; this.tilt = 0.11; this.riders.bare = false; this.dress(kit, false);
    const v = VIEWS.calosc; this.view = 'calosc'; this.lift = 0; this.base = v.turn; this.turn = this.calm ? v.turn : v.turn - 1.7; Object.assign(this.eye, { x: v.at[0], y: v.at[1], tall: v.tall, wide: v.wide });
    this.#grab(box);
    return this;
  }
  /** Nowe kolory i wygląd. Pierścień na podeście błyska, żeby było widać, że coś się zmieniło. */
  dress(kit, blink = true) { Object.assign(this.rider, kit); if (blink) this.flash = 1; }
  /** Kamera zagląda tam, gdzie coś się zmienia, a podest ustawia się tą stroną. */
  look(view, near = true) {
    const solo = Boolean(VIEWS[view].solo); if (solo && !this.riders.bare) Object.assign(this.rider, { crank: 0.9, lean: 0 }); this.riders.bare = solo;
    this.view = view; this.near = near && view !== 'calosc'; this.base = VIEWS[view].turn; this.rest = 0; this.tilt = 0.11;
    this.turn -= Math.round((this.turn - this.base) / (2 * PI)) * 2 * PI; // najkrótszą drogą
  }
  /** Obrót palcem, a dotknięcie przybliża i oddala. */
  #grab(box) {
    let x = null, y = 0, way = 0, speed = 0, at = 0;
    box.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; x = e.clientX; y = e.clientY; way = speed = 0; at = e.timeStamp; this.held = true; box.setPointerCapture(e.pointerId); });
    box.addEventListener('pointermove', e => {
      if (x === null) return;
      const dx = e.clientX - x, dy = e.clientY - y, k = 4.2 / box.clientWidth; way += Math.abs(dx) + Math.abs(dy); if (way < 8) return;
      this.base += dx * k; this.tilt = clamp(this.tilt + dy * 0.0035, -0.02, 0.62); speed = lerp(speed, (dx * k) / Math.max(1, e.timeStamp - at), 0.4); at = e.timeStamp; x = e.clientX; y = e.clientY; this.rest = 0; box.classList.add('ruszony');
    });
    for (const n of ['pointerup', 'pointercancel']) box.addEventListener(n, e => { if (x === null) return; x = null; this.held = false; this.rest = 0; if (way >= 8) { if (e.timeStamp - at < 60) this.base += clamp(speed * 220, -1.1, 1.1); } else if (n === 'pointerup') { this.near = !this.near; if (this.view === 'calosc') this.view = 'jersey'; box.classList.add('ruszony'); } });
    box.addEventListener('keydown', e => { const d = { ArrowLeft: -0.35, ArrowRight: 0.35 }[e.key]; if (d && e.target === box) { e.preventDefault(); this.base += d; this.rest = 0; } });
  }

  /** Wołane w każdej klatce, gdy ekran jest zasłonięty przez garaż. */
  tick(dt) {
    const { box } = this;
    if (!box) return;
    if (!box.isConnected) return this.close();
    if (!this.ready) return;
    this.#step(dt); this.#draw(box);
    box.classList.add('gotowy');
  }
  /** Oddaje płótno trasie. */
  close() { if (!this.box) return; this.box = null; this.held = false; this.stage.resize(); }

  #step(dt) {
    const { rider: r, eye } = this, v = VIEWS[this.near ? this.view : this.riders.bare ? 'rama' : 'calosc'], move = this.calm ? 1 : 1 - Math.exp(-dt * 4.2);
    this.time += dt; AIR.uTime = this.time; this.rest += dt; this.flash = Math.max(0, this.flash - dt * 1.7);
    // Puszczony podest kołysze się na boki, więc widać też boki modelu, a wybrana część nie ucieka z oczu.
    const sway = this.calm || this.held ? 0 : S(this.rest * 0.55) * 0.34 * Math.min(1, this.rest / 3);
    this.turn += (this.base + sway - this.turn) * (this.calm ? 1 : 1 - Math.exp(-dt * (this.held ? 18 : 3.4)));
    this.table.rotation.y = this.turn;
    if (!this.calm && !this.riders.bare) { r.crank += dt * 5.2; r.wheel += dt * 9; r.lean = S(this.time * 1.1) * 0.014; }
    // Głowa zwraca się w stronę patrzącego, na ile pozwala szyja.
    const to = Math.atan2(Math.cos(this.turn), -S(this.turn)), want = v.ahead || Math.abs(to) > 2.3 ? 0 : clamp(to * 0.62, -0.72, 0.72); r.look += (want - r.look) * (this.calm ? 1 : 1 - Math.exp(-dt * 3));
    this.riders.update([r]);
    eye.x += (v.at[0] - eye.x) * move; eye.y += (v.at[1] - eye.y) * move; eye.tall += (v.tall - eye.tall) * move; eye.wide += (v.wide - eye.wide) * move;
    const plate = this.box.querySelector('.przymiarka'); this.lift += ((plate && !plate.hidden ? plate.offsetHeight : 0) - this.lift) * move;
    const f = this.flash * this.flash; this.key.intensity = 2.7 * (1 + f * 0.3); this.ring.material.color.setRGB(1, 0.55, 0.01).multiplyScalar(0.45 + f * 1.4);
  }
  #draw(box) {
    const { renderer } = this.stage, w = innerWidth, h = innerHeight, k = this.stage.sharp(), at = box.getBoundingClientRect(), c = this.camera, { eye, tilt } = this;
    if (!at.width || !at.height) return;
    if (Math.abs(renderer.domElement.width - Math.floor(w * k)) > 1 || Math.abs(renderer.domElement.height - Math.floor(h * k)) > 1) { renderer.setPixelRatio(k); renderer.setSize(w, h, false); }
    c.aspect = at.width / at.height;
    const free = Math.max(0.5, 1 - this.lift / at.height), far = Math.max(eye.tall / free, eye.wide / c.aspect) / 2 / Math.tan((FOV * PI) / 360), x = eye.x * Math.cos(this.turn) * (1 - 0.1 * clamp(eye.tall - 0.6, 0, 1)), z = -eye.x * S(this.turn), y = eye.y - (far - 1.5) * 0.012;
    c.position.set(x * (1 - 0.04 * clamp(eye.tall - 0.6, 0, 1)), Math.max(0.16, y + S(tilt) * far), z + Math.cos(tilt) * far); c.lookAt(x, y, z);
    if (this.lift > 1) c.setViewOffset(at.width, at.height, 0, this.lift / 2, at.width, at.height); else c.clearViewOffset(); // model stoi na środku wolnego miejsca
    c.updateProjectionMatrix();
    renderer.setViewport(at.left, h - at.bottom, at.width, at.height); renderer.setScissor(at.left, h - at.bottom, at.width, at.height); renderer.setScissorTest(true);
    this.#light(() => renderer.render(this.scene, c));
    renderer.setScissorTest(false); renderer.setViewport(0, 0, w, h);
  }
  /** Podmienia wspólne światło na garażowe na czas `job` i oddaje je w tym samym stanie. */
  #light(job) {
    const { shadowMap } = this.stage.renderer, was = Object.keys(AIR).map(k => shared[k].value), sky = shared.uSkyTint.value, grade = shared.uGrade.value, shade = shadowMap.enabled;
    for (const k in AIR) shared[k].value = AIR[k];
    shared.uSkyTint.value = SKY; shared.uGrade.value = GRADE; shadowMap.enabled = true;
    try { return job(); } finally { Object.keys(AIR).forEach((k, i) => { shared[k].value = was[i]; }); shared.uSkyTint.value = sky; shared.uGrade.value = grade; shadowMap.enabled = shade; }
  }
}
const S = Math.sin;
