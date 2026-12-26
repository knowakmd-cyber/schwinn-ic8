// Zwierzęta w ruchu: sarny przebiegają przez drogę, gęsi schodzą z asfaltu, pies biegnie obok, ptaki zrywają się i krążą.
// To tylko widok. Nic tutaj nie zmienia prędkości, wyniku ani punktów.

import * as THREE from 'three';
import { clamp, hash, lerp, put, rng, smooth } from './util.js';
import { COATS } from './look.js';
import { CITY_BIRDS, CITY_MEET } from './miasta.js';
import { modelFor } from './props.js';
import { propMaterial } from './materials.js';

/** Kogo można spotkać: [zachowanie, zwierzę, jak często]. */
export const MEET = {
  laki: [['bieg', 'sarna', 3], ['stado', 'golab', 3], ['obok', 'pies', 2], ['spacer', 'ges', 3], ['galop', 'kon', 2], ['bieg', 'kot', 1]],
  tatry: [['spacer', 'sheep', 4], ['bieg', 'jelen', 2], ['bieg', 'kozica', 2], ['obok', 'pies', 2], ['stado', 'golab', 1], ['bieg', 'wiewiorka', 1]],
  wybrzeze: [['stado', 'mewa', 4], ['bieg', 'kot', 3], ['obok', 'pies', 2], ['spacer', 'ges', 1]],
  jesien: [['bieg', 'jelen', 3], ['bieg', 'lis', 2], ['bieg', 'wiewiorka', 2], ['stado', 'golab', 2], ['bieg', 'daniel', 2], ['obok', 'pies', 1]],
  kanion: [['galop', 'kon', 4], ['stado', 'golab', 2], ['bieg', 'lis', 2]],
  zima: [['bieg', 'jelen', 3], ['bieg', 'lis', 2], ['stado', 'wrona', 2], ['obok', 'pies', 1]],
  miasto: [['stado', 'golab', 4], ['bieg', 'kot', 3], ['obok', 'pies', 2]],
  sady: [['bieg', 'sarna', 2], ['spacer', 'kaczka', 3], ['spacer', 'ges', 1], ['stado', 'golab', 2], ['obok', 'pies', 2], ['galop', 'kon', 1], ['bieg', 'kot', 1]],
  ...CITY_MEET,
};
/** Kto lata nad trasą: klucz to szyk, krążenie albo jaskółki, wartość to kolor i rozpiętość skrzydeł. */
export const SKY = {
  laki: { klucz: [0x8d8478, 1.7], kolo: [0xf4f1ea, 2], jaskolki: [0x232a3d, 0.36] }, tatry: { kolo: [0x5a4030, 2.1] }, wybrzeze: { kolo: [0xf7f8f8, 1.25], klucz: [0xf4f4f2, 1.2] },
  jesien: { klucz: [0x9a9da0, 1.9], kolo: [0x6a4a30, 1.5] }, kanion: { kolo: [0x2c211d, 2.2] }, zima: { kolo: [0x1d1f26, 1.1] }, miasto: { jaskolki: [0x8f96b8, 0.6] }, sady: { klucz: [0xb9bcc0, 1.9], jaskolki: [0x232a3d, 0.36] }, ...CITY_BIRDS,
};
/** Prędkość biegu, długość kroku, wysokość skoku, gdzie czeka i dokąd biegnie (metry od osi drogi), ile sztuk, skala. */
const RUN = {
  sarna: [9.5, 2.5, 0.3, 12, 60, [1, 3], 1], daniel: [9.5, 2.6, 0.3, 12, 60, [2, 3], 1], jelen: [9.5, 3, 0.3, 13, 60, [1, 2], 1], kozica: [8, 1.9, 0.28, 11, 50, [2, 3], 1],
  lis: [6.5, 1.2, 0.09, 9.5, 40, [1, 1], 1.1], wiewiorka: [4, 0.55, 0.07, 5.8, 12, [1, 1], 1.15], kot: [5.2, 0.9, 0.07, 6, 11, [1, 1], 1.05],
};
/** Ptaki, które na ziemi i w powietrzu wyglądają inaczej: [na ziemi, kolory, skala, rozpiętość]. */
const FLOCK = { golab: ['golab', null, 1.15, 0.7], mewa: ['golab', [0xf7f8f8, 0xe9edf0], 1.6, 1.15], wrona: ['golab', [0x1d1f26, 0x2a2c34], 1.5, 0.95] };
const WALK = { ges: [1.1, 0.4, [4, 6]], kaczka: [1.15, 0.24, [4, 7]], sheep: [1, 0.7, [3, 5]] };
const SEEN = 300, TAU = Math.PI * 2, MAX = 14, BIRDS = 44;

/**
 * Plan spotkań na trasie. Ta sama trasa daje te same spotkania.
 * Omija bramy, sprinty, mosty i budowle, a dwa kolejne spotkania dzieli co najmniej 260 m.
 */
export function encounters(route) {
  const r = rng(hash(`${route.seed}/zwierzeta`)), list = [], menu = MEET[route.biome] ?? [], total = menu.reduce((n, q) => n + q[2], 0);
  const busy = [[0, 110], [route.length, 160], ...route.sprints.flatMap(p => [[p.s0, 80], [p.s1, 80]]), ...route.climbs.map(c => [c.s1, 80]), ...route.forks.map(f => [f.s + 40, 110]), ...route.rivers.map(q => [q.s, q.span + 45]), ...route.sights.map(q => [q.s, (q.len ?? 40) / 2 + 45])];
  let last = '';
  for (let s = 190 + r() * 120; s < route.length - 170; s += 260 + r() * 260) {
    while (busy.some(([at, near]) => Math.abs(s - at) < near)) s += 20;
    if (s > route.length - 170) break;
    let pick;
    for (let i = 0; i < 6 && (!pick || pick[1] === last); i++) { let k = r() * total; pick = menu.find(q => (k -= q[2]) < 0) ?? menu[0]; }
    last = pick[1];
    list.push({ s, act: pick[0], kind: pick[1], side: route.biome === 'wybrzeze' || r() < 0.5 ? 1 : -1, seed: Math.floor(r() * 1e9) });
  }
  return list;
}

const M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), E = new THREE.Euler(0, 0, 0, 'YZX'), C = new THREE.Color(), at = {};
/** Najkrótszy obrót z kąta a do b. */
const turn = (a, b, k) => a + (((b - a + Math.PI) % TAU + TAU) % TAU - Math.PI) * k;

export class Zoo {
  constructor(world) {
    this.world = world; this.mat = propMaterial({}, 'zwierz'); this.mesh = new Map(); this.active = []; this.plan = []; this.sky = []; this.time = 0;
  }

  setRoute(route) {
    this.route = route; this.plan = encounters(route); this.active.length = 0; this.next = 0; this.time = 0; this.quiet = undefined;
    const r = this.r = rng(route.seed + 77), wild = SKY[route.biome] ?? {};
    // Każda formacja pojawia się co jakiś czas przed kolarzem i odlatuje.
    this.sky = Object.entries(wild).map(([form, [color, span]], i) => ({ form, color, span, wait: 3 + i * 14 + r() * 10, birds: [] }));
    this.#meshes(true);
  }
  /** Za rozjazdem droga jest inna, więc i spotkania. */
  reroute(s0) { this.plan = [...this.plan.filter(q => q.s < s0), ...encounters(this.route).filter(q => q.s >= s0)]; this.#meshes(false); }
  #meshes(clean) {
    const kinds = new Set(this.sky.length ? ['ptak'] : []);
    for (const q of this.plan) { kinds.add(FLOCK[q.kind]?.[0] ?? q.kind); if (q.act === 'stado') kinds.add('ptak'); }
    if (clean) for (const [kind, set] of this.mesh) if (!kinds.has(kind)) { for (const m of set) { this.world.scene.remove(m); m.dispose(); } this.mesh.delete(kind); }
    for (const kind of kinds) if (!this.mesh.has(kind)) this.mesh.set(kind, [0, 1, 2].map(level => this.#mesh(kind, level, kind === 'ptak' ? BIRDS : MAX)));
  }
  #mesh(kind, level, max) {
    const geo = modelFor(kind, level), own = new THREE.BufferGeometry().setIndex(geo.index); // siatka wspólna, ruch osobny
    for (const k in geo.attributes) own.setAttribute(k, geo.attributes[k]);
    own.setAttribute('iMove', new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage));
    const m = new THREE.InstancedMesh(own, this.mat, max);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3).fill(1), 3);
    m.frustumCulled = false; m.count = 0; m.visible = false; m.castShadow = level < 2; m.userData.max = max;
    this.world.scene.add(m);
    return m;
  }

  /** me i riders mają pole s (metry trasy) i v (prędkość). */
  update(dt, me, riders, camera) {
    if (!this.route) return;
    this.time += dt; this.eye = camera.position; this.few = this.world.detail < 1;
    for (const set of this.mesh.values()) for (const m of set) m.count = 0;
    while (this.next < this.plan.length && this.plan[this.next].s < me.s + SEEN) { const q = this.plan[this.next++]; if (q.s > me.s + 40) this.#spawn(q); }
    for (const q of this.active) this[`_${q.act}`](q, dt, me, riders);
    this.active = this.active.filter(q => !q.done && q.s > me.s - (q.act === 'galop' || q.act === 'obok' ? 260 : 70));
    this.#heaven(dt, me);
    for (const set of this.mesh.values()) for (const m of set) {
      m.visible = m.count > 0;
      if (m.visible) m.instanceMatrix.needsUpdate = m.geometry.attributes.iMove.needsUpdate = true;
    }
  }

  /** Rysuje jedno zwierzę. gait: faza kroku, amp: zamach nóg, head: schylenie głowy, wing: kąt skrzydeł. */
  #draw(kind, x, y, z, heading, { scale = 1, color = 0xffffff, gait = 0, amp = 0, head = 0, wing = 0, pitch = 0, roll = 0 }) {
    const d = Math.hypot(x - this.eye.x, y - this.eye.y, z - this.eye.z) / Math.max(scale, 0.7), set = this.mesh.get(kind);
    if (!set || d > 420) return;
    const m = set[d > 75 ? 2 : d > 24 || this.few ? 1 : 0], i = m.count;
    if (i >= m.userData.max) return;
    M.compose(P.set(x, y, z), Q.setFromEuler(E.set(roll, -heading, pitch)), S.setScalar(scale)); m.setMatrixAt(i, M);
    C.set(color); put(m.instanceColor, i, C.r, C.g, C.b); m.geometry.attributes.iMove.setXYZW(i, gait, amp, head, wing); m.count++;
  }
  /** Zwierzę stojące na ziemi: s i w to miejsce wzdłuż drogi i w bok, face to kierunek względem drogi. */
  #stand(kind, a, move, lift = 0) {
    const p = this.world.foot(a.s, a.w, at);
    this.#draw(kind, p.x, p.y + lift, p.z, p.heading + a.face, { scale: a.scale, color: a.color, ...move });
  }

  #spawn(q) {
    const r = rng(q.seed), { side } = q, coat = COATS[q.kind], tint = () => (coat ? r.pick(coat) : 0xffffff), herd = (n, f) => Array.from({ length: n }, (_, i) => f(i));
    if (q.act === 'bieg') {
      const [, , , from, to, [lo, hi], scale] = RUN[q.kind];
      q.to = this.world.room(q.s, to); if (!this.#gap(q, Math.min(20, q.to), 1.1)) return;
      q.pack = herd(r.int(lo, hi), i => ({ s: q.s + (i ? r.range(-1.6, 1.6) : 0), w: side * (from + i * 2.2), face: r.range(-0.6, 0.6) + (side > 0 ? 2.4 : -2.4), scale: scale * (i && hi > 1 ? r.range(0.72, 0.95) : 1), color: tint(), late: i * 0.35, gait: r() * 6, v: 0, graze: r() * 9 }));
    } else if (q.act === 'stado') {
      const [, colors, scale] = FLOCK[q.kind];
      q.pack = herd(this.few ? 6 : r.int(8, 13), () => ({ s: q.s + r.range(-3.5, 3.5), w: r.range(-2.9, 2.9), face: r() * TAU, scale: scale * r.range(0.9, 1.1), color: r.pick(colors ?? COATS.golab), late: r() * 0.35, gait: r() * 6, peck: r() * 6, step: r() * 4 }));
    } else if (q.act === 'spacer') {
      const [scale, , [lo, hi]] = WALK[q.kind], small = q.kind !== 'sheep'; if (!this.#gap(q, 8, small ? 1.4 : 2.6)) return;
      q.pack = herd(r.int(lo, hi), i => ({ s: q.s + (small ? r.range(-0.35, 0.35) + i * 0.15 : r.range(-2.6, 2.6)), w: -side * (small ? i * 0.85 - 1.4 : r.range(-2.6, 2.6)), face: side * Math.PI / 2, scale: scale * (small && i > 1 ? 0.55 : r.range(0.92, 1.08)), color: 0xffffff, gait: r() * 6, goal: side * (5.6 + (small ? r() * 0.6 : r() * 2.4)), v: 0 }));
    } else if (q.act === 'obok') q.pack = [{ s: q.s, w: side * (this.world.town ? 3.3 : 5.6), face: -side * Math.PI / 2, scale: r.range(0.95, 1.2), color: tint(), gait: 0, v: 0, energy: r.range(9, 14) }];
    else q.pack = herd(r.int(3, 5), i => ({ s: q.s - i * 3.6 + r() * 2, w: side * (15.5 + (i % 2) * 4 + r() * 2), face: r.range(-0.7, 0.7), scale: r.range(0.94, 1.06), color: tint(), gait: r() * 6, v: 0, own: r.range(-0.6, 0.6), graze: r() * 9 }));
    if (q.act === 'galop') q.walls = this.world.obstacles(q.s - 40, q.s + 240, 40).filter(o => Math.sign(o.w) === side && Math.abs(o.w) > 8);
    this.active.push(q);
  }

  /** Szuka w pobliżu przejścia przez drogę, na którym nic nie stoi, i przesuwa tam spotkanie. */
  #gap(q, wide, half) {
    const walls = this.world.obstacles(q.s - 46, q.s + 46, wide);
    for (let k = 0; k <= 48; k++) { const d = Math.ceil(k / 2) * (k % 2 ? 1.5 : -1.5); if (!walls.some(o => Math.abs(o.s - q.s - d) < o.r + half)) { q.s += d; return true; } }
    return false;
  }

  /** Czas do przyjazdu najbliższego kolarza w to miejsce i odległość do niego. */
  #coming(s, riders) {
    let time = 99, gap = 1e3, near = 1e3;
    for (const o of riders) { const d = s - o.s; if (d > -1.5 && d < gap) { gap = d; time = Math.max(d, 0) / Math.max(o.v, 1.5); } near = Math.min(near, Math.abs(d)); }
    return { time, gap, near };
  }

  // ---------- zachowania ----------
  /** Czeka na poboczu i przebiega przed kolarzem, gdy zdąży. Jeśli jest za ciasno, ucieka od drogi. */
  _bieg(q, dt, me, riders) {
    const [speed, stride, hop, from] = RUN[q.kind], { to } = q, { time, gap, near } = this.#coming(q.s, riders), clear = (from + 5) / speed + q.pack.length * 0.35;
    if (!q.go) {
      if (gap > 12 && time < clear + 1.6 && time > clear + 0.35 && q.s > me.s) { q.go = 1; q.dir = -q.side; } else if (near < 14) { q.go = 1; q.dir = q.side; }
      if (q.go) q.t = 0;
    } else q.t += dt;
    for (const a of q.pack) {
      const alert = smooth(95, 60, gap);
      if (q.go && q.t > a.late) {
        const off = Math.abs(a.w) > to, small = to < 15;
        a.v += ((off && small ? 0 : speed) - a.v) * Math.min(1, dt * 5); a.w += q.dir * a.v * dt; a.s += Math.sin(a.graze) * a.v * 0.12 * dt;
        a.face = turn(a.face, q.dir * Math.PI / 2 - Math.sin(a.graze) * q.dir * 0.12, Math.min(1, dt * 9)); a.gait += (a.v / stride) * TAU * dt;
        if (off && !small) continue; // zniknęło między drzewami
        const k = a.v / speed, air = Math.max(0, Math.sin(a.gait));
        this.#stand(q.kind, a, { gait: a.gait, amp: 0.85 * k, head: 0.12 * k, pitch: Math.cos(a.gait) * 0.13 * k }, air * hop * k * a.scale);
      } else this.#stand(q.kind, a, { head: (1 - alert) * 1.5 * smooth(-0.2, 0.3, Math.sin(this.time * 0.5 + a.graze)) });
    }
  }

  /** Ptaki dziobią asfalt i zrywają się przed pierwszym kolarzem. */
  _stado(q, dt, me, riders) {
    const { time, near } = this.#coming(q.s, riders), [ground, , , span] = FLOCK[q.kind];
    if (!q.go && (time < 1.7 || near < 9)) { q.go = 1; q.t = 0; }
    if (q.go) q.t += dt;
    let left = 0;
    for (const a of q.pack) {
      if (!q.go || q.t < a.late) {
        left++;
        // Drobne kroczki w losową stronę i dziobanie.
        const walk = Math.sin(this.time * 0.9 + a.step) > 0.55;
        if (walk) { a.gait += dt * 13; a.s += Math.cos(a.face) * 0.35 * dt; a.w = clamp(a.w + Math.sin(a.face) * 0.35 * dt, -3.1, 3.1); a.face += Math.sin(this.time * 0.7 + a.peck) * dt; }
        this.#stand(ground, a, { gait: a.gait, amp: walk ? 0.5 : 0, head: walk ? 0 : 1.3 * smooth(0.1, 0.8, Math.sin(this.time * 3.1 + a.peck)) });
        continue;
      }
      if (!a.p) { const p = this.world.foot(a.s, a.w, at), h = p.heading + (a.w + (a.peck - 3) * 0.25) * 0.42; a.p = [p.x, p.y + 0.15, p.z]; a.h = h; a.v = 5 + a.step * 0.7; a.up = 2.6 + a.peck * 0.35; a.h2 = h + Math.sign(a.w || 1) * (0.5 + a.late * 2.4); }
      const t = q.t - a.late;
      if (t > 7) continue;
      left++;
      a.h = turn(a.h, a.h2, dt * 0.8); a.v += dt * 1.6;
      a.p[0] += Math.cos(a.h) * a.v * dt; a.p[2] += Math.sin(a.h) * a.v * dt; a.p[1] += a.up * (0.75 + 0.4 * Math.cos(t * 0.9)) * dt;
      this.#draw('ptak', ...a.p, a.h, { scale: span * lerp(0.75, 1, Math.min(1, t * 3)), color: a.color, wing: Math.sin((t + a.late) * 27) * 0.95 + 0.15, pitch: 0.3 * Math.max(0, 1 - t / 4), roll: 0.2 * Math.sin(t * 2 + a.peck) });
    }
    q.done = !left;
  }

  /** Owce i gęsi idą przez drogę. Im bliżej kolarz, tym szybciej schodzą, więc zawsze zdążą. */
  _spacer(q, dt, me, riders) {
    const { time } = this.#coming(q.s, riders), [, stride] = WALK[q.kind];
    for (const a of q.pack) {
      const dir = Math.sign(a.goal), rest = Math.max(0, (4.5 - a.w * dir)), there = a.w * dir >= Math.abs(a.goal);
      const want = there ? 0 : time < 12 ? clamp(rest / Math.max(time - 1.1, 0.35), 0.5, 5) : Math.abs(a.w) > 3.2 || q.kind !== 'sheep' ? 0.12 : 0;
      a.v += (want - a.v) * Math.min(1, dt * 4); a.w += dir * a.v * dt; a.gait += (a.v / stride / a.scale) * TAU * 0.5 * dt;
      const calm = 1 - clamp(a.v * 2, 0, 1);
      this.#stand(q.kind, a, { gait: a.gait, amp: Math.min(0.62, a.v * 0.5), head: calm * (q.kind === 'sheep' ? 1.4 : 1.1) * smooth(-0.1, 0.4, Math.sin(this.time * 0.8 + a.gait + a.s * 3)), roll: q.kind === 'sheep' ? 0 : Math.sin(a.gait) * 0.09 * (1 - calm) }, Math.abs(Math.sin(a.gait)) * 0.03 * (1 - calm));
    }
  }

  /** Pies wita kolarza i biegnie poboczem, dopóki ma siłę. */
  _obok(q, dt, me) {
    const a = q.pack[0], gap = a.s - me.s;
    if (!q.go && gap < 16) q.go = 1;
    if (q.go && a.energy > 0) {
      a.energy -= dt; const want = clamp(me.v + (me.s + 2.2 - a.s) * 0.7, 0, 12.5);
      a.v += (want - a.v) * Math.min(1, dt * 2.6);
    } else a.v += (0 - a.v) * Math.min(1, dt * 1.4);
    a.s += a.v * dt; q.s = Math.max(q.s, a.s); a.gait += (a.v / 1.55) * TAU * dt;
    const k = clamp(a.v / 6, 0, 1), blocked = this.route.rivers.some(o => Math.abs(o.s - a.s) < o.span + 14) || this.route.sights.some(o => Math.abs(o.s - a.s) < (o.len ?? 30) / 2 + 12);
    if (blocked) a.energy = 0;
    a.w += (q.side * (this.world.town ? 3.3 : k > 0.1 ? 4.95 : 5.6) - a.w) * Math.min(1, dt * 2);
    a.face = turn(a.face, k > 0.08 ? 0 : -q.side * Math.PI / 2, Math.min(1, dt * 6));
    this.#stand('pies', a, { gait: a.gait, amp: k < 0.03 ? 0 : 0.35 + 0.55 * k, head: k > 0.1 ? 0.1 : 0.12 * Math.sin(this.time * 2), pitch: Math.cos(a.gait) * 0.12 * k }, Math.max(0, Math.sin(a.gait)) * 0.13 * k);
    if (blocked && gap < -30) q.done = true;
  }

  /** Tabun rusza, gdy kolarz jest blisko, i galopuje równolegle, omijając drzewa. */
  _galop(q, dt, me) {
    const lead = q.pack[0];
    if (!q.go && lead.s - me.s < 46) { q.go = 1; q.t = 0; }
    if (q.go) q.t += dt;
    const over = q.t > 17;
    for (const a of q.pack) {
      const run = q.go && !over ? clamp(me.v + 1.2 + a.own + (me.s + 27 - lead.s) * 0.12, 7, 15) : 0;
      a.v += (run - a.v) * Math.min(1, dt * 1.3); a.s += a.v * dt; a.gait += (a.v / 3.6) * TAU * dt;
      let push = 0;
      if (a.v > 1) for (const o of q.walls) { const ahead = o.s - a.s, d = a.w - o.w; if (ahead > -3 && ahead < 26 && Math.abs(d) < o.r + 2.4) push += (d >= 0 ? 1 : -1) * (o.r + 2.4 - Math.abs(d)) * (1 - Math.max(ahead, 0) / 30); }
      const dw = clamp(push * 1.6, -3.4, 3.4) * clamp(a.v / 8, 0, 1); a.w = q.side * Math.max(11, Math.abs(a.w + dw * dt));
      const k = clamp(a.v / 9, 0, 1);
      a.face = turn(a.face, a.v > 0.6 ? Math.atan2(dw, Math.max(a.v, 1)) : a.face, Math.min(1, dt * 4));
      this.#stand('kon', a, { gait: a.gait, amp: 0.8 * k, head: k > 0.05 ? 0.12 + 0.1 * Math.sin(a.gait) * k : 1.15 * smooth(-0.2, 0.3, Math.sin(this.time * 0.4 + a.graze)), pitch: Math.cos(a.gait) * 0.1 * k }, Math.max(0, Math.sin(a.gait)) * 0.24 * k);
      if (a.v > 1) q.s = Math.max(q.s, a.s);
    }
    if (this.route.rivers.some(o => Math.abs(o.s - lead.s) < o.span + 40) && q.go) q.t = Math.max(q.t, 18);
  }

  // ---------- niebo ----------
  #heaven(dt, me) {
    const { route, world } = this;
    for (const f of this.sky) {
      if (!f.birds.length) {
        f.wait -= dt;
        if (f.wait > 0 || world.look.rain === 1 || (this.few && f.form !== 'kolo')) continue;
        const r = this.r, p = route.at(Math.min(me.s + (f.form === 'jaskolki' ? 45 : 170), route.length)), side = world.look.sea ? -1 : r() < 0.5 ? -1 : 1;
        f.t = 0; f.h = p.heading; f.x = p.x; f.y = p.y; f.z = p.z; f.side = side;
        if (f.form === 'klucz') { f.h = p.heading + side * r.range(0.35, 0.8); f.y += r.range(30, 44); f.x -= Math.cos(f.h) * 70; f.z -= Math.sin(f.h) * 70; f.life = 34; f.birds = Array.from({ length: r.int(7, 11) }, (_, i) => ({ k: Math.ceil(i / 2) * (i % 2 ? 1 : -1), beat: r() * 6 })); }
        else if (f.form === 'kolo') { f.x += -Math.sin(p.heading) * side * 26; f.z += Math.cos(p.heading) * side * 26; f.y += r.range(20, 32); f.life = 60; f.birds = Array.from({ length: route.biome === 'wybrzeze' ? r.int(4, 6) : r.int(1, 3) }, (_, i) => ({ k: i, beat: r() * 6, R: r.range(12, 24), up: i * 3.2, w: (r() < 0.5 ? -1 : 1) * r.range(0.32, 0.45) })); }
        else { f.life = 26; f.birds = Array.from({ length: r.int(5, 8) }, () => ({ beat: r() * 6, a: r.range(0.5, 1), b: r.range(0.7, 1.4), c: r() * 6 })); }
      }
      f.t += dt;
      const o = route.place ? route.at(me.s, at) : null, gone = o ? (o.x - f.x) * Math.cos(o.heading) + (o.z - f.z) * Math.sin(o.heading) : me.s - route.sAtX(f.x);
      if (f.t > f.life || (f.form === 'kolo' && gone > 60)) { f.birds = []; f.wait = this.r.range(14, 40); continue; }
      const { span: scale, color, t } = f;
      if (f.form === 'klucz') { f.x += Math.cos(f.h) * 12.5 * dt; f.z += Math.sin(f.h) * 12.5 * dt; }
      for (const b of f.birds) {
        if (f.form === 'klucz') {
          const back = Math.abs(b.k) * 1.7, out = b.k * 1.5, sway = Math.sin(t * 0.7 + b.beat) * 0.35;
          this.#draw('ptak', f.x - Math.cos(f.h) * back - Math.sin(f.h) * (out + sway), f.y + sway * 0.6, f.z - Math.sin(f.h) * back + Math.cos(f.h) * (out + sway), f.h, { scale, color, wing: Math.sin(t * 7.5 + b.beat) * 0.55 + 0.1 });
        } else if (f.form === 'kolo') {
          // Szybowanie: skrzydła lekko uniesione, tylko czasem kilka machnięć.
          const a = b.beat + t * b.w, beat = smooth(0.8, 0.95, Math.sin(t * 0.55 + b.beat * 3)), x = f.x + Math.cos(a) * b.R, z = f.z + Math.sin(a) * b.R;
          this.#draw('ptak', x, f.y + b.up + Math.sin(t * 0.3 + b.beat) * 2.5, z, a + (b.w > 0 ? 1 : -1) * Math.PI / 2, { scale, color, wing: 0.2 + Math.sin(t * 9) * 0.5 * beat, roll: b.w > 0 ? 0.42 : -0.42 });
        } else {
          // Jaskółki śmigają nad drogą przed kolarzem.
          const path = u => [me.s + 26 + Math.sin(u * b.a + b.c) * 19, Math.sin(u * b.b + b.beat) * 11, 3.6 + Math.sin(u * 1.1 + b.c * 2) * 2.4], [s, w, up] = path(t), [s2, w2, up2] = path(t + 0.06), p = route.at(clamp(s, 0, route.length)), h = p.heading;
          const vx = me.v + (s2 - s) / 0.06, vw = (w2 - w) / 0.06;
          this.#draw('ptak', p.x - Math.sin(h) * w, p.y + up, p.z + Math.cos(h) * w, h + Math.atan2(vw, vx), { scale, color, wing: Math.sin(t * 24 + b.beat) * 0.7 * smooth(-0.3, 0.3, Math.sin(t * 2.3 + b.beat)) + 0.1, pitch: clamp((up2 - up) / 0.06 / 14, -0.5, 0.5), roll: clamp(vw * 0.05, -0.7, 0.7) });
        }
      }
    }
  }
}
