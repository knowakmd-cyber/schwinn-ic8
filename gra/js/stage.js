// Scena jazdy: rysowanie, kamery, kolarze, zając, dukaty, konfetti i dobór jakości do urządzenia.

import * as THREE from 'three';
import { clamp, lerp, rng, smooth } from './util.js';
import { World } from './world.js';
import { Peloton, hareGeometry, clampLean } from './cyclists.js';
import { propMaterial, shared } from './materials.js';
import { model } from './props.js';
import { Glow } from './poswiata.js';
import { Zoo } from './zwierzeta.js';
import { Salon } from './salon.js';
import { Trail } from './smuga.js';
import { CourseView } from './przeszkody.js';
import { cropOf } from './zdjecia.js';
import { LookAround } from './kamera.js';
import { salvo } from './sezon.js';

export const CAMERAS = ['Za plecami', 'Blisko', 'Z boku', 'Z lotu ptaka', 'Przed Tobą'];
const VIEWS = [
  { back: 5.4, up: 2.15, side: 0.3, look: 8, lookUp: 1.2, fov: 58 },
  { back: 3.7, up: 1.75, side: 0.5, look: 9, lookUp: 1.1, fov: 66 },
  { back: 0.6, up: 1.35, side: 5.2, look: 0.7, lookUp: 0.95, fov: 52 },
  { back: 15, up: 9, side: 2.5, look: 14, lookUp: 0, fov: 54 },
  { back: -6.2, up: 1.7, side: -1.4, look: -3, lookUp: 1.05, fov: 56 },
];
/** Na wąskim ekranie telefonu kąt w pionie rośnie tak, żeby w poziomie zostało co najmniej 40 stopni drogi. */
const wide = aspect => (Math.atan(Math.tan(Math.PI / 9) / aspect) * 360) / Math.PI;
/** Szerokość obrazu w pikselach: od oszczędnej do ostrej. */
const WIDTHS = [860, 1000, 1160, 1340, 1560, 1840, 2200];

export class Stage {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.setClearColor(0x14211d);
    this.renderer.debug.checkShaderErrors = false; // pytanie o błędy wstrzymuje start, a shadery sprawdzają testy
    this.camera = new THREE.PerspectiveCamera(58, 1.5, 0.25, 2600);
    this.world = new World();
    const { scene } = this.world;
    this.riderMat = propMaterial({}, 'kolarz');
    this.peloton = new Peloton(scene, this.riderMat);
    this.ghostPack = new Peloton(scene, propMaterial({ transparent: true, opacity: 0.42 }, 'kolarz'), { max: 1, blobs: false });
    this.hare = new THREE.Mesh(hareGeometry(), this.world.mats.prop);
    this.hare.castShadow = true; this.hare.visible = false; this.hare.scale.setScalar(1.25);
    this.coins = new THREE.InstancedMesh(model('coin'), this.world.mats.prop, 24);
    this.coins.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.coins.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(72).fill(1), 3);
    this.coins.frustumCulled = false; this.coins.count = 0;
    scene.add(this.hare, this.coins);
    this.zoo = new Zoo(this.world);
    this.#makeConfetti();
    this.view = 0; this.look = new LookAround();
    this.time = 0;
    this.anim = new Map();
    this.eye = new THREE.Vector3(); this.aim = new THREE.Vector3(); this.shake = 0; this.spin = 0;
    this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.level = 3; this.detail = 2;
    this.setQuality('auto');
    addEventListener('resize', () => this.resize());
    this.resize();
  }

  // ---------- jakość ----------
  setQuality(mode) {
    this.mode = mode;
    if (mode === 'niska') { this.level = 1; this.detail = 0; }
    else if (mode === 'wysoka') { this.level = 5; this.detail = 2; }
    else if (mode === 'max') { this.level = WIDTHS.length - 1; this.detail = 3; }
    else {
      // Tablet zaczyna ostrożnie albo od ustawień, które sprawdziły się ostatnio.
      // Trzecia liczba to dzień, w którym najwyższy poziom okazał się za ciężki. Po dwóch tygodniach gra spróbuje znowu.
      const [level, detail, failed] = (localStorage.getItem('szprycha.obraz') ?? (matchMedia('(pointer: coarse)').matches ? '2,1' : '3,2')).split(',').map(Number);
      this.level = clamp(level || 0, 0, WIDTHS.length - 1); this.detail = clamp(detail || 0, 0, 3);
      this.heavy = failed && Date.now() / 864e5 - failed < 14 ? failed : 0;
    }
    this.slow = 0; this.fast = 0; this.hold = 3; this.before = 0;
    this.#applyDetail(); this.resize();
  }
  #applyDetail() {
    if (this.mode === 'auto' && this.avg) try { localStorage.setItem('szprycha.obraz', `${this.level},${this.detail}${this.heavy ? `,${this.heavy}` : ''}`); } catch { /* pełna pamięć nie może zatrzymać obrazu */ }
    this.setDetail(this.detail);
  }
  setDetail(detail) {
    this.world.setDetail(detail);
    this.renderer.shadowMap.enabled = detail > 0;
    this.peloton.many = [2, 3, 6, 9][detail]; // ilu kolarzy naraz ma pełne szczegóły
  }
  resize() {
    const w = innerWidth, h = innerHeight, max = w * Math.min(devicePixelRatio || 1, 2);
    const target = Math.min(WIDTHS[this.level], max);
    this.renderer.setPixelRatio(target / w);
    this.renderer.setSize(w, h, false);
    this.renderer.getDrawingBufferSize(shared.uRes.value);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }
  /** Dopasowuje ostrość i cienie, żeby utrzymać płynność. ms: czas od poprzedniej klatki. */
  tune(ms) {
    if (this.mode !== 'auto' || ms > 250) return;
    this.avg = this.avg === undefined ? ms : this.avg + (ms - this.avg) * 0.04;
    this.hold -= ms / 1000;
    if (this.hold > 0) return;
    if (this.avg > 19.5) this.slow += ms / 1000; else this.slow = Math.max(0, this.slow - ms / 500);
    if (this.avg < 17.2) this.fast += ms / 1000; else this.fast = 0;
    if (this.slow > 1.2) {
      // Dwa cięcia bez poprawy: spowalnia coś innego (np. oszczędzanie baterii), więc oddaj jakość.
      if (this.before && this.avg > this.before * 0.94) this.vain = (this.vain ?? 0) + 1; else this.vain = 0;
      this.before = this.avg;
      if (this.vain >= 2) { this.vain = 0; this.before = 0; this.level = 3; this.detail = 2; this.slow = 0; this.hold = 90; this.#applyDetail(); this.resize(); return; }
      // Najpierw poświata, potem ostrość, cienie i na końcu drobne ozdoby.
      if (this.detail > 2) { this.detail = 2; this.heavy = Math.floor(Date.now() / 864e5); }
      else if (this.level > 2 || (this.detail === 0 && this.level > 0)) this.level--; else if (this.detail > 0) this.detail--; else return;
      this.failed = Math.max(this.failed ?? 0, 1) + 1;
      this.slow = this.fast = 0; this.hold = 3; this.#applyDetail(); this.resize();
    } else if (this.fast > 14 * (this.failed ?? 1) && (this.level < WIDTHS.length - 1 || this.detail < 3)) {
      const max = innerWidth * Math.min(devicePixelRatio || 1, 2);
      const sharper = this.level < WIDTHS.length - 1 && WIDTHS[this.level] < max;
      if (this.detail < 2) this.detail++; else if (sharper && this.level < 4) this.level++; else if (this.detail < 3 && !this.heavy) this.detail++; else if (sharper) this.level++; else { this.fast = 0; return; }
      this.fast = 0; this.hold = 3; this.#applyDetail(); this.resize();
    }
  }

  /** from: miejsce startu, gdy jazda zaczyna się w połowie góry. */
  setRoute(route, from = 0) {
    this.route = route;
    this.world.setRoute(route, from); this.zoo.setRoute(route);
    this.anim.clear();
    const p = route.at(from);
    this.eye.set(p.x, p.y + 3, p.z);
    this.camera.position.copy(this.eye);
    this.world.fill(this.camera, this.eye);
    this.fresh = true;
  }

  /** Kolarz wybrał inną drogę na rozjeździe. */
  reroute(s0) { this.world.reroute(s0); this.zoo.reroute(s0); }

  /** Kompilacja materiałów zawczasu, żeby pierwsza sekunda jazdy nie szarpała. */
  warm() { this.renderer.compile(this.world.scene, this.camera); if (this.mode !== 'niska') (this.glow ??= new Glow(this.renderer)).warm(); }

  // ---------- kolarze ----------
  #pose(r, dt) {
    let a = this.anim.get(r);
    if (!a) this.anim.set(r, (a = { wheel: Math.random() * 6, lean: 0, stand: 0, look: 0, p: {} }));
    const p = this.route.at(r.s, a.p), q = this.route.at(r.s + 3);
    a.wheel += (r.v * dt) / 0.34;
    const bend = (q.heading - p.heading) / 3;
    a.lean += (clampLean((bend * r.v * r.v) / 9.81 * 0.85 + (r.quick ? clamp((r.laneTo - r.lane) * 0.2, -0.3, 0.3) : 0)) - a.lean) * Math.min(1, dt * (r.quick ? 9 : 4));
    const power = r.me ? r.power / this.ftp : (r.now ?? r.power) / Math.max(r.power, 1);
    const wants = r.cadence > 30 && (power > 1.35 || (p.grade > 0.055 && Math.sin(this.time / 9 + (r.phase ?? 0)) > 0.55)) ? 1 : 0;
    a.stand += (wants - a.stand) * Math.min(1, dt * 2.2);
    const w = r.axis = this.world.lane(r.s, r.lane); // metry od osi drogi
    a.x = p.x - Math.sin(p.heading) * w; a.y = p.y; a.z = p.z + Math.cos(p.heading) * w;
    a.heading = p.heading + (this.world.lane(r.s + 3, r.lane) - w) / 3 + (r.quick ? clamp((r.laneTo - r.lane) * 0.14, -0.2, 0.2) : clamp((r.laneTo - r.lane) * 0.08, -0.08, 0.08)); a.pitch = Math.atan(p.grade);
    a.crank = r.crank; a.color = r.color; a.bike = r.bike ?? BIKES[(r.id?.length ?? 0) % BIKES.length]; a.helmet = r.helmet ?? r.color; a.body = r.body; a.gear = r.gear;
    a.look = r.me ? 0 : Math.sin(this.time / 3 + (r.phase ?? 0)) * 0.15;
    a.grade = p.grade; a.up = r.up ?? 0; a.y += a.up;
    if (r.wobble) a.lean += Math.sin(this.time * 24) * 0.13 * r.wobble;
    if (a.up) a.pitch += clamp(r.v ? (a.up - (a.was ?? 0)) / Math.max(dt, 0.004) / Math.max(r.v, 4) : 0, -0.3, 0.3) * 0.7;
    a.was = a.up;
    return a;
  }

  /** ride: bieżący przejazd. kit: kolory gracza. shot: ujęcie z powtórki finiszu zamiast zwykłej kamery. */
  update(ride, kit, dt, shot = null) {
    this.time += dt; this.ftp = ride.rider.ftp;
    const me = ride.me;
    Object.assign(me, kit);
    const mine = this.#pose(me, dt);
    const near = ride.riders.filter(r => r.me || Math.abs(r.s - me.s) < 420).sort((a, b) => Math.abs(a.s - me.s) - Math.abs(b.s - me.s)).slice(0, this.peloton.max);
    // Kto jest za plecami kamery, tego nie rysujemy, chyba że zaraz robi zdjęcie fotograf stojący gdzie indziej.
    const eye = this.camera.position, to = this.camera.getWorldDirection(Q3), poses = near.map(r => (r.me ? mine : this.#pose(r, dt))), seen = shot || this.wish?.how ? poses : poses.filter(a => a === mine || (a.x - eye.x) * to.x + (a.z - eye.z) * to.z > -6);
    this.whole = seen.length === poses.length;
    this.peloton.update(seen, eye);
    this.mine = mine; this.#shine(mine, me.v);
    const g = ride.ghostRider;
    this.ghostPack.update(g && Math.abs(g.s - me.s) < 420 && ride.phase !== 'meta' ? [this.#pose(g, dt)] : []);
    this.#hareAndCoins(ride, dt);
    if (ride.course) (this.course ??= new CourseView(this.world.scene, this.world.mats.prop)).update(ride, this.time, this.world); else this.course?.hide();
    if (shot) this.#film(shot); else this.#moveCamera(me, mine, dt); this.world.salvo = salvo(ride);
    this.world.update(this.camera, mine, this.time, me.s);
    this.zoo.update(dt, me, ride.riders, this.camera);
    this.#radar(ride);
  }

  /** Rower specjalny zostawia za sobą smugę światła. */
  #shine(pose, v) { if (pose.gear?.rama === 4) (this.trail ??= new Trail(this.world.scene)).update(pose, v); else this.trail?.hide(); }

  /** Znak przy drodze pokazuje prędkość tego, kto się zbliża. */
  #radar(ride) {
    const { me } = ride, sign = this.route.events.find(e => e.type === 'radar' && e.s1 > me.s - 25 && e.s1 - me.s < 150);
    if (!sign) return this.world.radar.write('--');
    if (me.s > sign.s1 || this.time < (this.radarAt ?? 0)) return;
    this.radarAt = this.time + 0.25;
    const goal = ride.active?.type === 'radar' ? ride.active.goal : Infinity;
    this.world.radar.write(String(Math.round(me.v * 3.6)), me.v >= goal ? '#4dff88' : '#ffc400');
  }

  #hareAndCoins(ride, dt) {
    const t = ride.active?.type === 'zajac' ? ride.active : null, p = {};
    this.hare.visible = Boolean(t);
    if (t) {
      this.route.at(t.s, p); const w = this.world.lane(t.s, 1.1);
      const hop = (this.hop = (this.hop ?? 0) + dt * clamp(3 + t.v * 0.7, 4, 11)), up = Math.abs(Math.sin(hop));
      this.hare.position.set(p.x - Math.sin(p.heading) * w, p.y + up * 0.42, p.z + Math.cos(p.heading) * w);
      this.hare.rotation.set(0, -p.heading, Math.atan(p.grade) + Math.cos(hop) * Math.sign(Math.sin(hop) || 1) * 0.32, 'YXZ');
    }
    let n = 0;
    for (const c of ride.trail) {
      if (n >= 24) break;
      this.route.at(c.s, p);
      const k = Math.min(1, c.left * 1.6), w = this.world.lane(c.s, ride.me.lane);
      M.compose(P.set(p.x - Math.sin(p.heading) * w, p.y + 0.95 + Math.sin(this.time * 3 + c.s) * 0.08, p.z + Math.cos(p.heading) * w), Q.setFromAxisAngle(UP, this.time * 3.4 + c.s), S.setScalar(k));
      this.coins.setMatrixAt(n++, M);
    }
    this.coins.count = n; this.coins.visible = n > 0; if (n) this.coins.instanceMatrix.needsUpdate = true;
  }

  #moveCamera(me, pose, dt) {
    const v = VIEWS[this.view], cam = this.camera, route = this.route;
    // Kamera jedzie po tej samej drodze, więc nie wchodzi w zbocze na zakrętach.
    const b = route.at(me.s - Math.max(v.back, -20)), f = route.at(me.s + v.look);
    const lane = pose.x === undefined ? 0 : me.axis, side = v.side + lane * 0.75, { yaw, tilt } = this.look, away = smooth(0, 0.8, Math.abs(yaw));
    P.set(b.x - Math.sin(b.heading) * side, Math.max(b.y, pose.y - 0.4) + v.up, b.z + Math.cos(b.heading) * side);
    S.set(f.x - Math.sin(f.heading) * lane * 0.5, lerp(f.y, pose.y, 0.35) + v.lookUp, f.z + Math.cos(f.heading) * lane * 0.5);
    const k = this.fresh ? 1 : 1 - Math.exp(-dt * 7);
    // Przesunięcie do przodu bez opóźnienia, wygładzony tylko kształt ujęcia.
    if (!this.fresh) { this.eye.x += pose.x - this.lastX; this.eye.y += pose.y - this.lastY; this.eye.z += pose.z - this.lastZ; this.aim.x += pose.x - this.lastX; this.aim.y += pose.y - this.lastY; this.aim.z += pose.z - this.lastZ; }
    this.eye.lerp(P, k); this.aim.lerp(S, k);
    this.lastX = pose.x; this.lastY = pose.y; this.lastZ = pose.z; this.fresh = false;
    cam.position.copy(this.eye);
    cam.lookAt(this.view === 2 || this.view === 4 ? this.aim : this.#keep(pose));
    if (!this.calm && this.view < 2 && away < 1) this.#glance(me.s, 1 - away);
    const at = yaw ? this.#orbit(me.s, lane, side, yaw, away, b) : me.s - v.back;
    if (tilt) cam.rotateX(tilt);
    const g = this.world.ground(cam.position.x, cam.position.z, at, GROUND);
    cam.position.y = Math.max(cam.position.y, g.y + 1);
    cam.rotateZ(-pose.lean * 0.16);
    const rough = this.calm ? 0 : ({ bruk: 0.012, szuter: 0.007, snieg: 0.003 }[me.rough] ?? 0) * Math.min(1, me.v / 8);
    if (rough) { const t = this.time; cam.position.y += (Math.sin(t * 71) + 0.6 * Math.sin(t * 113)) * rough; cam.rotateZ(Math.sin(t * 83) * rough * 0.14); }
    const fov = Math.max(v.fov, wide(cam.aspect)) + clamp((me.v - 6) * 0.75, 0, 9);
    if (Math.abs(fov - cam.fov) > 0.05) { cam.fov += (fov - cam.fov) * Math.min(1, dt * 1.5); cam.updateProjectionMatrix(); }
  }
  /**
   * Palec obrócił kamerę o yaw. Krąży wokół kolarza, ale nie zjeżdża z jezdni, więc nie wchodzi w latarnie, drzewa ani domy.
   * away: 0, gdy patrzy prawie prosto, i 1, gdy już wyraźnie w bok. Zwraca miejsce kamery wzdłuż trasy.
   */
  #orbit(s, lane, side, yaw, away, from) {
    const cam = this.camera, { back } = VIEWS[this.view], { route, eye } = this, c = Math.cos(yaw), q = Math.sin(yaw), off = side - lane;
    const wide = Math.max(3.5, Math.abs(lane) + 1.6, Math.abs(side) * (1 - away)), w = clamp(lane - back * q + off * c, -wide, wide);
    // Trochę do tyłu, żeby kolarz nie zasłaniał tego, na co patrzysz, ale nie tak daleko, żeby uciekł z kadru.
    const at = s - back * c - off * q - Math.min(1.5, 0.5 * Math.abs(w - lane)) * Math.abs(q) * Math.min(1, cam.aspect);
    const x = eye.x - (from.x - Math.sin(from.heading) * side), z = eye.z - (from.z + Math.cos(from.heading) * side), y = eye.y - from.y, p = route.at(at, ORBIT);
    cam.position.set(p.x - Math.sin(p.heading) * w + x * (1 - away), p.y + y, p.z + Math.cos(p.heading) * w + z * (1 - away));
    cam.quaternion.premultiply(Q.setFromAxisAngle(UP, -yaw));
    return at;
  }
  /** Punkt, na który patrzy kamera. Na ostrym skrzyżowaniu spojrzenie zostaje przy kolarzu, żeby nie uciekł za brzeg ekranu. */
  #keep(pose) {
    const { aim, eye, camera: cam } = this, ax = aim.x - eye.x, az = aim.z - eye.z, rx = pose.x - eye.x, rz = pose.z - eye.z, off = Math.atan2(rx * az - rz * ax, rx * ax + rz * az), most = Math.atan(Math.tan((cam.fov * Math.PI) / 360) * cam.aspect * (cam.aspect < 1 ? 0.09 : 0.2)), free = most * 0.6, e = Math.abs(off); if (e <= free) return aim;
    const turn = Math.sign(off) * (free + (most - free) * Math.tanh((e - free) / (most - free))) - off, c = Math.cos(turn), s = Math.sin(turn); return S.set(eye.x + ax * c - az * s, aim.y, eye.z + ax * s + az * c);
  }
  /** Łagodne spojrzenie w stronę zabytku, tym wyżej, im jest wyższy. */
  #glance(s, share) {
    for (const q of this.route.sights) {
      const left = q.s - s; if (!q.tall || left > 170 || left < 4) continue;
      this.camera.updateMatrixWorld();
      const k = smooth(170, 95, left) * smooth(4, 34, left) * share, p = this.camera.worldToLocal(P.set(q.x, q.y, q.z)), dist = Math.hypot(p.x, p.z);
      this.camera.rotateY(-clamp(Math.atan2(p.x, -p.z) * 0.36, -0.2, 0.2) * k); this.camera.rotateX(clamp(Math.atan(q.tall / dist) * 0.3, 0, 0.2) * k);
    }
  }
  /** Kamera powtórki. at: skąd patrzy, to: na co, oba jako [metr trasy, pas, metry nad drogą]. */
  #film({ at, to, fov }) {
    const cam = this.camera, spot = ([s, lane, up], v) => { const p = this.route.at(s), w = this.world.lane(s, lane); return v.set(p.x - Math.sin(p.heading) * w, p.y + up, p.z + Math.cos(p.heading) * w); };
    spot(at, cam.position); cam.position.y = Math.max(cam.position.y, this.world.ground(cam.position.x, cam.position.z, at[0], GROUND).y + 0.5); cam.lookAt(spot(to, S));
    const want = Math.max(fov, wide(cam.aspect)); if (cam.fov !== want) { cam.fov = want; cam.updateProjectionMatrix(); }
  }
  nextCamera() { this.look.reset(); this.view = (this.view + 1) % VIEWS.length; return CAMERAS[this.view]; }

  whole = true; // czy w tej klatce są wszyscy kolarze

  /** Tło menu: kolarz jedzie sam, a kamera powoli go okrąża. */
  idle(rider, kit, dt) {
    this.time += dt; this.ftp = 200;
    Object.assign(rider, kit);
    rider.v = 7; rider.s += rider.v * dt; rider.crank += dt * 8.4; rider.cadence = 80; rider.power = 150;
    if (rider.s > this.route.length - 60) { rider.s = 60; this.fresh = true; }
    const pose = this.#pose(rider, dt);
    this.peloton.update([pose]); this.whole = true; this.ghostPack.update([]); this.#shine(pose, rider.v);
    this.hare.visible = false; this.coins.visible = false; this.course?.hide();
    // Kamera pływa po lewej stronie jezdni od tyłu do przodu i z powrotem. Trzyma się drogi, więc nie wchodzi w latarnie, drzewa ani domy.
    const a = 1.52 - 1.27 * Math.cos(this.time * 0.045 + 0.87), cam = this.camera, s = rider.s - Math.cos(a) * 7.2, b = this.route.at(s), w = Math.max(rider.axis - 1.3 - 4.2 * Math.sin(a), -3.3);
    cam.position.set(b.x - Math.sin(b.heading) * w, pose.y + 1.9 + Math.sin(this.time * 0.11) * 0.5, b.z + Math.cos(b.heading) * w);
    const g = this.world.ground(cam.position.x, cam.position.z, rider.s, GROUND);
    cam.position.y = Math.max(cam.position.y, g.y + 1.1);
    // Kolarz stoi w prawej części kadru, bo po lewej jest menu, a na dole tablica tygodnia.
    cam.lookAt(pose.x, pose.y + (innerWidth > innerHeight ? -0.35 : 1.1), pose.z);
    cam.rotateY(innerWidth > innerHeight ? 0.3 : 0);
    if (cam.fov !== 50) { cam.fov = 50; cam.updateProjectionMatrix(); }
    this.world.salvo = 0; this.world.update(cam, pose, this.time, rider.s);
    this.zoo.update(dt, rider, [rider], cam);
  }

  // ---------- garaż ----------
  /** Model kolarza w oknie `box`. Scena garażu powstaje przy pierwszym wejściu. */
  garage(box, kit) { return (this.salon ??= new Salon(this)).open(box, kit); }
  /** Ostrość garażu. Jedna postać to mało pracy, więc obraz jest ostrzejszy niż na trasie, a pamięć ogranicza liczba pikseli. */
  sharp() { const w = innerWidth; return Math.min(WIDTHS[this.mode === 'niska' ? 3 : Math.max(5, this.level)] / w, devicePixelRatio || 1, 2, Math.sqrt(2.8e6 / (w * innerHeight))); }

  // ---------- konfetti ----------
  #makeConfetti() {
    const n = 170, r = rng(8), g = new THREE.BufferGeometry(), from = [], speed = [], color = [];
    const palette = [0xffc400, 0xd7263d, 0x1f6fd1, 0x2a9d4b, 0xffffff].map(c => new THREE.Color(c));
    for (let i = 0; i < n; i++) {
      const side = i % 2 ? 1 : -1, c = r.pick(palette);
      from.push(r.range(-1, 1), 0, side * 5); speed.push(r.range(-2, 5), r.range(6, 13), -side * r.range(0.5, 5)); color.push(c.r, c.g, c.b);
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(from, 3)); g.setAttribute('speed', new THREE.Float32BufferAttribute(speed, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
    this.confetti = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: { t: { value: 99 } }, vertexColors: true, transparent: true,
      vertexShader: 'attribute vec3 speed; uniform float t; varying vec3 c; varying float a; void main(){ c = color; vec3 p = position + speed * (1.0 - exp(-t * 1.4)) / 1.0; p.y -= 1.7 * t * t * 0.7; p.x += sin(t * 5.0 + position.x * 30.0) * 0.25; a = smoothstep(4.5, 3.2, t); vec4 v = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * v; gl_PointSize = 130.0 / -v.z * (0.6 + 0.4 * abs(sin(t * 9.0 + speed.y * 7.0))); }',
      fragmentShader: 'varying vec3 c; varying float a; void main(){ gl_FragColor = vec4(c, a);\n#include <colorspace_fragment>\n}',
    }));
    this.confetti.frustumCulled = false; this.confetti.visible = false;
    this.world.scene.add(this.confetti);
  }
  celebrate(s) {
    const p = this.route.at(s);
    this.confetti.position.set(p.x, p.y, p.z); this.confetti.rotation.y = -p.heading;
    this.confetti.material.uniforms.t.value = 0; this.confetti.visible = true;
  }

  // ---------- zdjęcia ----------
  /** Zdjęcie w najbliższej klatce. how: gdzie stoi fotograf (opis w zdjecia.js), null: to, co widać na ekranie. done dostaje płótno. */
  photo(how, done) { this.wish = { how, done }; }
  #shoot({ how, done }) {
    const cam = this.camera, was = { p: cam.position.clone(), q: cam.quaternion.clone(), fov: cam.fov }, m = this.mine, p = this.route.at(how.s, {}), { width, height } = this.canvas;
    cam.position.set(p.x - Math.sin(p.heading) * how.lane, p.y + how.up, p.z + Math.cos(p.heading) * how.lane);
    cam.position.y = Math.max(cam.position.y, this.world.ground(cam.position.x, cam.position.z, how.s, GROUND).y + 0.5);
    // Kadr obejmuje kolarza od kół po kask i całą budowlę za nim.
    const { x, y, z } = cam.position, far = Math.hypot(m.x - x, m.z - z), low = Math.atan2(m.y - m.up - 0.3 - y, far) - 0.03; let yaw = Math.atan2(m.z - z, m.x - x), high = Math.atan2(m.y + 2.3 - y, far);
    if (how.sight) { const b = how.sight, to = Math.atan2(b.z - z, b.x - x) - yaw; high = Math.max(high, Math.atan2(b.y + (b.tall || 6) * 1.05 - y, Math.hypot(b.x - x, b.z - z))); yaw += clamp(Math.atan2(Math.sin(to), Math.cos(to)) * 0.45, -0.22, 0.22); }
    const fov = clamp(high - low + 0.05, 0.62, 1.4), tilt = low + fov / 2;
    cam.lookAt(x + Math.cos(yaw) * Math.cos(tilt), y + Math.sin(tilt), z + Math.sin(yaw) * Math.cos(tilt));
    cam.fov = (Math.atan(Math.tan(fov / 2) * height / cropOf(width, height).h) * 360) / Math.PI; cam.updateProjectionMatrix();
    this.renderer.render(this.world.scene, cam); if (this.detail > 2) this.#glow();
    try { done(this.canvas); } finally { cam.position.copy(was.p); cam.quaternion.copy(was.q); cam.fov = was.fov; cam.updateProjectionMatrix(); }
  }

  render(dt) {
    // Zdjęcie czeka klatkę, jeśli kogoś w tej nie narysowano.
    const late = this.wish?.how && !this.whole, wish = late ? null : this.wish; if (!late) this.wish = null;
    if (wish?.how) this.#shoot(wish);
    if (this.confetti.visible) { const u = this.confetti.material.uniforms.t; u.value += dt; if (u.value > 4.5) this.confetti.visible = false; }
    this.world.work(this.detail > 1 ? 3 : 2);
    this.renderer.render(this.world.scene, this.camera);
    if (this.detail > 2) this.#glow();
    if (wish && !wish.how) wish.done(this.canvas);
  }
  /** Poświata i smugi światła. W mieście świecą neony, a w dzień słońce. */
  #glow() {
    const { look, air, weather } = this.world, S = P.copy(shared.uSunDir.value), ahead = S.dot(this.camera.getWorldDirection(Q3));
    S.multiplyScalar(1000).add(this.camera.position).project(this.camera);
    const beam = look.night ? 0 : clamp((ahead - 0.45) * 2.2, 0, 1) * (look.haze ? 0.95 : 0.8) * (weather ? 0.55 : 1) * (1 - smooth(0.4, 0.85, air.grey)); // w dzień wachlarz promieni rysuje już samo niebo
    (this.glow ??= new Glow(this.renderer)).draw(Q3.set(S.x * 0.5 + 0.5, S.y * 0.5 + 0.5, beam), look.night ? { power: 0.95, from: 0.55 } : { power: 0.42 - 0.14 * air.damp, from: look.ground.a > 0xd0d0d0 ? 0.92 : 0.82 + 0.1 * air.damp });
  }

  /** Pozycja nad głową kolarza na ekranie, do etykiet z imionami. */
  labelAt(r, v) {
    const a = this.anim.get(r);
    if (!a) return false;
    P.set(a.x, a.y + 2.05, a.z);
    const dist = P.distanceTo(this.camera.position);
    P.project(this.camera);
    v.x = (P.x * 0.5 + 0.5) * innerWidth; v.y = (-P.y * 0.5 + 0.5) * innerHeight; v.d = dist;
    return P.z < 1 && Math.abs(P.x) < 1 && Math.abs(P.y) < 1;
  }
}
const BIKES = [0x2a2d30, 0xc8202f, 0x12b5a6, 0xf2f2ee, 0xffb800, 0x3a4fb5, 0x7d4be0];
const M = new THREE.Matrix4(), P = new THREE.Vector3(), S = new THREE.Vector3(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), Q3 = new THREE.Vector3(), GROUND = {}, ORBIT = {};
export { shared };
