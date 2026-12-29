// Świat 3D: teren i ozdoby w kawałkach po 96 m, budowane z wyprzedzeniem po trochu w każdej klatce.
// Kawałki są używane ponownie, więc w czasie jazdy nie przybywa pamięci i nie ma przycięć.

import * as THREE from 'three';
import { clamp, fbm, hash, lerp, noise2, rng, smooth } from './util.js';
import { COATS, FAUNA, FOLK, LEAFY, SMALL, SHADOW, SPOT, GRASSY, ALIGNED, lookFor, sceneProps, scenesFor } from './look.js';
import { SIGHTS, riverBend } from './plan.js';
import { LANDMARKS, MOUNTAIN, TALL } from './miasta.js';
import { bridge, structure, water } from './budowle.js';
import { Colliders, define, shape } from './kolizje.js';
import { Place, placeLook } from './okolica.js';
import { Beams, Rain, Snow, Splash } from './opady.js';
import { fairLook, palettes, weatherOf } from './pogoda.js';
import { Fireworks } from './fajerwerki.js';
import { EDGE, STOCK, Town, crossRoad, isVehicle, paintStreets, signsTexture } from './ulice.js';
import { Builder, box, model, modelFor, tube } from './props.js';
import './postacie.js'; // dopisuje modele kibiców i zwierząt
import './domy.js';     // a ten domy, skały i duże ozdoby
import { GRADE, bannerTexture, checkerTexture, cloudTexture, gradeUniforms, grassMaterial, groundMaterial, groundTexture, leafTexture, noiseTexture, paintedMaterial, paveTexture, propMaterial, radarTexture, ridgeMaterial, roadMaterial, roadTexture, shared, spotMaterial, spriteTexture, stoneTexture, streetMaterial, treeMaterial, walkTexture } from './materials.js';

const CH = 96;                 // długość kawałka wzdłuż osi X
const ROWS = 16;               // odstęp wierzchołków 6 m
const HALF = [0, 2.2, 4.4, 6.8, 9.6, 13, 18, 25, 34, 46, 62, 84, 112, 146, 188, 238, 298, 368, 450, 545, 660];
const COLS = [...HALF.slice(1).reverse().map(v => -v), ...HALF];
const NC = COLS.length;
const AHEAD = 9, BEHIND = 1;
const FOG_FAR = 860;
const ROAD_STEPS = 64;
const SEA_Y = -5;
const ROAD = 3.4;              // połowa szerokości asfaltu
const POST = ROAD + 1.55, RAIL = ROAD + 1, BEND = ROAD + 2.55, STONE = ROAD + 1.5; // jak daleko od osi stoją słupki, bariery, tablice i kamienie z kilometrami: na trawie, a nie na krawędzi asfaltu
const STRIP = [[-4.7, -0.62], [-3.8, -0.05], [0, 0.03], [3.8, -0.05], [4.7, -0.62]]; // przekrój drogi: [w bok, w dół]
const RS = STRIP.length, TOWN_RS = 7; // w mieście jezdnia sięga krawężnika, a ten przy zatokach parkingowych jest dalej
const MOVING = { wiadukt: 'pociag', estakada: 'auta' };
const PI4 = Math.PI / 4;
const KERB = 0.09;              // o tyle chodnik jest wyżej niż jezdnia

/** Najmniejsza kula wokół n egzemplarzy. Dzięki niej karta nie rysuje tego, co jest za plecami albo za rogiem kadru. */
function around(m, n) {
  const a = m.instanceMatrix.array, g = m.geometry; if (!g.boundingSphere) g.computeBoundingSphere();
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity, big = 0;
  for (let i = 0, o = 0; i < n; i++, o += 16) {
    const x = a[o + 12], y = a[o + 13], z = a[o + 14]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z;
    big = Math.max(big, a[o] ** 2 + a[o + 1] ** 2 + a[o + 2] ** 2, a[o + 4] ** 2 + a[o + 5] ** 2 + a[o + 6] ** 2, a[o + 8] ** 2 + a[o + 9] ** 2 + a[o + 10] ** 2);
  }
  // Zapas jest na gałęzie i ręce, które rusza cieniowanie, oraz na prostszy model z daleka.
  if (n) m.boundingSphere.set(tmpP.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2 + (g.boundingSphere.center.length() + g.boundingSphere.radius) * Math.sqrt(big) * 1.15 + 1);
}

const c1 = new THREE.Color(), c2 = new THREE.Color(), tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler();
const tmpP = new THREE.Vector3(), tmpS = new THREE.Vector3(), axisX = new THREE.Vector3(), axisY = new THREE.Vector3(), SLOPE = { x: 0, z: 0 }, FOOT = {}, DECK = {}, SITE = {};

/** Gdzie stoją kibice: od i do ilu metrów względem bramy, i co ile metrów. */
const CROWD = { meta: [-80, 26, 2.4], start: [-8, 45, 3], premia: [-50, 8, 3], koniec: [-30, 8, 4] };

/** Gdzie jeszcze szukać miejsca, gdy wylosowane jest zajęte: [kroki wzdłuż drogi, metry od niej]. */
const ONCE = [[0, 0]], ALONG = [0, 1, -1, 2, -2, 3, -3, 4, -4, 6, -6].map(v => [v, 0]);
const AROUND = [[0, 0], [0, -0.6], [0, -1.2], [0, -1.8], [1, 0], [-1, 0], [1, -0.6], [-1, -0.6], [1, -1.2], [-1, -1.2], [2, -0.6], [-2, -0.6], [2, -1.8], [-2, -1.8], [3, -0.6], [-3, -0.6], [3, -1.2], [-3, -1.2], [4, 0], [-4, 0], [5, -1.2], [-5, -1.2], [6, 0], [-6, 0]];
const ROOM = [[0, 0], [0, 0.6], [0.6, 0.3], [-0.6, 0.3], [1.2, 0], [-1.2, 0], [0, 1.2], [1.2, 0.9], [-1.2, 0.9], [2, 0.3], [-2, 0.3], [2.8, 1], [-2.8, 1]];
/** Rośnie, leży albo pływa z dala od reszty, więc nie zajmuje miejsca. */
const LOOSE = new Set([...GRASSY, 'mushroom', 'las', 'bor', 'borZima', 'balloon', 'boat', 'mesa']);

/** Rodzaje kibiców: ile miejsca w kawałku i jak często się trafiają. */
const FANS = { fan: [18, 2], fan2: [11, 1], fan3: [11, 1], fan4: [18, 2], fan5: [11, 1], fan6: [11, 1] }, CROWDERS = Object.entries(FANS).flatMap(([kind, [, n]]) => Array(n).fill(kind));
const SHIRTS = [0xe02f3c, 0xffc21a, 0x2e9be6, 0xffffff, 0x1f8a4c, 0xff7fb0, 0xff7f2a, 0x7d4be0];

/**
 * Kolejność malowania. Najpierw to, co stoi blisko i zasłania resztę, potem droga i ziemia, a na końcu góry i niebo.
 * Karta graficzna nie liczy wtedy punktów, których i tak nie widać.
 */
const ORDER = { road: 20, land: 21, ridge: 45, sky: 50 }, TINTS = new Set(['top', 'mid', 'low', 'sun', 'up', 'down']);

/** Powietrze bez żadnych zjawisk. */
const CLEAR = { grey: 0, rain: 0, fog: 0, mist: 0, beam: 0, bow: 0, pool: 0, damp: 0, snow: 0 };

export class World {
  constructor() {
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0xffffff, 90, FOG_FAR);
    this.sun = new THREE.DirectionalLight(0xffffff, 3);
    this.sun.castShadow = true;
    this.sun.shadow.bias = -0.0012;
    this.sun.shadow.normalBias = 0.03;
    this.ambient = new THREE.HemisphereLight(0xffffff, 0x888888, 1.6);
    this.scene.add(this.sun, this.sun.target, this.ambient);

    this.noise = shared.uNoise.value = noiseTexture(); shared.uLeaf.value ??= leafTexture(); shared.uSkyMap.value ??= cloudTexture();
    this.mats = {
      ground: groundMaterial({ vertexColors: true }), road: roadMaterial(), street: streetMaterial(), lane: streetMaterial({ polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }), walk: roadMaterial({ polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }), prop: propMaterial(), tree: treeMaterial(), grass: grassMaterial(),
      shade: spotMaterial(false), glow: spotMaterial(true),
      checker: new THREE.MeshBasicMaterial({ map: checkerTexture(), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    };
    this.gates = {
      start: [bannerTexture('START', '#1f8a4c'), 0x1f8a4c], meta: [bannerTexture('META', '#14211d'), 0x14211d],
      sprint: [bannerTexture('SPRINT', '#1f6fd1'), 0x1f6fd1], koniec: [bannerTexture('KONIEC SPRINTU', '#1f6fd1'), 0x1f6fd1],
      premia: [bannerTexture('PREMIA GÓRSKA', '#d7263d'), 0xd7263d],
    };
    this.gateMat = Object.fromEntries(Object.entries(this.gates).map(([k, [t]]) => [k, paintedMaterial({ map: t })]));

    this.#makeIndex();
    this.#makeSky();
    this.#makeSea();
    this.#makeGlare();
    this.rain = new Rain(this.scene); this.snow = new Snow(this.scene); this.splash = new Splash(this.scene); this.beams = new Beams(this.scene); this.fireworks = new Fireworks(this.scene); this.salvo = 0; // ile fajerwerków na sekundę
    this.air = { ...CLEAR }; this.flow = new THREE.Vector3(); this.eye = new THREE.Vector3(); this.drift = new THREE.Vector3(); this.s = 0; // pogoda w tym miejscu trasy, prędkość kamery i wiatr
    this.pool = [];
    this.chunks = new Map(); this.old = new Map(); // old: kawałki poprzedniej drogi, widoczne, dopóki nowa nie jest gotowa
    this.jobs = [];
    this.soil = new Map(); this.asphalt = new Map(); this.pave = new Map(); this.slabs = new Map(); this.signs = new Map(); // tekstury krain, rysowane przy pierwszym użyciu
    this.fixed = []; this.movers = []; // mosty i woda; pociągi i auta
    this.radar = radarTexture();
    this.radarMat = new THREE.MeshBasicMaterial({ map: this.radar });
    this.setDetail(2);
  }

  /** 0: bez cieni i bliskich modeli, 1: oszczędnie, 2: pełna jakość, 3: najładniej. */
  setDetail(detail) {
    this.detail = detail; this.shadows = detail > 0; this.view = detail > 2 ? 1.5 : detail > 1 ? 1 : 0.65; this.close = detail > 2 ? 250 : 145;
    shared.uFine.value = detail > 2 ? 1 : 0; shared.uGrain.value = detail > 1 ? 1 : 0; this.lush = detail > 2 ? 1.6 : 1;
    this.sun.castShadow = this.shadows;
    const size = detail > 1 ? 2048 : 1024, R = this.reach = detail > 2 ? 52 : detail > 1 ? 36 : 25, sh = this.sun.shadow;
    if (sh.mapSize.x !== size || !sh.map) { sh.mapSize.set(size, size); sh.map?.dispose(); sh.map = null; }
    Object.assign(sh.camera, { left: -R, right: R, top: R, bottom: -R, near: 1, far: 160 }); sh.camera.updateProjectionMatrix();
    this.mats.shade.uniforms.uReach.value = this.shadows ? R : 0;
  }

  #makeIndex() {
    const t = [];
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < NC - 1; c++) {
      const a = r * NC + c, b = a + 1, d = a + NC, e = d + 1;
      // Naprzemienne przekątne, żeby teren nie miał widocznego kierunku.
      if ((r + c) & 1) t.push(a, b, d, b, e, d); else t.push(a, b, e, a, e, d);
    }
    this.groundIndex = new THREE.BufferAttribute(new Uint16Array(t), 1);
    const q = [];
    for (let r = 0; r < ROAD_STEPS; r++) for (let c = 0; c < RS - 1; c++) { const a = r * RS + c, d = a + RS; q.push(a, a + 1, d, a + 1, d + 1, d); }
    this.roadIndex = new THREE.BufferAttribute(new Uint16Array(q), 1);
    const u = []; for (let r = 0; r < ROAD_STEPS; r++) for (let c = 0; c < TOWN_RS - 1; c++) { const a = r * TOWN_RS + c, d = a + TOWN_RS; u.push(a, a + 1, d, a + 1, d + 1, d); }
    this.townIndex = new THREE.BufferAttribute(new Uint16Array(u), 1);
    // Chodnik: po obu stronach krawężnik i płyty, czyli trzy punkty w przekroju.
    const w = [];
    for (let r = 0; r < ROAD_STEPS; r++) for (const c of [0, 1, 3, 4]) { const a = r * 6 + c, d = a + 6; w.push(a, a + 1, d, a + 1, d + 1, d); }
    this.walkIndex = new THREE.BufferAttribute(new Uint16Array(w), 1);
  }

  /**
   * Blask słońca. Promienie i poświata leżą tam, gdzie niebo, więc zasłania je wszystko, co stoi bliżej: drzewa, domy i góry.
   * Drobne światło na obiektywie kładzie się na wierzchu, ale słabnie razem z kawałkiem tarczy, który widać.
   */
  #makeGlare() {
    const plane = new THREE.PlaneGeometry(1, 1), color = { value: new THREE.Color() };
    const make = (far, uniforms, fragmentShader, more) => {
      const m = new THREE.Mesh(plane, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: far, uniforms, fragmentShader: `varying vec2 q; ${fragmentShader}`, vertexShader: `varying vec2 q; void main(){ q = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);${far ? ' gl_Position.z = gl_Position.w;' : ''} }`, ...more }));
      m.frustumCulled = false; m.visible = false; this.scene.add(m); return m;
    };
    this.glare = make(true, { color, power: { value: 0 }, fan: { value: 0 }, uTime: shared.uTime, noiseMap: shared.uNoise }, `uniform vec3 color; uniform float power, fan, uTime; uniform sampler2D noiseMap;
        void main(){ float d = length(q), a = atan(q.y, q.x), k = max(1.0 - d, 0.0); float star = pow(abs(cos(a * 3.0 + 0.4)), 26.0) * 0.3 + pow(abs(cos(a * 5.0 + 1.3)), 40.0) * 0.16;
          // Wachlarz promieni: światło przeciska się między chmurami i powoli wędruje.
          float rays = fan > 0.0 ? smoothstep(0.4, 0.66, texture2D(noiseMap, vec2(a * 0.31831, uTime * 0.006)).g) * smoothstep(0.3, 0.65, texture2D(noiseMap, vec2(a * 0.31831 + 0.4, 0.3 - uTime * 0.004)).r + 0.1) * smoothstep(0.0, 0.16, d) * k * sqrt(k) : 0.0;
          gl_FragColor = vec4(color * power * (k * k * k * 0.5 + pow(k, 14.0) * 0.8 + star * pow(k, 4.0) + rays * fan), 1.0); }`, { blending: THREE.AdditiveBlending });
    this.flare = make(false, { color, power: { value: 0 } }, 'uniform vec3 color; uniform float power; void main(){ float k = max(1.0 - length(q), 0.0); gl_FragColor = vec4(color * power * k * k * (0.16 + 0.3 * k * k), 1.0); }', { blending: THREE.AdditiveBlending });
    this.glare.renderOrder = 60; this.flare.renderOrder = 61; this.sunUp = 1; this.turn = 0;
    // Pięć punktów na tarczy słońca. Karta graficzna sama mówi, który z nich widać, więc liczy się każda gałąź.
    this.probes = [[0, 0], [1.5, 0.5], [-0.5, 1.5], [-1.5, -0.5], [0.5, -1.5]].map(([x, y]) => {
      const m = make(true, {}, 'void main(){ gl_FragColor = vec4(1.0); }', { colorWrite: false }), o = m.userData = { x, y, hit: 1, busy: 0, query: null, open: false }; m.scale.setScalar(0.8); m.renderOrder = 59;
      m.onBeforeRender = r => { const gl = r.getContext(); if (o.busy || !gl.createQuery) return; this.gl = gl; o.query ??= gl.createQuery(); gl.beginQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE, o.query); o.open = true; };
      m.onAfterRender = () => { if (o.open) { this.gl.endQuery(this.gl.ANY_SAMPLES_PASSED_CONSERVATIVE); o.open = false; o.busy = 1; } };
      return m;
    });
  }
  /** Jaka część tarczy słońca jest widoczna. Odpowiedź karty przychodzi po klatce albo dwóch, a w klatce pytamy o jeden punkt. */
  #sunSeen() {
    const { gl, probes } = this; let sum = 0;
    for (const { userData: o } of probes) {
      if (o.busy && gl.getQueryParameter(o.query, gl.QUERY_RESULT_AVAILABLE)) { o.hit = gl.getQueryParameter(o.query, gl.QUERY_RESULT) ? 1 : 0; o.busy = 0; }
      else if (o.busy && ++o.busy > 90) { gl.deleteQuery(o.query); o.query = null; o.busy = 0; } // karta zgubiła pytanie
      sum += o.hit;
    }
    return sum / probes.length;
  }
  #shine(camera) {
    const { look, glare, flare, probes } = this, S = shared.uSunDir.value, U = glare.material.uniforms, F = flare.material.uniforms;
    for (const m of [glare, flare]) { m.position.copy(camera.position).addScaledVector(S, 100); m.quaternion.copy(camera.quaternion); } glare.scale.setScalar(150); flare.scale.setScalar(64);
    camera.getWorldDirection(tmpP);
    const ahead = tmpP.dot(S), { grey, fog, beam } = this.air, want = look.night || !this.detail ? 0 : (0.95 - 0.55 * look.sky.clouds) * (this.weather ? 0.78 : 1) * (1 - smooth(0.4, 0.8, grey)) * (1 - 0.45 * fog) * smooth(0.45, 0.85, ahead);
    // Poza kadrem nie ma czego mierzyć, więc zostaje połowa.
    tmpP.copy(glare.position).project(camera); const inside = want > 0.01 && Math.abs(tmpP.x) < 0.97 && Math.abs(tmpP.y) < 0.97, seen = this.#sunSeen(); this.sunUp += ((inside ? seen : 0.5) - this.sunUp) * 0.22;
    this.turn = (this.turn + 1) % probes.length; axisX.set(1, 0, 0).applyQuaternion(camera.quaternion); axisY.set(0, 1, 0).applyQuaternion(camera.quaternion);
    probes.forEach((m, i) => { if (m.visible = inside && i === this.turn) { m.position.copy(glare.position).addScaledVector(axisX, m.userData.x).addScaledVector(axisY, m.userData.y); m.quaternion.copy(camera.quaternion); } });
    U.power.value += (want * (0.4 + 0.6 * this.sunUp) - U.power.value) * 0.15; F.power.value += (want * this.sunUp - F.power.value) * 0.3; U.fan.value = beam * 0.75; U.color.value.set(look.sun.color).convertLinearToSRGB();
    glare.visible = U.power.value > 0.01; flare.visible = F.power.value > 0.02;
  }

  // ---------- niebo, dalekie góry, morze ----------
  #makeSky() {
    this.skyUniforms = {
      top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, low: { value: new THREE.Color() }, sunColor: { value: new THREE.Color() },
      sunDir: shared.uSunDir, uTime: shared.uTime, noiseMap: { value: this.noise }, cloudMap: shared.uSkyMap, clouds: { value: 0.5 }, stars: { value: 0 }, aurora: { value: 0 }, night: { value: 0 }, rainbow: { value: 0 }, veil: { value: 0 }, ...gradeUniforms,
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.skyUniforms, side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 dir; void main(){ dir = position; gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position.z = gl_Position.w; }', // najdalej, jak się da
      fragmentShader: `
        varying vec3 dir; uniform vec3 top, mid, low, sunColor, sunDir; uniform sampler2D noiseMap, cloudMap;
        uniform float uTime, clouds, stars, aurora, night, rainbow, veil;
        ${GRADE}
        void main(){
          vec3 d = normalize(dir); float h = max(d.y, 0.0);
          vec3 c = mix(low, mid, smoothstep(0.0, 0.2, h)); c = mix(c, top, smoothstep(0.14, 0.75, h));
          float s = max(dot(d, sunDir), 0.0);
          vec2 uv = d.xz / (h + 0.16);
          if (stars > 0.0) c += texture2D(noiseMap, uv * 0.9).b * stars * smoothstep(0.1, 0.45, h);
          if (aurora > 0.0) {
            float w = texture2D(noiseMap, vec2(uv.x * 0.11 + uTime * 0.004, 0.3)).r;
            float band = smoothstep(0.17, 0.0, abs(h - 0.22 - w * 0.42)) * (0.45 + 0.55 * texture2D(noiseMap, vec2(uv.x * 0.6 + uTime * 0.012, 0.7)).g);
            c += band * aurora * mix(vec3(0.05, 0.75, 0.5), vec3(0.45, 0.25, 0.8), smoothstep(0.2, 0.6, h)) * 0.55;
          }
          float disc = smoothstep(0.99935, 0.9997, s) * (1.0 - veil);
          c += sunColor * (pow(s, 6.0) * 0.14 + pow(s, 90.0) * 0.35) * (1.0 - night * 0.7);
          vec2 cu = uv + vec2(uTime * 0.014, uTime * 0.004);
          vec4 puff = texture2D(cloudMap, cu * 0.125);
          float n = puff.r * 0.6 + 0.25 + (texture2D(noiseMap, cu * 0.83).g - 0.5) * 0.02, over = smoothstep(0.63, 0.84, clouds), edge = 0.665 - clouds * 0.24 - 0.1 * over; // przy pełnym zachmurzeniu obłoki zlewają się w jedną warstwę
          float k = smoothstep(edge, edge + 0.05, n) * smoothstep(0.02, 0.17, h);
          // Strona chmury zwrócona do słońca jest jasna. Bliższy brzeg kłębu to na obrazie jego wierzch, a dalszy to spód, więc jest ciemniejszy.
          float lit = mix(clamp(puff.a + dot(puff.gb - 0.5, d.xz) * 0.9 + 0.05, 0.0, 1.0), 0.35, 0.6 * over);
          vec3 cloud = mix(mix(mid, low, 0.4) * 0.76, mix(low, vec3(1.03), 0.82 - 0.6 * over), lit) + sunColor * pow(s, 8.0) * (0.42 - 0.3 * k);
          c = mix(c, mix(cloud, mid * 1.5, night), k * mix(0.92, 0.35, night));
          c = mix(c, vec3(1.0, 0.985, 0.94), disc * (1.0 - k * 0.7));
          if (rainbow > 0.0) {
            // Łuk 42 stopnie od punktu naprzeciw słońca: czerwień na zewnątrz, fiolet w środku.
            float ring = degrees(acos(clamp(dot(d, -sunDir), -1.0, 1.0))), t = (ring - 39.2) / 3.4;
            vec3 hue = clamp(vec3(1.5 - abs(4.0 * t - 3.6), 1.5 - abs(4.0 * t - 2.2), 1.5 - abs(4.0 * t - 0.8)), 0.0, 1.0);
            c += hue * smoothstep(0.0, 0.22, t) * smoothstep(1.0, 0.8, t) * rainbow * 0.42 * smoothstep(-0.02, 0.05, d.y);
            c += vec3(0.05) * rainbow * smoothstep(39.5, 34.0, ring);
          }
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
          gl_FragColor.rgb = grade(gl_FragColor.rgb) + (fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.00584)))) - 0.5) / 255.0; // drobne ziarno: przejścia barw bez pasów
        }`,
    });
    this.sky = new THREE.Mesh(new THREE.IcosahedronGeometry(10, 4), mat);
    this.sky.frustumCulled = false; this.sky.renderOrder = ORDER.sky;
    this.scene.add(this.sky);
    this.ridge = new THREE.Mesh(new THREE.BufferGeometry(), ridgeMaterial(this.veil = { value: new THREE.Vector4() }));
    this.ridge.frustumCulled = false; this.ridge.renderOrder = ORDER.ridge;
    this.scene.add(this.ridge);
  }

  /** Pasmo gór na horyzoncie: prawdziwa rzeźba z policzonym z góry światłem, śniegiem i mgłą w dolinach. */
  #makeRidge(look, seed) {
    this.ridge.geometry.dispose();
    this.ridge.geometry = look.night || look.line ? this.#skyline(look, seed) : this.#mountains(look, seed);
    // Znane wieże nad dachami to te same bryły co przy trasie, tylko daleko i we mgle. Gdy dojeżdżasz do prawdziwej, ta z oddali znika.
    for (const t of this.towers ?? []) { this.ridge.remove(t); t.geometry.dispose(); }
    this.towers = (look.line?.icons ?? []).map(([id, a, k]) => {
      const solid = structure(id), { array: P } = solid.attributes.position, { array: K } = solid.attributes.color, { array: X } = solid.attributes.extra, { array: I } = solid.index, ca = Math.cos(a), sa = Math.sin(a), R = 1180, pos = [], col = [], c = new THREE.Color(), fog = this.scene.fog.color;
      for (const i of I) {
        const x = P[i * 3] * k, y = P[i * 3 + 1] * k, z = P[i * 3 + 2] * k, lamp = look.night ? clamp(-X[i * 4 + 2], 0, 1.2) : 0;
        pos.push(ca * (R + z) - sa * x, y * 1.05 - 6, sa * (R + z) + ca * x); c.setRGB(K[i * 3], K[i * 3 + 1], K[i * 3 + 2]).multiplyScalar(look.night ? 0.12 + lamp : 0.72).lerp(fog, look.night ? 0.3 : 0.5 - 0.12 * clamp(y / 160, 0, 1)); col.push(c.r, c.g, c.b);
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeBoundingSphere();
      const m = new THREE.Mesh(g, this.ridge.material); m.renderOrder = ORDER.ridge + 1; m.userData.s = this.route.sights.find(q => q.type === id)?.s ?? -1e5; this.ridge.add(m);
      return m;
    });
  }
  #mountains(look, seed) {
    const N = 340, M = look.peaks ? 28 : 18, R0 = 1080, R1 = look.peaks ? 2050 : 2300, pos = [], col = [], idx = [], S = shared.uSunDir.value;
    const height = (x, z) => {
      const r = Math.hypot(x, z), up = smooth(R0, R0 + (look.peaks ? 520 : 620), r);
      let h;
      if (look.peaks) {
        // Grzbiety z odnogami: każda kolejna oktawa jest wyraźniejsza na grani niż w dolinie.
        let sum = 0, w = 1, amp = 0.56, f = 1 / 980;
        for (let o = 0; o < 5; o++) { const n = (1 - Math.abs(noise2(x * f + o * 17, z * f - o * 9, seed + o * 7))) ** 2; sum += n * amp * w; w = clamp(n * 1.5, 0.15, 1); amp *= 0.5; f *= 2.05; }
        h = -40 + 560 * sum ** 1.35 * (0.8 + 0.45 * noise2(x / 1500, z / 1500, seed + 4));
      } else if (look.mesas) {
        const n = fbm(x / 520, z / 520, seed, 3) * 0.5 + 0.5 + noise2(x / 90, z / 90, seed + 2) * 0.03;
        h = 20 + 95 * smooth(0.4, 0.45, n) + 90 * smooth(0.53, 0.575, n) + 70 * smooth(0.64, 0.68, n) + 40 * n;
      } else h = 20 + 270 * Math.max(0, fbm(x / 620, z / 620, seed, 4) * 0.62 + 0.42) ** 1.4 + 16 * noise2(x / 120, z / 120, seed + 6);
      if (look.sea) h = lerp(-70, h, smooth(-0.3, 0.2, z / r)); // po lewej jest otwarte morze
      return h * up - 45 * (1 - up);
    };
    const fog = this.scene.fog.color, air = new THREE.Color(look.sky.mid).lerp(fog, 0.45), { ground } = look;
    const grass = new THREE.Color(ground.a).multiplyScalar(0.8), wood = new THREE.Color(look.wood ?? ground.fieldB).multiplyScalar(0.62), rock = new THREE.Color(ground.rock).multiplyScalar(look.mesas ? 1.1 : 0.85), snow = new THREE.Color(0xffffff);
    const bands = look.mesas ? [0xb9502f, 0xd9764a, 0xeba274, 0xc9683f, 0xe08a5c].map(v => new THREE.Color(v)) : null, warm = new THREE.Color(look.sun.color), sky = new THREE.Color(look.ambient.sky), c = new THREE.Color(), lit = new THREE.Color();
    for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) {
      const a = ((i % N) / N) * Math.PI * 2 + (j % 2 ? 0.0078 : 0), r = lerp(R0, R1, (j / M) ** 1.15), x = Math.cos(a) * r, z = Math.sin(a) * r;
      const y = height(x, z), e0 = height(x + 16, z), e1 = height(x - 16, z), e2 = height(x, z + 16), e3 = height(x, z - 16), nx = (e1 - e0) / 32, nz = (e3 - e2) / 32, L = Math.hypot(nx, 1, nz);
      const deep = clamp(1 - ((e0 + e1 + e2 + e3) / 4 - y) * 0.09, 0.62, 1.18); // żleby ciemniejsze, granie jaśniejsze
      pos.push(x, y, z);
      const steep = Math.hypot(nx, nz), spot = noise2(x / 130, z / 130, seed + 8);
      if (bands) c.copy(bands[Math.abs(Math.floor((y + spot * 7) / 21)) % 5]).lerp(rock, steep > 0.5 ? 0.15 : 0.55);
      else {
        c.copy(grass).lerp(wood, smooth(-0.25, 0.3, spot));
        if (look.peaks) c.lerp(rock, Math.max(smooth(0.75, 1.25, steep), smooth(150, 260, y + spot * 40)));
        if (ground.snow !== undefined) c.lerp(snow, smooth((look.farSnow ?? 230) - 30, (look.farSnow ?? 230) + 60, y + spot * 55) * (1 - 0.88 * smooth(0.85, 1.5, steep + noise2(x / 46, z / 46, seed + 12) * 0.3)));
      }
      const sun = Math.max(0, (nx * S.x + S.y + nz * S.z) / L);
      lit.copy(sky).multiplyScalar(0.4 * deep).add(c1.copy(warm).multiplyScalar(0.86 * sun * deep));
      c.multiply(lit);
      const haze = clamp(lerp(look.peaks ? 0.2 : 0.34, look.peaks ? 0.52 : 0.68, j / M) + (look.haze ?? 0) + 0.6 * (1 - smooth(-20, look.peaks ? 210 : 130, y)), 0, 1);
      c.lerp(c1.copy(air).lerp(fog, 1 - smooth(0, 220, y)), haze);
      col.push(c.r, c.g, c.b);
      if (i < N && j < M) { const p = j * (N + 1) + i, q = p + N + 1; idx.push(p, p + 1, q, p + 1, q + 1, q); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
    return g;
  }
  /** Miasto w oddali: im dalej, tym bardziej tonie we mgle albo w łunie. W nocy świecą okna. */
  #skyline(look, seed) {
    const r = rng(seed), pos = [], col = [], fog = this.scene.fog.color, c = new THREE.Color(), lights = [0xffd27a, 0xffe6b0, 0x9fe8ff, 0xff9fd6].map(v => new THREE.Color(v));
    const quad = (P, lo, hi) => { for (const k of [0, 1, 2, 0, 2, 3]) { pos.push(...P[k]); const q = k < 2 ? lo : hi; col.push(q.r, q.g, q.b); } };
    const { line } = look, flat = line && line.tall[0] < 90;
    if (look.fuji) this.#fuji(pos, col, fog);
    for (const [n, R, tall, haze] of [[120, 2050, line?.tall[0] ?? 420, 0.62], [105, 1650, line?.tall[1] ?? 300, 0.42], [90, 1300, line?.tall[2] ?? 190, 0.24]]) for (let i = 0; i < n; i++) {
      const a = (i + r() * 0.7) / n * 6.283, w = (R * 6.283) / n * r.range(0.4, 0.95) / 2, h = (flat ? 26 : 40) + tall * r() ** 2.1, ca = Math.cos(a), sa = Math.sin(a), at = (u, y, d = 0) => [ca * (R - d) - sa * u, y, sa * (R - d) + ca * u];
      const body = c1.set(look.ridge[0]).multiplyScalar(line ? r.range(0.5, 0.9) * (look.night ? 0.1 : 0.95) : r.range(0.5, 0.9)).clone(), low = body.clone().lerp(fog, Math.min(1, haze + 0.45)), top = body.clone().lerp(fog, haze);
      quad([at(-w, -60), at(w, -60), at(w, h), at(-w, h)], low, top);
      if (!look.night) continue;
      for (let y = 26; y < h - 8; y += 15) for (let u = -w + 6; u < w - 5; u += 13) if (r() < 0.3) { c.copy(r.pick(lights)).multiplyScalar(r.range(0.45, 1)).lerp(fog, haze * 0.8); quad([at(u - 2.6, y, 4), at(u + 2.6, y, 4), at(u + 2.6, y + 6, 4), at(u - 2.6, y + 6, 4)], c, c); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    return g;
  }

  /** Góra Fudżi na horyzoncie: łagodny stożek ze śniegiem na szczycie. */
  #fuji(pos, col, fog) {
    const n = 48, rows = 9, a0 = 0.12, R = 2900, H = 640, snow = new THREE.Color(0xffffff), rock = new THREE.Color(this.look.night ? 0x141a3c : 0x5d78a8), c = new THREE.Color();
    const P = (i, j) => { const t = j / rows, u = (i / n) * 2 - 1, half = 1500 * (1 - t) ** 1.75 + 70 * (1 - 0.4 * t), x = u * half, y = t * H - 60 + (j === rows ? Math.sin(i * 1.7) * 9 : 0); return [Math.cos(a0) * R - Math.sin(a0) * x, y, Math.sin(a0) * R + Math.cos(a0) * x]; };
    const tone = (i, j) => { const t = j / rows, edge = 0.62 + 0.07 * Math.sin(i * 1.9) + 0.05 * Math.sin(i * 4.3); c.copy(rock).lerp(snow, smooth(edge - 0.05, edge + 0.05, t) * (this.look.night ? 0.3 : 0.92)).multiplyScalar(i < n * 0.52 ? 1 : 0.86).lerp(fog, 0.42 + 0.55 * (1 - smooth(0, 0.42, t))); return [c.r, c.g, c.b]; };
    for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) for (const [a, b] of [[i, j], [i + 1, j], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i, j + 1]]) { pos.push(...P(a, b)); col.push(...tone(a, b)); }
  }

  #makeSea() {
    this.seaUniforms = {
      shallow: { value: new THREE.Color() }, deep: { value: new THREE.Color() }, sky: { value: new THREE.Color() }, low: { value: new THREE.Color() }, sunColor: { value: new THREE.Color() },
      sunDir: shared.uSunDir, uTime: shared.uTime, noiseMap: { value: this.noise }, far: { value: FOG_FAR }, ...gradeUniforms,
    };
    this.sea = new THREE.Mesh(new THREE.PlaneGeometry(3600, 3600).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      uniforms: this.seaUniforms,
      vertexShader: 'varying vec3 w; varying vec3 v; void main(){ vec4 p = modelMatrix * vec4(position, 1.0); w = p.xyz; v = p.xyz - cameraPosition; gl_Position = projectionMatrix * viewMatrix * p; }',
      fragmentShader: `
        varying vec3 w, v; uniform vec3 shallow, deep, sky, low, sunColor, sunDir; uniform sampler2D noiseMap; uniform float uTime, far;
        ${GRADE}
        void main(){
          vec2 p = w.xz * 0.021; float dist = length(v); vec3 d = v / dist;
          float a = texture2D(noiseMap, p + uTime * vec2(0.013, 0.008)).r, b = texture2D(noiseMap, p * 2.7 - uTime * vec2(0.01, 0.02)).r;
          float calm = clamp(1.0 - dist / 500.0, 0.12, 1.0);
          vec3 n = normalize(vec3((a - 0.5) * 0.9 * calm, 1.0, (b - 0.5) * 0.9 * calm));
          float f = pow(1.0 - max(dot(-d, n), 0.0), 3.0);
          vec3 c = mix(mix(deep, shallow, smoothstep(0.35, 0.72, a * 0.6 + b * 0.4)), sky, f * 0.62);
          c += sunColor * (pow(max(dot(reflect(d, n), sunDir), 0.0), 90.0) * 0.8 + pow(max(dot(d * vec3(1.0, 0.0, 1.0), normalize(sunDir * vec3(1.0, 0.0, 1.0))), 0.0), 40.0) * smoothstep(0.62, 0.8, texture2D(noiseMap, p * 6.0 + uTime * 0.05).g) * 0.6);
          c += vec3(1.0) * smoothstep(0.66, 0.74, b * 0.55 + a * 0.45) * 0.4 * calm;
          gl_FragColor = vec4(mix(c, low, smoothstep(far * 0.35, far * 1.35, dist)), 1.0);
          #include <colorspace_fragment>
          gl_FragColor.rgb = grade(gl_FragColor.rgb);
        }`,
    }));
    this.sea.frustumCulled = false;
    this.scene.add(this.sea);
  }

  // ---------- trasa ----------
  /** from: ile metrów od startu zaczyna się jazda. */
  setRoute(route, from = 0) {
    this.route = route; this.s = from;
    const plan = this.weather = weatherOf(route), clear = plan ? fairLook(route, plan) : lookFor(route.biome, route.aura, this.#streets(route));
    this.place?.close(route.place); this.place = null;
    const look = this.look = route.place ? placeLook(clear, route.place) : clear, scenes = this.scenes = scenesFor(route.biome, look), skin = route.biome + (look.streets ? '#' : ''), fog = look.fog ?? [90, FOG_FAR];
    // Ozdoby dla każdej okolicy. W kawałku jest miejsce na najgęstszą z nich.
    this.mix = new Map([['', look], ...Object.entries(scenes)].map(([id, s]) => [id, new Map(sceneProps(look, id && s).map(q => [q[0], q]))]));
    this.kinds = new Map();
    // Miasto: odcinki ulicy z własną zabudową, a po ile domów każdego rodzaju zmieści się w kawałku.
    this.homes = new Map(); this.blocks = []; this.town = null; this.stock = new Map(Object.entries((look.city && STOCK[route.biome]) || {}));
    if (look.city) {
      let s = route.start; const plan = q => ({ id: q, rows: scenes[q]?.rows ?? look.rows, field: scenes[q]?.field });
      for (const q of [...route.scenes, { s0: route.end, s1: route.end }]) { if (q.s0 > s) this.blocks.push({ s0: s, s1: q.s0, ...plan('') }); if (q.s1 > q.s0) this.blocks.push({ s0: q.s0, s1: q.s1, ...plan(q.id) }); s = Math.max(s, q.s1); }
      for (const rows of [look.rows, ...Object.values(scenes).map(q => q.rows ?? [])]) for (const q of rows) for (const kind in q.set) this.homes.set(kind, Math.max(this.homes.get(kind) ?? 0, 2 * Math.ceil(CH / q.w) + 14));
    }
    for (const props of this.mix.values()) for (const [kind, q] of props) this.kinds.set(kind, Math.max(this.kinds.get(kind) ?? 0, q[1]));
    this.ahead = Math.min(AHEAD, Math.ceil(fog[1] / CH) + 1);
    for (const ch of this.chunks.values()) this.#release(ch);
    for (const ch of this.old.values()) this.#release(ch);
    this.chunks.clear(); this.old.clear(); this.jobs.length = 0; this.#junction(null);
    // Pula z innej krainy ma inne ozdoby, więc zaczynamy od nowa.
    const own = skin + (look.lamps ? '*' : '');
    if (this.poolBiome !== own) { for (const ch of this.pool) this.#destroy(ch); this.pool.length = 0; this.poolBiome = own; }

    const { sun, ground } = look, flat = Math.cos(sun.alt);
    shared.uSunDir.value.set(flat * Math.cos(sun.az), Math.sin(sun.alt), flat * Math.sin(sun.az)).normalize(); shared.uSkyMap.value.light(shared.uSunDir.value.x, shared.uSunDir.value.z);
    this.skyUniforms.night.value = look.night ? 1 : 0;
    this.tones = palettes({ ...look, fog }, route.biome, plan).map(q => Object.fromEntries(Object.entries(q).map(([k, v]) => [k, TINTS.has(k) ? new THREE.Color(v) : v])));
    const wet = look.rain ?? 0; Object.assign(this.air, CLEAR, { rain: wet, pool: wet, damp: wet, bow: look.rainbow ?? 0 });
    this.#blend(true); // góry na horyzoncie liczymy dla pogodnego dnia, a mgła i deszcz zasłonią je w czasie jazdy
    if (!this.asphalt.has(skin)) this.asphalt.set(skin, roadTexture(look));
    if (!this.soil.has(look.soil)) this.soil.set(look.soil, groundTexture(look.soil));
    const { surface } = route.sectors[0] ?? {};
    if (surface && !this.pave.has(skin)) this.pave.set(skin, paveTexture(surface, look));
    shared.uPave.value = this.pave.get(skin) ?? this.asphalt.get(skin);
    if (look.slab && !this.slabs.has(route.biome)) this.slabs.set(route.biome, walkTexture(look));
    if (look.slab) this.mats.walk.map = this.slabs.get(route.biome);
    shared.uNight.value = look.night ? 1 : look.dusk ?? 0;
    if ((look.city || route.biome === 'miasto') && !this.signs.has(route.biome)) this.signs.set(route.biome, signsTexture(route.biome)); if (look.city) paintStreets(route.biome, shared.uStreet.value);
    shared.uSigns.value = this.signs.get(route.biome) ?? this.noise;
    this.mats.road.map = this.mats.street.map = this.mats.lane.map = this.asphalt.get(skin); this.mats.ground.map = this.soil.get(look.soil);
    shared.uCold.value = route.biome === 'zima' ? 1 : 0;
    shared.uCrop.value.forEach((q, i) => q.set((look.crops ?? [ground.field, ground.a, ground.fieldB, ground.b])[i]));
    this.mats.shade.uniforms.uInk.value.set(look.shade ?? 0x16240f);
    this.colors = Object.fromEntries(Object.entries(ground).filter(([k]) => !['hill', 'wall', 'snowLine'].includes(k)).map(([k, v]) => [k, new THREE.Color(v)]));
    this.sea.visible = Boolean(look.sea);
    if (look.sea) { const U = this.seaUniforms; U.shallow.value.set(look.sea.shallow); U.deep.value.set(look.sea.deep); }
    this.#makeRidge(look, route.seed);
    this.#makeDust(look.dust); this.wetColor = look.dust.kind === 'deszcz' ? look.dust.color : 0xdfe9f2; this.splash.clear(); this.flow.set(0, 0, 0); this.eye.set(0, -1e4, 0);
    this.fireworks.clear(); this.#blend();
    this.markers = this.#markers(route);
    for (const m of this.labels?.values() ?? []) { m.map.dispose(); m.dispose(); }
    this.labels = new Map(this.markers.filter(m => m.label).map(m => [m.label, paintedMaterial({ map: bannerTexture(m.label, '#d7263d') })]));
    if (route.place) {
      // Prawdziwe miejsce ma własny teren, ulice i domy, więc kawałki tego świata nie powstają.
      const none = { ox: 0, oz: 0 }; this.yards = []; this.blocks = []; this.#makeRivers(look);
      this.place = this.site ??= new Place(this); this.place.open(route, this.markers.map(m => ({ ...m, body: m.kind === 'km' ? this.#stone(none, m) : this.#gate(none, m) })));
      return;
    }
    // Przed wysokim zabytkiem zamiast domów jest skwer, żeby było go widać wcześniej.
    this.yards = look.city ? route.sights.filter(q => q.side && LANDMARKS[q.type].at > 20).map(q => ({ side: q.side, s0: q.s - SIGHTS[q.type].size - 62, s1: q.s, x: q.x, z: q.z, size: SIGHTS[q.type].size })) : [];
    if (look.city) this.town = this.#plan(route);
    this.#makeRivers(look);
    // Bryły powstają za ekranem ładowania, żeby pierwszy wiadukt czy brama nie szarpnęły obrazem.
    for (const kind of [...this.kinds.keys(), ...this.homes.keys(), ...this.stock.keys(), ...Object.keys(FANS)]) for (const level of [0, 1, 2]) modelFor(kind, level);
    // Obrysy do kolizji liczymy teraz, a nie w czasie jazdy. Najpierw stają domy, potem latarnie, dalej reszta od największej do najmniejszej.
    for (const kind of [...this.homes.keys(), ...this.stock.keys(), ...Object.keys(FANS), 'rail', 'post', 'bend']) shape(kind);
    for (const q of route.sights) if (this.#massive(q)) { define(q.type, structure(q.type, route.biome)); shape(q.type); }
    const firm = [...this.kinds.keys()].filter(kind => !LOOSE.has(kind)), rank = kind => { const { far } = shape(kind); return far > 3.5 && !LEAFY.has(kind) ? 1e3 + far : look.lamps?.[kind] || kind === 'lantern' ? 500 : far; };
    for (const props of this.mix.values()) for (const [kind, q] of props) if (q[1] && !LOOSE.has(kind)) for (let v = q[4]; v < q[5] + 0.2; v += 0.2) shape(kind, v);
    this.order = [firm.sort((a, b) => rank(b) - rank(a)), [...this.kinds.keys()].filter(kind => LOOSE.has(kind))];
    for (const kind of new Set(this.markers.map(m => m.kind))) if (kind !== 'km') this.#gate({ ox: 0, oz: 0 }, this.markers.find(m => m.kind === kind));
    for (const q of route.sights) { if (route.rivers.some(o => o.style === q.type)) continue; const g = structure(q.type, route.biome); if (q.side) { g.computeBoundingBox(); q.tall = g.boundingBox.max.y; } if (MOVING[q.type]) structure(MOVING[q.type]); }
    model('radar');
  }

  /** Nocne Miasto dostaje siatkę ulic, gdy droga się nie rozwidla i nie wspina w góry. */
  #streets(route) { return route.biome === 'miasto' && !route.forks.length && !route.climb && !MOUNTAIN.includes(route.spec.kind); }
  /** Plan ulic omija mosty, zabytki, bramy z kibicami, kamienie z kilometrami i radary. */
  #plan(route) {
    const busy = (s, pad, side) => route.rivers.some(q => Math.abs(q.s - s) < q.span + pad)
      || route.sights.some(q => { const { size = 0 } = SIGHTS[q.type]; return (!q.side || !side || side === q.side) && Math.abs(q.s - s) < Math.max(size, (q.len ?? 24) / 2) + pad; })
      || (!side && this.yards.some(o => s > o.s0 - pad && s < o.s1 + pad))
      || this.markers.some(m => (CROWD[m.kind] ? s > m.s + CROWD[m.kind][0] - pad && s < m.s + CROWD[m.kind][1] + pad : (side !== -1 || m.kind !== 'km') && Math.abs(m.s - s) < (pad > 10 ? 12 : 5)))
      || (side !== -1 && route.events.some(q => q.type === 'radar' && Math.abs(q.s1 - s) < (pad > 10 ? 12 : 5)));
    return new Town(route, this.blocks, { probe: (x, z, s) => this.ground(x, z, s, {}), busy });
  }

  // ---------- rozjazdy ----------
  /** Za rozjazdem jest teraz inna droga. Nowe kawałki powstają w ukryciu i podmieniają stare dopiero wtedy, gdy są wszystkie. */
  reroute(s0) {
    this.edge = Math.floor(this.route.at(s0 - 100).x / CH); this.markers = this.#markers(this.route);
    for (const [i, ch] of this.chunks) if (i >= this.edge) {
      this.chunks.delete(i); this.jobs = this.jobs.filter(j => j.ch !== ch);
      if (ch.ready && !this.old.has(i)) this.old.set(i, ch); else this.#release(ch);
    }
    if (!this.old.size) this.#makeRivers(this.look);
  }
  #swap() {
    for (const ch of this.old.values()) this.#release(ch);
    this.old.clear(); for (const ch of this.chunks.values()) if (ch.ready) ch.group.visible = true;
    this.#makeRivers(this.look);
  }
  /** Druga droga i drogowskaz przy najbliższym rozjeździe. */
  #junction(f) {
    if (this.fork) { this.scene.remove(this.fork); for (const m of this.fork.children) { if (m.userData.own) m.geometry.dispose(); if (m.userData.sign) { m.material.map.dispose(); m.material.dispose(); } } }
    this.forkOf = f; this.fork = null; if (!f) return;
    const { route } = this, q = route.armOf(f), group = this.fork = new THREE.Group(), p = {}, g = {}, ox = q.x0, oz = q.z[0];
    const VERGE = [[-20, -4.2], [-10, -1.3], [-4.3, -0.24], [4.3, -0.24], [10, -1.3], [20, -4.2]], sink = Array.from({ length: q.n }, (_, i) => { route.at(q.s0 + i * 4, p); return 0.1 * (1 - smooth(7, 10, Math.hypot(p.x - q.x[i], p.z - q.z[i]))) + 1.6 * smooth(q.n - 10, q.n - 1, i); });
    const sheet = (rows, names, mat, set) => {
      const geo = new THREE.BufferGeometry(), W = rows.length, index = [];
      for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2], ...names]) geo.setAttribute(name, new THREE.BufferAttribute(new Float32Array(q.n * W * size), size));
      for (let i = 0; i < q.n; i++) {
        const nx = -Math.sin(q.t[i]), nz = Math.cos(q.t[i]), grade = i ? (q.y[i] - q.y[i - 1]) / 4 : 0;
        rows.forEach(([w, dy], c) => {
          const k = i * W + c, x = q.x[i] + nx * w, z = q.z[i] + nz * w, y = q.y[i] + dy - sink[i]; geo.attributes.position.setXYZ(k, x - ox, y, z - oz); geo.attributes.normal.setXYZ(k, -grade, 1, 0); set(geo.attributes, k, x, y, z, w, i);
          if (i && c) index.push(k - W - 1, k - W, k - 1, k - W, k, k - 1);
        });
      }
      geo.setIndex(index); geo.computeBoundingSphere(); const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; m.renderOrder = mat === this.mats.road ? ORDER.road : ORDER.land; m.userData.own = true; group.add(m); return m;
    };
    sheet(STRIP, [['pave', 1]], this.mats.road, (A, k, x, y, z, w, i) => A.uv.setXY(k, (w + 4) / 8, (q.s0 + i * 4) / 12));
    sheet(VERGE, [['color', 3], ['farm', 1]], this.mats.ground, (A, k, x, y, z, w, i) => { this.ground(x, z, q.s0 + i * 4, g); this.#colorAt(x, z, g, 0.1, c1); A.color.setXYZ(k, c1.r, c1.g, c1.b); A.uv.setXY(k, x / 12, (z - oz) / 12); });
    // Drogowskaz stoi w rozwidleniu.
    const at = 12, big = 1.3, a = route.at(q.s0 + at * 4, {}), cx = (a.x + q.x[at]) / 2, cz = (a.z + q.z[at]) / 2, post = this.gateGeo?.post ?? ((this.gateGeo ??= {}).post = (() => {
      const b = new Builder(9); b.add(new THREE.CylinderGeometry(0.09, 0.11, 5.4, 10), 0xe9ecec, { at: [0, 1.9, 0], soft: 'gladko', gloss: 0.4 }).add(new THREE.CylinderGeometry(0.13, 0.13, 0.12, 10), 0x2b3436, { at: [0, 4.62, 0] }); return b.build();
    })()), plate = this.gateGeo.plate ??= new THREE.PlaneGeometry(5, 0.78), y = this.ground(cx, cz, q.s0 + at * 4, g).y;
    const stand = new THREE.Mesh(post, this.mats.prop); stand.position.set(cx - ox, y + 0.6, cz - oz); stand.castShadow = true; group.add(stand);
    ['L', 'R'].forEach((side, i) => {
      const arm = f.arms[side], dir = side === 'L' ? -1 : 1, board = new THREE.Mesh(this.gateGeo[`tip${side}${arm.hard ? 1 : 0}`] ??= (() => { const b = new Builder(3), c = arm.hard ? 0xc8402c : 0x1f7a4c; b.add(box(0.1, 0.86, 5.1), c).add(box(0.1, 0.61, 0.61), c, { at: [0, 0, 2.55 * dir], rot: [PI4, 0, 0] }); return b.build(); })(), this.mats.prop);
      board.position.set(cx - ox - 0.14, y + 4.4 - i * 1.3, cz - oz + 1.9 * dir); board.scale.setScalar(big); board.castShadow = true;
      const text = new THREE.Mesh(plate, paintedMaterial({ map: bannerTexture(arm.name.toUpperCase(), arm.hard ? '#c8402c' : '#1f7a4c') })); text.position.copy(board.position); text.position.x -= 0.09; text.scale.setScalar(big); text.rotation.y = -Math.PI / 2; text.userData.sign = true; group.add(board, text);
    });
    group.position.set(ox, 0, oz); this.scene.add(group);
  }

  sceneAt(s) { return this.route.scenes.find(q => s >= q.s0 && s < q.s1); }

  /** Mosty i woda stoją w scenie na stałe, reszta świata przesuwa się kawałkami. */
  #makeRivers(look) {
    const { route } = this, S = this.seaUniforms;
    for (const m of this.fixed) { this.scene.remove(m); m.geometry.dispose(); }
    this.fixed.length = 0;
    if (!route.rivers.length) return;
    const [shallow, deep] = { kanion: [0x5fae9a, 0x2f7f78], zima: [0xcfe2f2, 0x7fa3c9], miasto: [0x3a2f7a, 0x0c0f2e], tatry: [0x63c2c0, 0x1f6f86], jesien: [0x7f9a7a, 0x2f5a5c], ...(look.night && look.city && !look.streets ? { [route.biome]: [0x2c3563, 0x0b1230] } : { wroclaw: [0x6fa39a, 0x33656a], paryz: [0x8fa68a, 0x4a6b62], nowyjork: [0x5f93a8, 0x2a5570], tokio: [0x6aa3b0, 0x2f6577] }) }[route.biome] ?? [0x5fb9b4, 0x23708c];
    if (!this.riverMat) { this.riverMat = this.sea.material.clone(); Object.assign(this.riverMat.uniforms, { ...S, shallow: { value: new THREE.Color() }, deep: { value: new THREE.Color() } }); }
    if (look.sea) { this.riverMat.uniforms.shallow.value.set(look.sea.shallow); this.riverMat.uniforms.deep.value.set(look.sea.deep); }
    else { this.riverMat.uniforms.shallow.value.set(shallow); this.riverMat.uniforms.deep.value.set(deep); }
    for (const q of route.rivers) {
      const w = new THREE.Mesh(water(q, riverBend), this.riverMat), b = new THREE.Mesh(bridge(route, q, route.biome), this.mats.prop);
      w.position.set(q.x, q.y, q.z); b.position.set(q.x, q.y + q.depth, q.z); b.castShadow = b.receiveShadow = true;
      this.fixed.push(w, b); this.scene.add(w, b);
    }
  }

  #markers(route) {
    const list = [{ kind: 'start', s: 0 }, { kind: 'meta', s: route.length }];
    for (const p of route.sprints) list.push({ kind: 'sprint', s: p.s0 }, { kind: 'koniec', s: p.s1 });
    for (const c of route.climbs) if (c.s1 < route.length - 120) list.push({ kind: 'premia', s: c.s1, ...(route.climb ? { label: `DO SZCZYTU ${((route.length - c.s1) / 1000).toFixed(1).replace('.', ',')} KM` } : {}) });
    for (let km = 1; km * 1000 < route.length - 60; km++) if (!list.some(m => Math.abs(m.s - km * 1000) < 3)) list.push({ kind: 'km', s: km * 1000, km });
    return list.map(m => ({ ...m, ...route.at(m.s) }));
  }

  /** Najbliższy punkt drogi i wysokość gruntu. hint: s w okolicy tego X. */
  ground(x, z, hint, out = {}) {
    if (this.place) return this.place.ground(x, z, out);
    const { route, look } = this, R = route;
    const i0 = clamp(Math.round((hint - R.start) / 4), 0, R.n - 1);
    const reach = Math.min(56, 12 + Math.ceil(Math.abs(z - R.Z[i0]) * 0.33));
    const step = reach > 30 ? 3 : 2;
    let best = Infinity, bi = i0;
    for (let i = Math.max(0, i0 - reach); i <= Math.min(R.n - 1, i0 + reach); i += step) {
      const dx = R.X[i] - x, dz = R.Z[i] - z, d = dx * dx + dz * dz;
      if (d < best) { best = d; bi = i; }
    }
    // Dokładniej: rzut na odcinek osi drogi.
    const a = Math.max(0, bi - step), b = Math.min(R.n - 1, bi + step);
    let d = Math.sqrt(best), s = bi * 4 + R.start, side = 1;
    for (const [p, q] of [[a, bi], [bi, b]]) {
      const ex = R.X[q] - R.X[p], ez = R.Z[q] - R.Z[p], L = ex * ex + ez * ez;
      if (!L) continue;
      const t = clamp(((x - R.X[p]) * ex + (z - R.Z[p]) * ez) / L, 0, 1);
      const px = R.X[p] + ex * t, pz = R.Z[p] + ez * t, dd = Math.hypot(x - px, z - pz);
      if (dd <= d + 1e-9) { d = dd; s = (p + (q - p) * t) * 4 + R.start; }
    }
    const f = clamp((s - R.start) / 4, 0, R.n - 1.001), fi = Math.floor(f);
    side = Math.sin(R.T[fi]) * (x - R.X[fi]) - Math.cos(R.T[fi]) * (z - R.Z[fi]) > 0 ? -1 : 1;
    const roadY = lerp(R.Y[fi], R.Y[fi + 1], f - fi);
    const g = look.ground, seed = R.seed;
    out.farm = 0; out.river = 1e3;
    // Pod drogą grunt jest niżej, żeby nie przebijał asfaltu. W mieście podnosi się od razu za krawężnikiem.
    let y = roadY - 0.5 * (1 - (look.city ? smooth(5.6, 7.2, d) : smooth(ROAD + 0.2, ROAD + 3, d))) - 0.05;
    const wide = smooth(16, 170, d);
    if (d > 6) {
      const base = lerp(roadY, R.baseAt(s), wide);
      const n = fbm(x / 95, z / 95, seed + 31, 3);
      y = (d < 16 ? lerp(y, base, smooth(6, 16, d)) : base) + n * g.hill * smooth(8, 120, d) + noise2(x / 21, z / 21, seed + 5) * (look.city ? 0.5 * smooth(13, 40, d) : 0.7 * smooth(8, 22, d));
      if (g.wall) {
        const rugged = look.peaks ? 1 - Math.abs(fbm(x / 330, z / 330, seed + 71, 2)) : 0.55 + 0.45 * noise2(x / 260, z / 260, seed + 71);
        y += g.wall * smooth(110, 660, d) ** 1.35 * (look.peaks ? rugged ** 2 : Math.max(0, rugged));
      }
      if (look.sea && side < 0) {
        const wob = noise2(x / 60, 3.3, seed + 12) * 9, shore = smooth(15 + wob, 62 + roadY * 1.15 + wob, d);
        y = lerp(y, SEA_Y - 9, shore);
      }
    }
    for (const q of R.sights) if (q.type === 'wiadukt') {
      // Nasyp kolejowy od ostatnich łuków w głąb doliny.
      const ex = x - q.x, ez = z - q.z, v = Math.abs(ez * q.cos - ex * q.sin);
      if (v < 60 || Math.abs(ex) > 400) continue;
      const u = Math.abs(ex * q.cos + ez * q.sin);
      if (u < 40) y = Math.max(y, lerp(y, (q.y ??= R.heightAt(q.s)) + 12 - Math.max(0, u - 4) * 0.62, smooth(60, 96, v)));
    }
    // Zabytek stoi na płaskim placu na wysokości drogi.
    if (look.city && d > 5) for (const q of R.sights) if (q.side) { const { size } = SIGHTS[q.type], e = Math.hypot(x - q.x, z - q.z); if (e < size + 18) y = lerp(y, q.y, (1 - smooth(size, size + 18, e)) * smooth(5, 13, d)); }
    // Boczna ulica biegnie po równym, a teren jest tuż pod nią.
    if (this.town && d > 8 && d < 90) { const q = this.town.near(s); if (q && q.reach[side]) { const e = Math.abs(q.s - s), half = q.gap / 2; if (e < half + 9) y = lerp(y, roadY - 0.17, smooth(q.front.at, q.front.at + 3, d) * (1 - smooth(q.reach[side] + 4, q.reach[side] + 22, d)) * (1 - smooth(half + 1, half + 9, e))); } }
    for (const q of R.rivers) {
      const ex = x - q.x, ez = z - q.z;
      if (Math.abs(ex) > 330) continue;
      const v = ez * q.cos - ex * q.sin, a = Math.abs(ex * q.cos + ez * q.sin - riverBend(q, v)), k = a - q.half - 3;
      if (k > 130 || Math.abs(v) > 480) continue;
      const bank = k < 0 ? q.y - 1.5 * smooth(0, -5, k) + 0.02 * k : q.y + 0.5 * k + 0.008 * k * k;
      if (k > -1) y = Math.max(y, Math.min(bank, q.y + 0.9 - Math.max(0, k - 14) * 0.4)); // brzeg nigdy nie jest niżej niż woda
      y = Math.min(y, bank);
      out.river = k; out.riverY = q.y;
    }
    // Druga droga na rozjeździe: grunt dochodzi do niej jak do głównej, a im dalej, tym szerzej, bo siatka jest tam rzadsza.
    out.arm = 1e3;
    for (const o of R.forks) {
      const q = R.armOf(o); if (x < q.x0 - 30 || x > q.x1 + 30) continue;
      let e = Infinity, k = 0; for (let i = 0; i < q.n; i += 2) { const dx = q.x[i] - x, dz = q.z[i] - z, v = dx * dx + dz * dz; if (v < e) { e = v; k = i; } }
      e = Math.sqrt(e); out.arm = Math.min(out.arm, e);
      if (d > 4) y = lerp(y, q.y[k] - 0.12 - Math.min(1.1, d * 0.007) - 0.5 * (1 - smooth(ROAD + 0.4, ROAD + 3 + d * 0.1, e)), (1 - smooth(7, 13 + d * 0.38, e)) * smooth(4, 9, d) * (1 - smooth(q.n - 14, q.n - 2, k)));
    }
    out.y = y; out.d = d; out.s = s; out.side = side; out.roadY = roadY;
    return out;
  }

  #colorAt(x, z, g, slope, c) {
    const { look, colors: C, route } = this, seed = route.seed;
    const blot = noise2(x / 38, z / 38, seed + 3) * 0.5 + 0.5 + noise2(x / 9, z / 9, seed + 4) * 0.22;
    c.copy(C.a).lerp(C.b, clamp(blot, 0, 1));
    const dry = noise2(x / 21, z / 21, seed + 33) * (look.soil === 'trawa' ? 1 : 0.4); c.r *= 1 + 0.12 * dry; c.g *= 1 + 0.03 * dry; c.b *= 1 - 0.16 * dry; // miejscami soczysta, miejscami przesuszona
    const field = noise2(x / 74 + 40, z / 74, seed + 21);
    if (g.d > 34) {
      if (look.farm) g.farm = smooth(36, 62, g.d) * smooth(-0.22, 0.02, noise2(x / 240, z / 240, seed + 44)) * (1 - smooth(0.32, 0.6, slope));
      if (field > 0.28) c.lerp(C.field, smooth(0.28, 0.42, field) * smooth(34, 52, g.d) * 0.85);
      else if (field < -0.3) c.lerp(C.fieldB, smooth(-0.3, -0.45, field) * smooth(34, 52, g.d) * 0.8);
    }
    const plot = this.sceneAt(g.s);
    const lawn = look.city ? 130 : 46;
    if (plot && g.d > 5 && g.d < lawn) {
      const { field: tone } = this.scenes[plot.id];
      if (tone) c.lerp(c2.set(tone), (look.city ? 0.95 : 0.62) * smooth(5, 9, g.d) * smooth(lawn - 4, lawn - 15, g.d) * Math.min(1, (g.s - plot.s0) / 30, (plot.s1 - g.s) / 30));
    }
    if (g.d > 8 && g.d < 36) for (const q of this.yards) if (g.side === q.side && g.s > q.s0 && g.s < q.s1) c.lerp(c2.set(0x82ab52), smooth(11, 13.5, g.d) * smooth(36, 31, g.d) * smooth(q.size + 1, q.size + 7, Math.hypot(x - q.x, z - q.z)) * Math.min(1, (g.s - q.s0) / 6));
    if (look.sea && g.side < 0) c.lerp(C.sand, smooth(SEA_Y + 5.5, SEA_Y + 2, g.y));
    if (g.river < 12) c.lerp(C.sand ?? C.dirt, 0.85 * smooth(g.riverY + 2.6, g.riverY + 0.8, g.y));
    c.lerp(C.rock, smooth(0.62, 0.95, slope) * 0.9);
    if (C.snow) c.lerp(C.snow, smooth(look.ground.snowLine - 14, look.ground.snowLine + 16, g.y - g.roadY + noise2(x / 110, z / 110, seed) * 22) * (1 - smooth(1.1, 1.7, slope) * 0.75));
    c.lerp(C.dirt, 0.4 * (1 - smooth(ROAD + 0.4, ROAD + 2.4, g.d + noise2(x / 5, z / 5, seed) * 1.1)));
    return c;
  }

  // ---------- kawałki ----------
  #newChunk() {
    const ground = new THREE.BufferGeometry();
    for (const [name, size] of [['position', 3], ['normal', 3], ['color', 3], ['uv', 2], ['farm', 1]]) ground.setAttribute(name, new THREE.BufferAttribute(new Float32Array((ROWS + 1) * NC * size), size));
    ground.setIndex(this.groundIndex);
    const road = new THREE.BufferGeometry();
    const { city } = this.look; for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2], ['pave', 1], ...(city ? [['street', 2], ['plan', 2]] : [])]) road.setAttribute(name, new THREE.BufferAttribute(new Float32Array((ROAD_STEPS + 1) * (city ? TOWN_RS : RS) * size), size));
    road.setIndex(city ? this.townIndex : this.roadIndex);
    const group = new THREE.Group();
    const land = new THREE.Mesh(ground, this.mats.ground), way = new THREE.Mesh(road, city ? this.mats.street : this.mats.road);
    land.receiveShadow = way.receiveShadow = true; way.renderOrder = ORDER.road; land.renderOrder = ORDER.land;
    ground.boundingSphere = new THREE.Sphere(); road.boundingSphere = new THREE.Sphere();
    group.add(land, way);
    let walk = null;
    if (this.look.city) {
      const g = new THREE.BufferGeometry(), n = (ROAD_STEPS + 1) * 6;
      for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2], ['pave', 1]]) g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(n * size), size));
      g.setIndex(this.walkIndex); g.boundingSphere = new THREE.Sphere(); walk = new THREE.Mesh(g, this.mats.walk); walk.receiveShadow = true; walk.renderOrder = ORDER.road; group.add(walk);
    }
    const inst = {};
    const list = [...[...this.kinds].map(([kind, n]) => [kind, Math.ceil(n * CH / 100 * (GRASSY.has(kind) ? 1.75 : 1.15)) + 2]), ...this.homes, ...this.stock, ['post', 14], ['rail', 72], ['bend', 6], ...Object.entries(FANS).map(([kind, [max]]) => [kind, max])];
    for (const [kind, max] of list) {
      const m = new THREE.InstancedMesh(model(kind), GRASSY.has(kind) ? this.mats.grass : this.mats.prop, max);
      m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3).fill(1), 3);
      m.boundingSphere = new THREE.Sphere();
      m.castShadow = SHADOW.has(kind);
      m.userData.max = max;
      inst[kind] = m; group.add(m);
    }
    // Miękkie cienie pod drzewami i kręgi światła pod latarniami.
    this.flat ??= new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    for (const [kind, max, mat, order] of [['shade', 240, this.mats.shade, 1], ['glow', 26, this.mats.glow, 2]]) {
      if (kind === 'glow' && !this.look.lamps) continue;
      const m = inst[kind] = new THREE.InstancedMesh(this.flat, mat, max);
      m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3).fill(1), 3);
      m.boundingSphere = new THREE.Sphere(); m.userData.max = max; m.renderOrder = order; group.add(m);
    }
    return { group, land, way, walk, inst, extras: [], solid: new Colliders(), heights: new Float32Array((ROWS + 3) * NC), info: Array.from({ length: (ROWS + 3) * NC }, () => ({})) };
  }
  #destroy(ch) {
    this.scene.remove(ch.group);
    ch.land.geometry.dispose(); ch.way.geometry.dispose(); ch.walk?.geometry.dispose();
    for (const m of Object.values(ch.inst)) m.dispose();
  }
  #release(ch) {
    ch.group.visible = false; ch.ready = false;
    for (const e of ch.extras) { ch.group.remove(e); if (e.isInstancedMesh) e.dispose(); if (e.userData.own) e.geometry.dispose(); }
    ch.extras.length = 0;
    this.pool.push(ch);
  }

  #start(index) {
    let ch = this.pool.pop();
    if (!ch) { ch = this.#newChunk(); this.scene.add(ch.group); }
    ch.index = index; ch.ready = false; ch.group.visible = false;
    const x0 = index * CH;
    ch.ox = x0; ch.oz = Math.round(this.route.at(this.route.sAtX(x0 + CH / 2)).z / 12) * 12;
    ch.group.position.set(ch.ox, 0, ch.oz);
    this.chunks.set(index, ch);
    const scene = this.sceneAt(this.route.sAtX(x0 + CH / 2));
    ch.props = this.mix.get(scene?.id ?? ''); ch.row = scene && this.scenes[scene.id].row; ch.scene = scene?.id;
    // Praca podzielona na etapy, każdy mieści się w ułamku klatki.
    const half = Math.ceil((ROWS + 3) / 2);
    this.jobs.push(
      { ch, index, run: () => this.#heights(ch, 0, half) }, { ch, index, run: () => this.#heights(ch, half, ROWS + 3) },
      { ch, index, run: () => this.#land(ch) }, { ch, index, run: () => this.#road(ch) },
      { ch, index, run: () => { this.#claim(ch); if (this.look.city) this.#walk(ch); } }, ...(this.look.city ? [{ ch, index, run: () => this.#rows(ch) }, { ch, index, run: () => this.#traffic(ch) }] : []),
      { ch, index, run: () => this.#scatter(ch, 0) }, { ch, index, run: () => this.#scatter(ch, 1) },
      { ch, index, run: () => { this.#extras(ch); ch.ready = true; ch.group.visible = !(this.old.size && index >= this.edge); } },
    );
  }

  #heights(ch, from, to) {
    const { route } = this;
    for (let r = from; r < to; r++) {
      const x = ch.ox + (r - 1) * (CH / ROWS), s = route.sAtX(x), mid = route.at(s).z;
      for (let c = 0; c < NC; c++) {
        const k = r * NC + c;
        ch.heights[k] = this.ground(x, mid + COLS[c], s, ch.info[k]).y;
        ch.info[k].z = mid + COLS[c];
      }
    }
  }
  #land(ch) {
    const { position, normal, color, uv, farm } = ch.land.geometry.attributes, step = CH / ROWS, H = ch.heights, I = ch.info;
    let lo = Infinity, hi = -Infinity;
    for (let r = 0; r <= ROWS; r++) for (let c = 0; c < NC; c++) {
      const i = r * NC + c, k = (r + 1) * NC + c;
      const l = c ? k - 1 : k, q = c < NC - 1 ? k + 1 : k;
      const x = r * step, z = I[k].z - ch.oz, y = H[k];
      // Siatka jest pochylona, więc normalną liczymy z dwóch wektorów stycznych.
      const ax = 2 * step, ay = H[k + NC] - H[k - NC], az = I[k + NC].z - I[k - NC].z;
      const by = H[q] - H[l], bz = I[q].z - I[l].z;
      let nx = -(ay * bz - az * by), ny = ax * bz, nz = -(ax * by);
      const len = Math.hypot(nx, ny, nz) || 1; nx /= len; ny /= len; nz /= len;
      position.setXYZ(i, x, y, z); normal.setXYZ(i, nx, ny, nz); uv.setXY(i, x / 12, z / 12);
      this.#colorAt(ch.ox + x, I[k].z, I[k], Math.hypot(nx, nz) / Math.max(ny, 0.05), c1);
      color.setXYZ(i, c1.r, c1.g, c1.b); farm.setX(i, I[k].farm);
      if (y < lo) lo = y; if (y > hi) hi = y;
    }
    position.needsUpdate = normal.needsUpdate = color.needsUpdate = uv.needsUpdate = farm.needsUpdate = true;
    ch.spots = 0; ch.lamps = 0;
    ch.land.geometry.boundingSphere.set(tmpP.set(CH / 2, (lo + hi) / 2, 0), 760 + (hi - lo) / 2);
    ch.midY = H[Math.floor((ROWS + 3) / 2) * NC + HALF.length - 1];
  }
  #road(ch) {
    if (this.look.city) return this.#street(ch);
    const { route } = this, { position, normal, uv, pave } = ch.way.geometry.attributes;
    const a = route.sAtX(ch.ox), b = route.sAtX(ch.ox + CH), p = {};
    for (let i = 0; i <= ROAD_STEPS; i++) {
      const s = lerp(a, b, i / ROAD_STEPS);
      route.at(s, p);
      const nx = -Math.sin(p.heading), nz = Math.cos(p.heading), rough = route.climb ? -clamp((p.grade - 0.02) / 0.12, 0, 1) : route.sectorAt(s) ? 1 : 0; // w prawo
      STRIP.forEach(([w, dy], c) => {
        const k = i * RS + c;
        position.setXYZ(k, p.x + nx * w - ch.ox, p.y + dy, p.z + nz * w - ch.oz);
        normal.setXYZ(k, -p.grade * Math.cos(p.heading), 1, -p.grade * Math.sin(p.heading));
        uv.setXY(k, (w + 4) / 8, s / 12); pave.setX(k, rough);
      });
    }
    position.needsUpdate = normal.needsUpdate = uv.needsUpdate = pave.needsUpdate = true;
    ch.way.geometry.boundingSphere.set(tmpP.set(CH / 2, ch.midY, 0), 130);
  }

  /** Jezdnia w mieście. Każdy odcinek zna rodzaj swojej ulicy i najbliższe skrzyżowanie, więc pasy i linie rysuje shader. */
  #street(ch) {
    const { route, town } = this, A = ch.way.geometry.attributes, a = route.sAtX(ch.ox), b = route.sAtX(ch.ox + CH), p = {}, zero = Math.floor(a / 480) * 480;
    for (let i = 0; i <= ROAD_STEPS; i++) {
      const s = lerp(a, b, i / ROAD_STEPS), mid = s - (b - a) / ROAD_STEPS / 2, near = town.near(mid), { code } = town.block(mid), L = town.kerb(s, -1), P = town.kerb(s, 1), rough = route.climb ? -clamp((route.at(s, p).grade - 0.02) / 0.12, 0, 1) : route.sectorAt(s) ? 1 : 0;
      route.at(s, p); const nx = -Math.sin(p.heading), nz = Math.cos(p.heading);
      [[-L - 0.9, -0.62], [-L, -0.055], [-2.6, -0.02], [0, 0.03], [2.6, -0.02], [P, -0.055], [P + 0.9, -0.62]].forEach(([w, dy], c) => {
        const k = i * TOWN_RS + c; A.position.setXYZ(k, p.x + nx * w - ch.ox, p.y + dy, p.z + nz * w - ch.oz); A.normal.setXYZ(k, -p.grade * Math.cos(p.heading), 1, -p.grade * Math.sin(p.heading));
        A.uv.setXY(k, (w + 4) / 8, s / 12); A.pave.setX(k, rough); A.street.setXY(k, w, s - zero); A.plan.setXY(k, near && Math.abs(near.s - mid) < 60 ? near.s - zero : -1e4, code + (near?.tram && Math.abs(near.s - mid) < 6 ? 8 : 0));
      });
    }
    for (const q of Object.values(A)) q.needsUpdate = true;
    ch.way.geometry.boundingSphere.set(tmpP.set(CH / 2, ch.midY, 0), 130);
  }

  /** Szerokość chodnika: przy ciągłej zabudowie sięga fasad, w parku to wąska ścieżka. */
  #pavement(s) { const q = this.blocks.find(o => s >= o.s0 && s < o.s1) ?? this.blocks.at(-1), at = q?.rows[0]?.at ?? 99; return at < 20 ? at + 0.8 : 7.4; }
  #walk(ch) {
    const { route, town } = this, { position, normal, uv } = ch.walk.geometry.attributes, a = route.sAtX(ch.ox), b = route.sAtX(ch.ox + CH), p = {}, S = Array.from({ length: ROAD_STEPS + 1 }, (_, i) => lerp(a, b, i / ROAD_STEPS)), gap = { 1: new Set(), [-1]: new Set() };
    // Przy wylocie bocznej ulicy dwa rzędy punktów stoją w tym samym miejscu, więc krawędź chodnika jest prosta.
    for (const o of town.cross) if (o.s > a && o.s < b) {
      const row = e => clamp(Math.floor(((o.s + e * o.half - a) / (b - a)) * ROAD_STEPS), 1, ROAD_STEPS - 2), i0 = row(-1), i1 = row(1);
      S[i0] = S[i0 + 1] = o.s - o.half; S[i1] = S[i1 + 1] = o.s + o.half; for (const side of [-1, 1]) if (o.reach[side]) for (let i = i0 + 1; i <= i1; i++) gap[side].add(i);
    }
    for (let i = 0; i <= ROAD_STEPS; i++) {
      const s = S[i], wide = this.#pavement(s), river = route.rivers.some(q => Math.abs(q.s - s) < q.span + 2.5), L = town.kerb(s, -1), P = town.kerb(s, 1); // na moście chodnika nie ma
      route.at(s, p); const nx = -Math.sin(p.heading), nz = Math.cos(p.heading);
      [[-Math.max(wide, L + 1.2), KERB], [-L - 0.02, KERB], [-L, -0.2], [P, -0.2], [P + 0.02, KERB], [Math.max(wide, P + 1.2), KERB]].forEach(([w, dy], c) => {
        const open = river || gap[Math.sign(w)].has(i), k = i * 6 + c, v = open ? Math.sign(w) * (ROAD + 0.9) : w, dist = Math.abs(v) - (w < 0 ? L : P); position.setXYZ(k, p.x + nx * v - ch.ox, p.y + (open ? -1.2 : dy), p.z + nz * v - ch.oz);
        normal.setXYZ(k, -p.grade * Math.cos(p.heading), 1, -p.grade * Math.sin(p.heading)); uv.setXY(k, dist / 8, s / 12);
      });
    }
    position.needsUpdate = normal.needsUpdate = uv.needsUpdate = true;
    ch.walk.geometry.boundingSphere.set(tmpP.set(CH / 2, ch.midY, 0), 130);
  }
  /** Domy wzdłuż ulicy: działka obok działki, frontem do drogi. Na łuku zewnętrzna strona jest dłuższa, więc domy są tam szersze. */
  #rows(ch) {
    const tree = ch.inst.roundTree, { route, look } = this, p = {}, g = {}, count = Object.fromEntries([...this.homes.keys()].map(kind => [kind, 0])), a = route.sAtX(ch.ox), b = route.sAtX(ch.ox + CH);
    for (const plot of this.blocks) for (const [order, q] of plot.rows.entries()) {
      const reach = q.at * 0.7 + q.w, n = Math.floor((plot.s1 - plot.s0) / q.w); if (n < 1 || plot.s0 > b + reach || plot.s1 < a - reach) continue;
      const w = (plot.s1 - plot.s0) / n, total = Object.values(q.set).reduce((sum, v) => sum + v, 0);
      for (let k = Math.max(0, Math.floor((a - reach - plot.s0) / w)); k < n && plot.s0 + k * w < b + reach; k++) for (const side of [-1, 1]) {
        const s = plot.s0 + (k + 0.5) * w, bend = (route.at(s + w / 2, p).heading - route.at(s - w / 2, p).heading) / w; route.at(s, p);
        const nx = -Math.sin(p.heading) * side, nz = Math.cos(p.heading) * side, x = p.x + nx * q.at, z = p.z + nz * q.at, mine = x >= ch.ox && x < ch.ox + CH; if (x < ch.ox - 20 || x >= ch.ox + CH + 20) continue; // sąsiednie domy tylko zajmują miejsce
        const r = rng(hash(`${route.seed}/${Math.round(plot.s0)}/${order}/${side}/${k}`)); if (r() < q.skip) continue;
        const o = this.town.near(s); if (o?.reach[side] && Math.abs(o.s - s) < (order ? w / 2 + (o.back?.w ?? 14) / 2 : w * 0.6)) continue; // tędy biegnie boczna ulica
        const bx = x + nx * 6, bz = z + nz * 6;
        if (route.rivers.some(o => Math.abs(o.s - s) < o.span + w / 2 + 6)) continue;
        if (route.sights.some(o => { const { size } = SIGHTS[o.type]; return o.side ? Math.hypot(bx - o.x, bz - o.z) < size + w * 0.5 + 3 : Math.abs(o.s - s) < (size ?? SIGHTS[o.type].any ?? -99) + w / 2; })) continue;
        if (q.at < 30 && this.yards.some(o => o.side === side && s > o.s0 && s < o.s1)) {
          if (!mine) continue;
          // Skwer: po dwa drzewa na każdej działce, w głębi, żeby nie zasłaniały widoku.
          for (let i = 0; i < 2; i++) { const d = 9 + i * 7 + r() * 5, tx = x + nx * d + Math.cos(p.heading) * (r() - 0.5) * w, tz = z + nz * d + Math.sin(p.heading) * (r() - 0.5) * w; if (tree && tx > ch.ox && tx < ch.ox + CH && this.#put(ch, 'roundTree', tree.count, tx, this.#surface(ch, tx, tz) - 0.12, tz, r() * 6.28, 0.6 + r() * 0.25, r.pick(look.tint.roundTree), r)) { ch.solid.add('roundTree', tx, tz, 0, 0.7); this.#seal(ch, 'roundTree', tree.count + 1); this.#shade(ch, 'roundTree', tx, this.#surface(ch, tx, tz), tz, 0.7); } }
          continue;
        }
        this.ground(bx, bz, s, g); if (g.river < 13 || g.d < (q.at + 6) * 0.86) continue; // bulwar przy rzece i miejsce, gdzie droga wraca
        let pick = r() * total, kind = null; for (const [id, v] of Object.entries(q.set)) { kind = id; if ((pick -= v) < 0) break; }
        const wide = clamp((w / q.w) * (1 - bend * q.at * side), 0.72, 1.5); ch.solid.add(kind, x, z, -p.heading + (side < 0 ? Math.PI : 0), wide, 1, 1);
        const m = ch.inst[kind], i = count[kind]; if (!mine || i >= m.userData.max) continue;
        const [lo, hi] = TALL[kind] ?? [0.96, 1.05], tints = look.tint[kind] ?? look.tint.wiezowiec ?? [0xffffff], tone = 0.94 + r() * 0.1;
        tmpM.compose(tmpP.set(x - ch.ox, Math.min(p.y, this.#surface(ch, x, z)) - 0.02, z - ch.oz), tmpQ.setFromEuler(tmpE.set(0, -p.heading + (side < 0 ? Math.PI : 0), 0)), tmpS.set(wide, lerp(lo, hi, r()), 1));
        m.setMatrixAt(i, tmpM); c1.set(r.pick(tints)); m.instanceColor.setXYZ(i, c1.r * tone, c1.g * tone, c1.b * tone); count[kind]++;
      }
    }
    // Przy bocznej ulicy domy stoją bokiem do głównej, a na jej końcu jeden zamyka widok.
    for (const o of this.town.cross) if (o.x > ch.ox - 40 && o.x < ch.ox + CH + 40) for (const side of [-1, 1]) {
      if (!o.reach[side]) continue; const mine = o.x >= ch.ox && o.x < ch.ox + CH, r = rng(o.seed + side), { front, back } = o, room = (back?.at ?? 64) - front.at - 13.2, n = front.w < 20 ? Math.floor(room / (front.w * 0.92)) : 0, cos = Math.cos(o.h), sin = Math.sin(o.h);
      const house = (set, w, t, dx, dz, wide) => {
        const list = Object.entries(set).filter(([id]) => id !== 'brownstone' || o.gap / 2 - o.half > 2.6); let pick = r() * list.reduce((sum, [, v]) => sum + v, 0), kind = null; for (const [id, v] of list) { kind = id; if ((pick -= v) < 0) break; } // schody przed wejściem nie mieszczą się w wąskiej uliczce
        const m = ch.inst[kind], i = count[kind], x = o.x + cos * t - sin * w, z = o.z + sin * t + cos * w; if (!m || this.ground(x + dx * 6, z + dz * 6, o.s, g).river < 13) return; ch.solid.add(kind, x, z, Math.atan2(dx, dz), wide, 1, 1); if (!mine || i >= m.userData.max) return;
        const [lo, hi] = TALL[kind] ?? [0.96, 1.05], tints = look.tint[kind] ?? look.tint.wiezowiec ?? [0xffffff], tone = 0.94 + r() * 0.1;
        tmpM.compose(tmpP.set(x - ch.ox, route.at(o.s + t, p).y - 0.06, z - ch.oz), tmpQ.setFromEuler(tmpE.set(0, Math.atan2(dx, dz), 0)), tmpS.set(wide, lerp(lo, hi, r()), 1)); m.setMatrixAt(i, tmpM); c1.set(r.pick(tints)); m.instanceColor.setXYZ(i, c1.r * tone, c1.g * tone, c1.b * tone); count[kind]++;
      };
      for (let k = 0; k < n; k++) for (const e of [-1, 1]) house(front.set, side * (front.at + 13 + (k + 0.5) * (room / n)), e * o.gap / 2, cos * e, sin * e, clamp(room / n / front.w, 0.8, 1.3));
      if (back) house(back.set, side * back.at, 0, -sin * side, cos * side, 1);
    }
    for (const kind in count) this.#seal(ch, kind, count[kind]);
  }
  /** Zaparkowane auta, przystanki i skrzyżowania. */
  #traffic(ch) {
    const { route, town } = this, count = {}, p = {}, a = route.sAtX(ch.ox), b = route.sAtX(ch.ox + CH);
    const put = (mine, kind, x, y, z, yaw, tint) => {
      if (isVehicle.has(kind) && ch.solid.hit(kind, x, z, yaw, 1, 1, 1, 0.05)) return; ch.solid.add(kind, x, z, yaw); const m = ch.inst[kind], n = count[kind] ??= 0; if (!mine || n >= m.userData.max) return; SLOPE.x = p.grade * Math.cos(p.heading); SLOPE.z = p.grade * Math.sin(p.heading);
      tmpM.compose(tmpP.set(x - ch.ox, y, z - ch.oz), tmpQ.setFromEuler(tmpE.set(0, yaw, 0)), tmpS.set(1, 1, 1)); m.setMatrixAt(n, isVehicle.has(kind) ? this.#lean(tmpM) : tmpM); c1.set(tint); m.instanceColor.setXYZ(n, c1.r, c1.g, c1.b); count[kind]++;
      if (SPOT[kind]) this.#shade(ch, kind, x, y, z, 1);
    };
    town.furnish(route.seed, a - 14, b + 14, (kind, s, w, turn, tint, walk) => { route.at(s, p); const x = p.x - Math.sin(p.heading) * w; put(x >= ch.ox && x < ch.ox + CH, kind, x, p.y + (walk ? KERB : -0.05), p.z + Math.cos(p.heading) * w, -p.heading + (walk ? (turn < 0 ? Math.PI : 0) : turn), tint); });
    for (const o of town.cross) if (o.x > ch.ox - 40 && o.x < ch.ox + CH + 40) town.corner(o, (kind, t, w, turn, tint, walk) => { route.at(o.s + t, p); put(o.x >= ch.ox && o.x < ch.ox + CH, kind, o.x + Math.cos(o.h) * t - Math.sin(o.h) * w, p.y + (walk ? KERB : -0.01), o.z + Math.sin(o.h) * t + Math.cos(o.h) * w, -o.h + (walk ? (turn < 0 ? Math.PI : 0) : turn), tint); });
    for (const kind of this.stock.keys()) this.#seal(ch, kind, count[kind] ?? 0);
  }

  /** Wysokość narysowanej siatki terenu w danym punkcie, żeby nic nie lewitowało ani się nie zapadało. */
  #surface(ch, x, z) {
    const f = clamp((x - ch.ox) / (CH / ROWS), 0, ROWS - 0.001) + 1, r = Math.floor(f), t = f - r, I = ch.info, H = ch.heights;
    const at = c => lerp(I[r * NC + c].z, I[(r + 1) * NC + c].z, t);
    let lo = 0, hi = NC - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (at(m) <= z) lo = m; else hi = m; }
    const a = at(lo), u = clamp((z - a) / (at(hi) - a), 0, 1);
    const y0 = lerp(H[r * NC + lo], H[r * NC + hi], u), y1 = lerp(H[(r + 1) * NC + lo], H[(r + 1) * NC + hi], u);
    this.under = (r - 1 + (t > 0.5 ? 1 : 0)) * NC + (u > 0.5 ? hi : lo); // najbliższy wierzchołek ziemi
    // Nachylenie zbocza, żeby cienie i kępy lasu leżały na ziemi.
    SLOPE.z = (lerp(H[r * NC + hi], H[(r + 1) * NC + hi], t) - lerp(H[r * NC + lo], H[(r + 1) * NC + lo], t)) / (at(hi) - a || 1);
    SLOPE.x = (y1 - y0 - SLOPE.z * (lerp(I[(r + 1) * NC + lo].z, I[(r + 1) * NC + hi].z, u) - lerp(I[r * NC + lo].z, I[r * NC + hi].z, u))) / (CH / ROWS);
    return lerp(y0, y1, t) + (this.look.city ? KERB : 0);
  }
  /** Wysokość chodnika albo wylotu bocznej ulicy s metrów od startu i w metrów w bok. Teren jest pod nimi obniżony, więc sam nie wystarczy. */
  #deck(s, w) {
    const { town, route } = this; if (!town) return undefined;
    const a = Math.abs(w), kerb = town.kerb(s, w); if (a < kerb || a > Math.max(this.#pavement(s), kerb + 1.2) || route.rivers.some(q => Math.abs(q.s - s) < q.span + 2.5)) return undefined;
    const p = route.at(s, DECK); SLOPE.x = p.grade * Math.cos(p.heading); SLOPE.z = p.grade * Math.sin(p.heading);
    return p.y + (town.opening(s, w, 0) ? -0.01 : KERB);
  }
  /** Miejsce na ziemi: s metrów od startu i w metrów w bok od osi drogi. Dla zwierząt, które się ruszają. */
  foot(s, w, out) {
    if (this.place) return this.place.foot(s, w, out);
    const p = this.route.at(s, out), x = p.x - Math.sin(p.heading) * w, z = p.z + Math.cos(p.heading) * w, a = Math.abs(w), road = p.y - (a < 3.8 ? 0.01 : 0.05 + (a - 3.8) * 0.63);
    if (this.town && a > 3.7 && a < this.town.kerb(s, w)) p.y -= 0.05; else if (a > 3.7) { const ch = this.chunks.get(Math.floor(x / CH)), y = this.#deck(s, w) ?? (ch?.ready ? this.#surface(ch, x, z) : this.ground(x, z, s, FOOT).y); p.y = a < 4.7 ? Math.max(road, y) : y; } else p.y = road;
    p.x = x; p.z = z;
    return p;
  }
  /** Gdzie na jezdni jest pas jazdy w: na ulicy z torami dalej w prawo, na asfalcie. */
  lane(s, w) { return this.place ? this.place.lane(s, w) : this.town ? this.town.ride(s, w) : w; }
  /** Jak daleko od osi drogi można dobiec: w mieście tylko do ściany domów. */
  room(s, far) { if (this.place) return this.place.room(s, far); const front = this.town?.block(s).rows[0]?.at; return front && front < 30 ? Math.min(far, front - 1.6) : far; }
  /** Wszystko, na co można wpaść między s0 a s1, do `wide` metrów od osi drogi: miejsce wzdłuż, w bok i promień. */
  obstacles(s0, s1, wide) {
    if (this.place) return this.place.obstacles(s0, s1, wide);
    const { route } = this, list = [], x0 = route.at(s0).x, x1 = route.at(s1).x, p = {};
    for (const ch of this.chunks.values()) {
      if (!ch.ready || ch.ox > x1 || ch.ox + CH < x0) continue;
      for (const { kind, x, z, far, sin, cos, boxes } of ch.solid.list) {
        if (x < x0 - far || x > x1 + far || FAUNA.has(kind) || kind === 'bush') continue;
        const s = route.sAtX(x); route.at(s, p);
        const w = (z - p.z) * Math.cos(p.heading), turn = Math.abs(cos * Math.cos(p.heading) - sin * Math.sin(p.heading)); let r = LEAFY.has(kind) ? Math.max(0.7, (SPOT[kind]?.[0] ?? 0) * 0.6) : 0, deep = r;
        for (const { half: [a, b] } of [...boxes[0], ...boxes[1]]) { const c = Math.sqrt(1 - Math.min(1, turn * turn)); r = Math.max(r, a * turn + b * c); deep = Math.max(deep, b * turn + a * c); }
        if (r && Math.abs(w) < wide + deep) list.push({ s: s + (z - p.z) * Math.sin(p.heading), w, r });
      }
    }
    return list;
  }
  /** Pochyla egzemplarz razem ze zboczem, ale drzewa zostawia w pionie. */
  #lean(m, slope = SLOPE) { const e = m.elements; for (let c = 0; c < 12; c += 4) e[c + 1] += e[c] * slope.x + e[c + 2] * slope.z; return m; }
  #shade(ch, kind, x, y, z, scale) {
    const m = ch.inst.shade, [radius, tall] = SPOT[kind], { sun } = this.look;
    if (ch.spots >= m.userData.max) return;
    const cast = Math.min(1 / Math.tan(sun.alt), 1.5) * tall * scale, dx = -Math.cos(sun.az) * cast * 0.6, dz = -Math.sin(sun.az) * cast * 0.6, w = radius * 2.3 * scale;
    tmpM.compose(tmpP.set(x - ch.ox + dx, y + 0.1 + dx * SLOPE.x + dz * SLOPE.z, z - ch.oz + dz), tmpQ.setFromEuler(tmpE.set(0, -sun.az, 0)), tmpS.set(w + cast * 0.8, 1, w));
    m.setMatrixAt(ch.spots++, this.#lean(tmpM));
  }
  #lamp(ch, x, y, z, size, color, slope) {
    const m = ch.inst.glow;
    if (!m || ch.lamps >= m.userData.max) return;
    tmpM.compose(tmpP.set(x - ch.ox, y, z - ch.oz), tmpQ.identity(), tmpS.set(size, 1, size));
    c1.set(color); m.instanceColor.setXYZ(ch.lamps, c1.r, c1.g, c1.b);
    m.setMatrixAt(ch.lamps++, this.#lean(tmpM, slope));
  }
  #put(ch, kind, n, x, y, z, yaw, scale, tint, r) {
    const m = ch.inst[kind];
    if (n >= m.userData.max) return false;
    const wobble = kind === 'rail' || kind === 'post' || kind === 'fence' ? 1 : 0.92 + r() * 0.16;
    tmpM.compose(tmpP.set(x - ch.ox, y, z - ch.oz), tmpQ.setFromEuler(tmpE.set(0, yaw, 0)), tmpS.set(scale, scale * wobble, scale));
    m.setMatrixAt(n, SPOT[kind]?.[2] || kind === 'fence' ? this.#lean(tmpM) : tmpM); // płot idzie po zboczu, a jego słupki zostają w pionie
    if (tint !== undefined) { c1.set(tint); const k = 0.9 + r() * 0.2; m.instanceColor.setXYZ(n, c1.r * k, c1.g * k, c1.b * k); }
    return true;
  }
  /** Kępka trawy bierze część koloru od ziemi, na której rośnie, więc się od niej nie odcina. */
  #soak(ch, n) { const { array: G } = ch.land.geometry.attributes.color, { array: T } = ch.inst.grass.instanceColor, k = this.under * 3; for (let i = 0; i < 3; i++) T[n * 3 + i] = lerp(T[n * 3 + i], G[k + i], 0.55); }
  #seal(ch, kind, n) {
    const m = ch.inst[kind];
    m.count = n; m.visible = n > 0;
    m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true;
    around(m, n);
  }

  /** Miejsce d metrów od osi drogi, którego x wypada dokładnie na siatce. Krawężnik mierzymy tam, gdzie rzecz naprawdę stanie, a nie tam, gdzie ją wylosowano: na ukośnej ulicy to kilka metrów różnicy. */
  #spot(x, d, side, half, curb, p) {
    const { route, town } = this; let s = route.sAtX(x), w = d * side; route.at(s, p);
    if (!town) { SITE.s = s; SITE.w = w; SITE.x = p.x; SITE.z = p.z + w / Math.cos(p.heading); return SITE; }
    for (let i = 0; i < 3; i++) { if (curb) w = side * (d + Math.max(town.kerb(s - half, side), town.kerb(s, side), town.kerb(s + half, side)) - EDGE); s = route.sAtX(x + Math.sin(p.heading) * w); route.at(s, p); }
    SITE.s = s; SITE.w = w; SITE.x = p.x - Math.sin(p.heading) * w; SITE.z = p.z + Math.cos(p.heading) * w; return SITE;
  }
  /** Rezerwuje miejsce temu, co nie może się przesunąć: bramom, kamieniom z kilometrami, radarom, zabytkom i barierom. */
  #claim(ch) {
    const { route, look } = this, { solid } = ch, p = {}, near = (x, pad) => x > ch.ox - pad && x < ch.ox + CH + pad;
    solid.clear(); if (ch.inst.roundTree) ch.inst.roundTree.count = 0;
    for (const m of this.markers) if (near(m.x, 8)) { const km = m.kind === 'km', off = km ? (look.city ? ROAD + 1.1 : STONE) : 0; solid.add(km ? 'kamien' : 'brama', m.x - Math.sin(m.heading) * off, m.z + Math.cos(m.heading) * off, -m.heading); }
    for (const q of route.events) if (q.type === 'radar') { route.at(q.s1, p); if (near(p.x, 8)) solid.add('radar', p.x - Math.sin(p.heading) * (ROAD + 1.4), p.z + Math.cos(p.heading) * (ROAD + 1.4), -p.heading); }
    for (const q of route.sights) if (this.#massive(q) && near(q.x, 90)) solid.add(q.type, q.x, q.z, -Math.atan2(q.sin, q.cos) + (q.side < 0 ? Math.PI : 0));
    this.#roadside(ch);
  }
  /** Zabytki stojące na ziemi. Mosty, wiadukty i galerie omijamy osobno, bo droga idzie pod nimi albo środkiem. */
  #massive(q) { return (q.side || (this.look.city && !SIGHTS[q.type].any)) && !this.route.rivers.some(o => o.style === q.type); }

  #scatter(ch, part) {
    const { route, look } = this, g = {}, p = {}, { solid } = ch;
    for (const kind of this.order[part]) {
      let n = kind === 'roundTree' ? ch.inst.roundTree.count : 0; // drzewa na skwerach już stoją
      if (!ch.props.get(kind)?.[1]) { this.#seal(ch, kind, n); continue; }
      const [, per100, from, far, s0, s1, clump] = ch.props.get(kind), row = ch.row === kind;
      const near = from < 10 ? from - 0.8 : from;
      const r = rng(hash(`${route.seed}/${ch.index}/${kind}`));
      const aligned = ALIGNED.has(kind), lamp = Boolean(look.lamps?.[kind]) || kind === 'lantern';
      const amount = ((per100 * CH) / 100) * (GRASSY.has(kind) ? this.lush : 1), want = Math.floor(amount) + (r() < amount % 1 ? 1 : 0);
      const seed = route.seed + kind.length * 101 + kind.charCodeAt(1), tints = look.tint[kind] ?? COATS[kind] ?? (kind === 'neon' ? [0xff2f8e, 0x19e3ff, 0xffd000, 0x8dff5a] : kind === 'balloon' ? [0xe8413a, 0xffb52e, 0x2e9be6, 0x8d5be0] : undefined);
      // Rzecz, która na coś trafia, przesuwa się o krok wzdłuż drogi albo trochę bliżej niej. Gdy nigdzie nie ma miejsca, nie staje wcale.
      const body = part ? null : shape(kind, (s0 + s1) / 2), chain = kind === 'fence' || kind === 'winorosl';
      const half = body ? Math.min(2.5, ((aligned ? body.half : body.far) * (s0 + s1)) / 2) : 0, step = Math.max(0.7, half), edge = !body || chain ? 0 : LEAFY.has(kind) ? 1.5 : Math.min(12, ((aligned ? body.half + 0.8 : body.far) * (s0 + s1)) / 2), tries = !body || chain ? ONCE : lamp || from < 6.6 ? ALONG : AROUND;
      for (let i = 0; i < want; i++) {
        let x = ch.ox + r() * CH;
        let d = near + (far - near) * r() ** (far > 60 ? 2 : GRASSY.has(kind) ? 1.7 : 1.25); // trawa rośnie najgęściej przy samej drodze
        let side = r() < 0.5 ? -1 : 1;
        if (row) { x = ch.ox + (((i >> 1) + 0.5) / Math.ceil(want / 2)) * CH; side = i % 2 ? 1 : -1; }
        if (kind === 'winorosl') { x = ch.ox + ((i % 12) + 0.5) * (CH / 12); side = Math.floor(i / 12) % 2 ? 1 : -1; d = from + Math.floor(i / 24) * 3.3; }
        if (kind === 'streetLamp' || kind === 'lantern' || kind === 'latarnia' || kind === 'lampiony') { x = ch.ox + ((i + 0.5) / want) * CH; side = (ch.index + i) % 2 ? 1 : -1; }
        if (kind === 'fence') { x = ch.ox + ((i + 0.5) / want) * CH; side = noise2(x / 130, 1.5, seed) > 0 ? 1 : -1; }
        if (look.sea && kind === 'boat') side = -1;
        if (look.sea && kind === 'lighthouse') side = -1;
        const spin = r(), grown = s0 + (s1 - s0) * r();
        for (const [along, back] of tries) {
          const { s, w, x: wx, z: wz } = this.#spot(clamp(x + along * step, ch.ox + edge, ch.ox + CH - edge), d + back, side, half, d < 6.6, p), dist = Math.abs(w);
          if (dist < 15 && !SMALL.has(kind) && !look.lamps?.[kind] && this.#cheered(s)) break; // tu stoją kibice
          if (!body && look.city && this.sceneAt(s)?.id !== ch.scene) break; // trawa z parku nie wyrasta z chodnika sąsiedniej ulicy
          if (back && this.town && dist < this.town.kerb(s, side) + 1.5) continue; // za blisko krawężnika
          if (this.town?.opening(s, side, Math.max(SMALL.has(kind) ? 0.7 : 1.9, half + 0.3))) continue;
          if (route.sights.length && !SMALL.has(kind) && this.#built(wx, wz, s, dist)) break;
          if (clump && noise2(wx / 46, wz / 46, seed) < clump * 1.15 - 0.62) break;
          this.ground(wx, wz, s, g);
          if (g.river < (SMALL.has(kind) ? 1.5 : 7) && kind !== 'boat') break;
          if (g.arm < Math.max(near * 0.93, 5)) break; // na bocznej drodze nic nie rośnie
          if (!SMALL.has(kind) && this.#wedge(wx, wz, s, p.z)) break; // przed drogowskazem nic go nie zasłania
          if (g.d < near * 0.93) break; // droga zakręca i jest tu bliżej, niż się wydaje
          const top = this.#deck(s, w) ?? this.#surface(ch, wx, wz);
          if (SPOT[kind]?.[2] && Math.hypot(SLOPE.x, SLOPE.z) > 0.7) break; // na stromym nasypie kępa lasu wisiałaby w powietrzu
          let y = top - 0.05;
          if (row && look.city && Math.abs(p.grade) > 0.09) y -= 0.1;
          if (kind === 'boat') { if (top > SEA_Y - 3) break; y = SEA_Y - 0.15; }
          else if (look.sea && top < SEA_Y + (SMALL.has(kind) ? 2.4 : 1.6)) break;
          if (kind === 'balloon') y = Math.max(g.y, p.y) + 6 + spin * 26;
          const yaw = kind === 'boat' ? spin * 6.3 : aligned ? -p.heading + (side < 0 ? Math.PI : 0) + (d > 20 && kind !== 'tower' ? (spin - 0.5) * 0.5 : 0) : spin * 6.283;
          const size = kind === 'rock' ? clamp(grown, 0.45, Math.max(0.45, (dist - 4.3) / 1.6)) : grown; // wielki głaz nie wchodzi na jezdnię
          if (body && solid.hit(kind, wx, wz, yaw, size, size, size, 0.12, look.city ? 1.4 : 0.35)) continue;
          if (this.#put(ch, kind, n, wx, y, wz, yaw, size, tints && r.pick(tints), r)) {
            if (kind === 'grass' && !look.city) this.#soak(ch, n); n++; if (body) solid.add(kind, wx, wz, yaw, size);
            if (SPOT[kind]) this.#shade(ch, kind, wx, top, wz, s0 + (s1 - s0) * 0.5);
            const light = look.lamps?.[kind];
            if (light) { const q = (dist - light[2]) / dist, tilt = { x: p.grade * Math.cos(p.heading), z: p.grade * Math.sin(p.heading) }; this.#lamp(ch, lerp(p.x, wx, q), p.y + 0.07 + (look.city ? KERB : 0), lerp(p.z, wz, q), light[1], light[0], tilt); }
          }
          break;
        }
      }
      this.#seal(ch, kind, n);
    }
  }
  /** Czy w tym miejscu stoi wiadukt, galeria albo łuk. */
  #built(x, z, s, d) {
    return this.route.sights.some(q => (q.side ? Math.hypot(x - q.x, z - q.z) < SIGHTS[q.type].size + 2 : SIGHTS[q.type].any ? d < 170 && Math.abs((x - q.x) * q.cos + (z - q.z) * q.sin) < SIGHTS[q.type].any : d < 19 && Math.abs(s - q.s) < q.len / 2 + 7));
  }
  /** Klin między dwiema drogami od rozjazdu do drogowskazu. */
  #wedge(x, z, s, mid) {
    const { route } = this, f = route.forks.find(q => s > q.s && s < q.s + 60); if (!f) return false;
    const q = route.armOf(f), k = clamp(Math.round((s - q.s0) / 4), 0, q.n - 1); return (z - mid) * (z - q.z[k]) < 0;
  }
  #cheered(s) { return this.markers.some(m => CROWD[m.kind] && s > m.s + CROWD[m.kind][0] - 5 && s < m.s + CROWD[m.kind][1] + 5); }
  /** Słupki co 24 m, a na zakrętach, nad skarpą i przed mostem stalowe bariery. Na ostrych łukach także tablice ze strzałkami. */
  #roadside(ch) {
    const { route, look } = this, r = rng(ch.index + 5), p = {}, g = {}, t = {};
    let posts = 0, rails = 0, signs = 0;
    if (look.city) { for (const kind of ['post', 'rail', 'bend']) this.#seal(ch, kind, 0); return; }
    const a = route.sAtX(ch.ox), b = route.sAtX(ch.ox + CH), beside = (s, d) => { route.at(s, p); return [p.x - Math.sin(p.heading) * d, p.z + Math.cos(p.heading) * d]; };
    // Na moście i w galerii stoją już murki i filary.
    const free = (s, pad) => !route.rivers.some(q => Math.abs(q.s - s) < Math.ceil(q.span) + pad) && !route.sights.some(q => q.type === 'galeria' && Math.abs(q.s - s) < q.len / 2 + 2.5);
    const barrier = (s, side) => {
      const [x, z] = beside(s, RAIL * side), yaw = -p.heading + (side < 0 ? Math.PI : 0); if (ch.solid.hit('rail', x, z, yaw, 1, 1, 1, 0)) return; ch.solid.add('rail', x, z, yaw); if (x < ch.ox || x >= ch.ox + CH || !this.#put(ch, 'rail', rails, x, p.y - 0.16, z, yaw, 1, undefined, r)) return;
      // Po zewnętrznej stronie łuku kawałki są trochę dłuższe, żeby się stykały.
      const m = ch.inst.rail, E = tmpM.elements, long = 1 - RAIL * side * (route.at(s + 2, t).heading - route.at(s - 2, t).heading) / 4; E[0] *= long; E[2] *= long; m.setMatrixAt(rails++, this.#lean(tmpM, { x: p.grade * Math.cos(p.heading), z: p.grade * Math.sin(p.heading) }));
    };
    if (!look.night) for (const q of route.rivers) if (Math.abs(q.x - ch.ox - CH / 2) < CH / 2 + q.span + 20) for (const e of [-1, 1]) for (const side of [-1, 1]) for (let i = 0; i < 3; i++) barrier(q.s + e * (Math.ceil(q.span) + 4.5 + i * 4), side); // bariera prowadzi do czoła mostu
    for (let k = Math.floor(a / 24); k * 24 < b; k++) {
      if (route.forks.some(f => k * 24 > f.s - 30 && k * 24 < f.s + 66)) continue; // wylot drugiej drogi jest wolny
      const s0 = k * 24, mid = s0 + 12, bend = (route.at(mid + 14).heading - route.at(mid - 14).heading) / 28, outer = bend > 0 ? -1 : 1;
      if (route.rivers.some(q => Math.abs(q.s - mid) < q.span + 8) || route.sights.some(q => q.type === 'galeria' && Math.abs(q.s - mid) < q.len / 2 + 6)) continue;
      for (const side of [-1, 1]) {
        const [x, z] = beside(mid, 15 * side); this.ground(x, z, mid, g);
        const railed = !look.night && ((side === outer && Math.abs(bend) > 0.0115) || g.y < g.roadY - 3.4);
        if (railed) { for (let s = s0 + 2; s < s0 + 24; s += 4) if (free(s, 16.5)) barrier(s, side); }
        else if (free(s0, 15.5)) {
          const [px, pz] = beside(s0, POST * side);
          if (px >= ch.ox && px < ch.ox + CH && !ch.solid.hit('post', px, pz, -p.heading) && this.#put(ch, 'post', posts, px, this.#surface(ch, px, pz), pz, -p.heading, 1, undefined, r)) { posts++; ch.solid.add('post', px, pz, -p.heading); }
        }
        if (side === outer && Math.abs(bend) > 0.0145) {
          const [bx, bz] = beside(mid, BEND * side);
          if (bx >= ch.ox && bx < ch.ox + CH && this.#put(ch, 'bend', signs, bx, p.y - 0.25, bz, -p.heading + (bend > 0 ? -1 : 1) * 1.35, 1, undefined, r)) { signs++; ch.solid.add('bend', bx, bz, -p.heading + (bend > 0 ? -1 : 1) * 1.35); }
        }
      }
    }
    this.#seal(ch, 'post', posts); this.#seal(ch, 'rail', rails); this.#seal(ch, 'bend', signs);
  }

  #extras(ch) {
    const { route } = this, r = rng(ch.index * 31 + route.seed), p = {};
    const fans = Object.fromEntries(Object.keys(FANS).map(kind => [kind, 0]));
    const stand = (d, side, at) => {
      const who = r.pick(CROWDERS), turn = (r() - 0.5) * 0.9, size = 0.96 + r() * 0.12, shirt = r.pick(SHIRTS);
      for (const [along, back] of ROOM) {
        const { s, w, x, z } = this.#spot(clamp(at + along, ch.ox + 0.9, ch.ox + CH - 0.9), d + back, side, 0.3, true, p), yaw = -p.heading + (side < 0 ? Math.PI : 0) + turn;
        if (this.town?.opening(s, side, 0.8) || ch.solid.hit(who, x, z, yaw, size)) continue;
        if (this.#put(ch, who, fans[who], x, this.#deck(s, w) ?? this.#surface(ch, x, z), z, yaw, size, shirt, r)) { fans[who]++; ch.solid.add(who, x, z, yaw, size); }
        return;
      }
    };
    const crowd = (s0, s1, every) => {
      for (let s = s0; s < s1; s += every * (0.6 + r() * 0.8)) for (const side of [-1, 1]) {
        if (r() < 0.25) continue;
        route.at(s, p);
        if (p.x < ch.ox || p.x >= ch.ox + CH) continue;
        stand(ROAD + 0.8 + r() * 1.2, side, p.x);
      }
    };
    // We wsi i w mieście małe grupki stoją przy drodze także między bramami.
    const from = route.sAtX(ch.ox), to = route.sAtX(ch.ox + CH);
    if (FOLK.has(this.sceneAt((from + to) / 2)?.id)) for (let s = from + 6 + r() * 30; s < to - 8; s += 24 + r() * 44) {
      if (this.#cheered(s) || route.rivers.some(q => Math.abs(q.s - s) < q.span + 14) || route.sights.some(q => Math.abs(q.s - s) < (q.len ?? 30) / 2 + 10)) continue;
      const side = r() < 0.5 ? -1 : 1, n = r.int(2, 4);
      const q = this.#spot(route.at(s, p).x, 5.4, side, 0.3, true, p); if (Math.abs((this.#deck(q.s, q.w) ?? this.#surface(ch, q.x, q.z)) - p.y) > 1.1) continue; // skarpa
      for (let i = 0; i < n; i++) { const { x } = route.at(s + i * r.range(0.8, 1.3), p); if (x < ch.ox + CH) stand(ROAD + 1.5 + r() * 0.9, side, x); }
    }
    for (const m of this.markers) {
      const wide = m.kind === 'km' ? 0 : 45;
      if (m.x < ch.ox - wide || m.x >= ch.ox + CH + wide) continue;
      const fanZone = CROWD[m.kind];
      if (fanZone) crowd(m.s + fanZone[0], m.s + fanZone[1], fanZone[2]);
      if (m.x >= ch.ox && m.x < ch.ox + CH) ch.extras.push(m.kind === 'km' ? this.#stone(ch, m) : this.#gate(ch, m));
    }
    for (const q of route.sights) if (q.x >= ch.ox && q.x < ch.ox + CH) ch.extras.push(...this.#sight(ch, q));
    for (const q of route.events) if (q.type === 'radar') { route.at(q.s1, p); if (p.x >= ch.ox && p.x < ch.ox + CH) ch.extras.push(this.#radarPost(ch, p)); }
    for (const o of this.town?.cross ?? []) if (o.x >= ch.ox && o.x < ch.ox + CH) {
      const { way, walk } = crossRoad(o, { wide: this.#pavement(o.s), cobble: this.town.T.streets[o.street].cobble, height: t => route.at(o.s + t, p).y });
      for (const [g, mat] of [[way, this.mats.lane], [walk, this.mats.walk]]) { const m = new THREE.Mesh(g, mat); m.position.set(o.x - ch.ox, 0, o.z - ch.oz); m.receiveShadow = true; m.renderOrder = ORDER.road; m.userData.own = true; ch.extras.push(m); }
    }
    for (const who in fans) this.#seal(ch, who, fans[who]);
    this.#seal(ch, 'shade', ch.spots); if (ch.inst.glow) this.#seal(ch, 'glow', ch.lamps);
    for (const e of ch.extras) ch.group.add(e);
  }

  #sight(ch, q) {
    const { route } = this;
    if (route.rivers.some(o => o.style === q.type)) return []; // ten zabytek jest mostem i stoi już nad rzeką
    const y = route.heightAt(q.s), geo = structure(q.type, route.biome), list = [];
    const place = (o, dy = 0) => { o.position.set(q.x - ch.ox, y + dy, q.z - ch.oz); o.rotation.y = -Math.atan2(q.sin, q.cos) + (q.side < 0 ? Math.PI : 0); return o; };
    if (q.side) {
      const m = place(new THREE.InstancedMesh(geo, this.mats.prop, 1), KERB); m.setMatrixAt(0, tmpM.identity()); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array([1, 1, 1]), 3);
      m.computeBoundingSphere(); m.castShadow = true; list.push(m);
      // Plac z tych samych płyt co chodnik. W parku zostaje trawa.
      if (!this.scenes[this.sceneAt(q.s)?.id]?.field && SIGHTS[q.type].size > 10) {
        const size = SIGHTS[q.type].size + 6, g = new THREE.CircleGeometry(size, 40).rotateX(-Math.PI / 2), { uv, position } = g.attributes; for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.06 + position.getX(i) / 8, position.getZ(i) / 12);
        const f = place(new THREE.Mesh(g, this.mats.walk), KERB * 0.6); f.receiveShadow = true; f.userData.own = true; list.push(f);
      }
      return list;
    }
    if (q.type === 'galeria') {
      // Kawałki po 8 m idą za łukiem drogi, ściana stoi od strony zbocza.
      const n = Math.round(q.len / 8), m = new THREE.InstancedMesh(geo, this.mats.prop, n), p = {}, g = {}, up = [-1, 1].map(w => { route.at(q.s, p); return this.ground(p.x - Math.sin(p.heading) * 24 * w, p.z + Math.cos(p.heading) * 24 * w, q.s, g).y; }), flip = up[1] > up[0];
      m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); c1.copy(this.colors.a);
      for (let i = 0; i < n; i++) {
        route.at(q.s + (i - (n - 1) / 2) * 8, p);
        tmpM.compose(tmpP.set(p.x - ch.ox, p.y, p.z - ch.oz), tmpQ.setFromEuler(tmpE.set(0, -p.heading + (flip ? Math.PI : 0), (flip ? -1 : 1) * Math.atan(p.grade), 'YXZ')), tmpS.set(1, 1, 1));
        m.setMatrixAt(i, tmpM); m.instanceColor.setXYZ(i, c1.r, c1.g, c1.b);
      }
      m.computeBoundingSphere(); m.castShadow = true; m.userData.roof = { y: y + 5, x: q.x, reach: q.len / 2 + 24 }; list.push(m);
      return list;
    }
    const body = place(new THREE.Mesh(geo, this.mats.prop)); body.castShadow = q.type !== 'estakada'; list.push(body);
    if (MOVING[q.type]) {
      const m = place(new THREE.Mesh(structure(MOVING[q.type]), this.mats.prop), q.type === 'wiadukt' ? 13.2 : 8.4);
      m.userData.ride = { x: m.position.x, z: m.position.z, sin: q.sin, cos: q.cos, from: q.s, train: q.type === 'wiadukt' };
      list.push(m); this.movers.push(m);
    }
    return list;
  }
  #radarPost(ch, p) {
    const g = new THREE.Group(), face = new THREE.Mesh(this.radarGeo ??= new THREE.PlaneGeometry(1.24, 1.24), this.radarMat);
    face.position.set(-0.1, 2.9, 0); face.rotation.y = -Math.PI / 2;
    g.add(new THREE.Mesh(model('radar'), this.mats.prop), face);
    g.position.set(p.x - Math.sin(p.heading) * (ROAD + 1.4) - ch.ox, p.y - 0.3, p.z + Math.cos(p.heading) * (ROAD + 1.4) - ch.oz); g.rotation.y = -p.heading;
    return g;
  }

  #gate(ch, m) {
    const g = new THREE.Group();
    this.gateGeo ??= { banner: new THREE.PlaneGeometry(8.2, 1.28), flat: new THREE.PlaneGeometry(ROAD * 1.76, 1).rotateX(-Math.PI / 2).rotateY(Math.PI / 2) };
    // Dmuchana brama jak na wyścigu.
    const arch = this.gateGeo[m.kind] ??= (() => {
      const b = new Builder(5), color = this.gates[m.kind][1], P = [[4.9, -0.3], [4.9, 4.6], [4.55, 5.65], [3.75, 6.3], [2.6, 6.5]], o = { sides: 12, gloss: 0.35, shade: [1, 1] };
      for (const s of [-1, 1]) {
        P.slice(1).forEach(([z, y], i) => tube(b, [0, P[i][1], P[i][0] * s], [0, y, z * s], 0.52, 0.52, i === 0 ? color : i % 2 ? 0xffffff : color, o));
        b.add(box(1.5, 1, 1.5), 0x3b444a, { at: [0, -0.25, 4.9 * s] });
        for (const x of [-1, 1]) tube(b, [0.2 * x, 5.4, 4.8 * s], [2.6 * x, 0, 6.2 * s], 0.015, 0.015, 0xe8e8e8, { sides: 4 });
      }
      tube(b, [0, 6.5, -2.65], [0, 6.5, 2.65], 0.52, 0.52, color, o); b.add(box(1, 1.42, 8.4), color, { at: [0, 6.1, 0], shade: [0.8, 1] });
      return b.build();
    })();
    const body = new THREE.Mesh(arch, this.mats.prop); body.castShadow = this.shadows; g.add(body);
    for (const [x, ry] of [[-0.52, -Math.PI / 2], [0.52, Math.PI / 2]]) { const t = new THREE.Mesh(this.gateGeo.banner, this.labels?.get(m.label) ?? this.gateMat[m.kind]); t.position.set(x, 6.1, 0); t.rotation.y = ry; g.add(t); }
    if (m.kind === 'meta' || m.kind === 'start') {
      const l = new THREE.Mesh(this.gateGeo.flat, this.mats.checker);
      l.position.y = 0.03; l.rotation.z = Math.atan(m.grade); g.add(l);
    }
    g.position.set(m.x - ch.ox, m.y, m.z - ch.oz); g.rotation.y = -m.heading;
    return g;
  }
  #stone(ch, m) {
    this.stoneGeo ??= new THREE.BoxGeometry(0.34, 1, 0.62);
    this.stoneMats ??= new Map();
    if (!this.stoneMats.has(m.km)) this.stoneMats.set(m.km, new THREE.MeshLambertMaterial({ map: stoneTexture(m.km) }));
    const q = new THREE.Mesh(this.stoneGeo, this.stoneMats.get(m.km));
    const off = this.look.city ? ROAD + 1.1 : STONE;
    q.position.set(m.x - Math.sin(m.heading) * off - ch.ox, m.y + (this.look.city ? 0.52 : 0.15), m.z + Math.cos(m.heading) * off - ch.oz);
    q.rotation.y = -m.heading; q.scale.setScalar(1.25);
    return q;
  }

  // ---------- pogoda ----------
  /** Miesza barwy nieba, światło, mgłę i wilgoć według pogody w tym miejscu. fair: tylko najlepsza pogoda. */
  #blend(fair = false) {
    const { look, weather, air, tones: [A, B, C], scene: { fog } } = this, S = this.skyUniforms, U = this.seaUniforms;
    if (weather && !fair) weather.at(this.s, air);
    const { grey, rain, fog: haze, mist, bow, pool, damp } = air, thick = haze * 0.92, open = 1 - thick;
    const tint = (k, to) => { to.copy(A[k]); if (weather) to.lerp(B[k], grey).lerp(C[k], thick); return to; }, size = k => (weather ? lerp(lerp(A[k], B[k], grey), C[k], thick) : A[k]), reach = k => (weather ? Math.exp(lerp(lerp(Math.log(A[k]), Math.log(B[k]), grey * 0.5 + 0.5 * rain), Math.log(C[k]), haze)) : A[k]);
    tint('top', S.top.value); const mid = tint('mid', S.mid.value), low = tint('low', S.low.value), sun = tint('sun', S.sunColor.value);
    S.clouds.value = size('clouds'); S.stars.value = size('stars') * (1 - grey); S.aurora.value = size('aurora') * (1 - grey); S.rainbow.value = bow; S.veil.value = weather ? smooth(0.45, 0.85, grey) : 0;
    fog.color.copy(low).lerp(mid, 0.3); fog.near = reach('near'); fog.far = U.far.value = reach('far');
    shared.uSunFog.value.copy(low).lerp(sun, 0.6 * (1 - 0.8 * smooth(0.4, 0.9, grey))).convertLinearToSRGB(); // mgła miesza się po konwersji kolorów
    this.sun.color.copy(sun); this.sun.intensity = size('power'); tint('up', this.ambient.color); tint('down', this.ambient.groundColor); this.ambient.intensity = size('soft');
    U.sky.value.copy(mid); U.low.value.copy(fog.color); U.sunColor.value.copy(sun);
    shared.uSkyTint.value.copy(mid).lerp(low, 0.4); shared.uRain.value = pool; shared.uDamp.value = damp; shared.uDrops.value = weather?.cold ? 0 : rain; shared.uSnow.value.set(air.snow, weather?.cold ? smooth(0.3, 1, rain) : 0);
    const wet = look.wet ?? 0.25; shared.uWet.value = weather ? lerp(wet, Math.max(wet, 0.62), damp) : wet; // mokra droga lśni, ale nie może oślepiać
    // Rozerwane chmury rzucają wyraźne cienie, a pod pełnym zachmurzeniem ich nie widać.
    const shade = look.night ? 0 : 0.2 + look.sky.clouds * 0.45; shared.uCloud.value = weather ? lerp(Math.min(0.75, shade + 0.9 * Math.min(grey, 0.3)), 0.1, smooth(0.45, 0.9, grey)) * open : shade;
    shared.uMist.value.x = mist; this.mats.shade.uniforms.uDark.value = (look.night ? 0.35 : 0.5) * (1 - 0.6 * smooth(0.3, 1, grey)) * open;
    c1.copy(fog.color).convertLinearToSRGB(); this.veil.value.set(c1.r, c1.g, c1.b, clamp(Math.max(haze * 1.05, rain * 0.62, grey * 0.4, mist * 0.3), 0, 0.97));
  }
  /** Krople, bryzgi, śnieg i smugi słońca wokół kamery. */
  #fall(camera, focus, time) {
    const { air, look, detail, flow, eye, dust, weather, drift } = this, dt = clamp(time - (this.clock ?? time), 0, 0.1); this.clock = time;
    if (dt > 0) { tmpP.copy(camera.position).sub(eye).divideScalar(dt); if (tmpP.lengthSq() < 900) flow.lerp(tmpP, 0.25); eye.copy(camera.position); }
    const cold = weather?.cold, rain = cold ? 0 : air.rain, share = detail > 1 ? 1 : detail ? 0.62 : 0.32, U = dust.material.uniforms;
    if (look.night) this.#flash(this.fireworks.update(dt, time, this.salvo, camera, share));
    this.rain.update(dt, rain, flow, share, this.wetColor); this.snow.update(dt, cold ? air.rain : 0, flow, share);
    if (detail && this.route) this.splash.update(dt, time, { route: this.route, s: this.s, level: rain, wet: cold ? 0 : air.damp, pose: focus.heading === undefined ? null : focus, v: Math.hypot(flow.x, flow.z) }); else this.splash.mesh.visible = false;
    // Drobiny niesie wiatr, w śnieżycy razem z płatkami. W deszczu pyłki i liście opadają.
    U.speed.value.copy(this.breeze); if (cold) U.speed.value.lerp(tmpP.set(-4, -2.8, 6), air.rain * air.rain);
    drift.addScaledVector(U.speed.value, dt); const B = U.box.value; drift.set(drift.x % B.x, drift.y % B.y, drift.z % B.z); U.drift.value.copy(drift);
    U.alpha.value = dust.userData.alpha * (cold ? 1 : 1 - 0.9 * air.rain); dust.visible = dust.userData.max > 0;
    // Smugi widać, gdy słońce świeci przez dziury w chmurach albo przez mgłę.
    const gap = detail && !look.night ? air.beam * (1 - smooth(0.55, 0.85, air.grey)) : 0; this.beams.update(this.sun.color, gap * smooth(0.1, 0.4, air.grey) * 0.2, gap * (Math.max(air.mist, air.fog) * 0.15 + air.damp * 0.03));
    const M = shared.uMist.value, y = focus.y - 0.6; M.y = Math.abs(M.y - y) > 30 || dt === 0 ? y : M.y + (y - M.y) * Math.min(1, dt * 1.2);
  }

  /** Wybuch fajerwerku na chwilę rozjaśnia ulicę swoją barwą. */
  #flash(k) {
    if (k < 0.01 && !this.lit) return;
    this.lit = k >= 0.01; const { soft, up } = this.tones[0], { x, y, z } = this.fireworks.tint; this.ambient.intensity = soft * (1 + 0.55 * k); this.ambient.color.copy(up).lerp(c1.setRGB(x, y, z), 0.4 * Math.min(1, k));
  }

  // ---------- drobinki w powietrzu ----------
  #makeDust({ kind, color, n: usual, speed: own }) {
    const n = kind === 'deszcz' ? 0 : usual; if (!n) kind = 'pylek'; // krople i gęsty śnieg rysuje osobno opady.js
    if (this.dust) { this.scene.remove(this.dust); this.dust.geometry.dispose(); this.dust.material.uniforms.map.value.dispose(); this.dust.material.dispose(); }
    const big = kind === 'mewy', g = new THREE.BufferGeometry(), r = rng(5);
    g.setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, () => r()), 3));
    const box = big ? [260, 34, 260] : [46, 15, 46];
    const speed = own ?? { deszcz: [-2, -15, 0.7], pylek: [0.5, 0.12, 0.3], liscie: [1.6, -0.9, 0.7], platki: [1.3, -0.6, 0.6], snieg: [0.9, -1.3, 0.5], swietliki: [0.3, 0.1, 0.2], mewy: [5, 0, 3] }[kind];
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uTime: shared.uTime, drift: { value: new THREE.Vector3() }, cam: { value: new THREE.Vector3() }, box: { value: new THREE.Vector3(...box) }, speed: { value: new THREE.Vector3(...speed) }, map: { value: spriteTexture(kind) }, color: { value: new THREE.Color(color) }, size: { value: { deszcz: 230, pylek: 26, liscie: 95, platki: 74, snieg: 52, swietliki: 60, mewy: 900 }[kind] }, alpha: { value: { deszcz: 0.5, pylek: 0.55, snieg: 0.95, swietliki: 0.8 }[kind] ?? 1 }, lift: { value: big ? 26 : 0 } },
      vertexShader: `uniform float uTime, size, lift; uniform vec3 cam, box, drift; varying float a;
        void main(){ vec3 p = position * box + drift + vec3(sin(uTime * 0.9 + position.y * 40.0), sin(uTime * 1.3 + position.x * 50.0) * 0.4, cos(uTime * 0.7 + position.z * 30.0)) * 0.6;
          p = mod(p - cam, box) - box * 0.5; p.y += lift; float d = length(p); a = smoothstep(box.x * 0.5, box.x * 0.3, d) * smoothstep(1.2, 4.0, d);
          vec4 v = viewMatrix * vec4(cam + p, 1.0); gl_Position = projectionMatrix * v; gl_PointSize = min(size / -v.z, 48.0); }`,
      fragmentShader: `uniform sampler2D map; uniform vec3 color; uniform float alpha; varying float a;
        void main(){ float t = texture2D(map, gl_PointCoord).a * a * alpha; if (t < 0.02) discard; gl_FragColor = vec4(color, t);
        #include <colorspace_fragment>
        }`,
    });
    this.breeze = new THREE.Vector3(...speed); this.dust = new THREE.Points(g, mat); this.dust.userData = { max: n, alpha: mat.uniforms.alpha.value };
    this.dust.frustumCulled = false; this.dust.renderOrder = 5;
    this.scene.add(this.dust);
  }

  // ---------- klatka ----------
  /** s: ile metrów od startu jest kolarz. Od tego zależy pogoda. */
  update(camera, focus, time, s = this.s) {
    shared.uTime.value = time; this.s = s; if (this.weather) this.#blend(); this.#fall(camera, focus, time);
    this.ridge.position.set(camera.position.x, camera.position.y * 0.6, camera.position.z);
    if (this.towers.length) { const s = this.route.sAtX(focus.x); for (const t of this.towers) t.visible = Math.abs(t.userData.s - s) > 750; }
    this.sea.position.set(camera.position.x, SEA_Y, camera.position.z);
    this.dust.material.uniforms.cam.value.copy(camera.position);
    // Cienie obejmują to, na co patrzy kamera. Przesuwają się o całe piksele mapy, więc krawędzie nie migoczą.
    const S = shared.uSunDir.value, T = this.sun.target.position, texel = (this.reach * 2) / this.sun.shadow.mapSize.x;
    camera.getWorldDirection(T); T.y = 0; T.normalize().multiplyScalar(this.reach * 0.55).add(tmpP.set(focus.x, focus.y, focus.z));
    axisX.set(0, 1, 0).cross(S).normalize(); axisY.copy(S).cross(axisX);
    for (const ax of [axisX, axisY]) { const v = T.dot(ax); T.addScaledVector(ax, Math.round(v / texel) * texel - v); }
    this.sun.position.copy(T).addScaledVector(S, 80);
    this.mats.shade.uniforms.uFocus.value.copy(T);

    if (this.place) { this.place.update(camera, focus, time); this.#shine(camera); return; }
    const at = Math.floor(focus.x / CH), last = Math.floor((this.route.at(this.route.end).x - 1) / CH);
    for (const [i, ch] of this.chunks) {
      if (i < at - BEHIND || i > at + this.ahead) { this.chunks.delete(i); this.jobs = this.jobs.filter(j => j.ch !== ch); this.#release(ch); }
    }
    for (let i = Math.max(1, at - BEHIND); i <= Math.min(last - 1, at + this.ahead); i++) if (!this.chunks.has(i)) { this.#start(i); break; }
    if (this.old.size) { let all = true; for (let i = Math.max(1, at - BEHIND, this.edge); i <= Math.min(last - 1, at + this.ahead); i++) if (!this.chunks.get(i)?.ready) { all = false; break; } if (all) this.#swap(); }
    else if (this.route.forks.length) { const s = this.route.sAtX(focus.x), f = this.route.forks.find(q => q.s > s - 330) ?? null; if (f !== this.forkOf) this.#junction(f); }
    this.#shine(camera);
    this.movers = this.movers.filter(m => m.parent);
    for (const m of this.movers) {
      const q = m.userData.ride, z = q.train ? ((time * 13 + q.from * 7) % 760) - 380 : ((time * 9) % 82) - 41;
      m.position.x = q.x - q.sin * z; m.position.z = q.z + q.cos * z; m.visible = !q.train || Math.abs(z) < 215;
    }
    for (const m of this.fixed) m.visible = Math.abs(m.position.x - camera.position.x) < this.scene.fog.far + 200;
    for (const [i, ch] of this.chunks) {
      if (!ch.ready) continue;
      // Tego, co całkiem znika we mgle, karta nie musi rysować.
      ch.group.visible = i * CH - camera.position.x < this.scene.fog.far + 60 && !(this.old.size && i >= this.edge); if (!ch.group.visible) continue;
      for (const e of ch.extras) { const q = e.userData.roof; if (q) e.visible = camera.position.y < q.y || Math.abs(camera.position.x - q.x) > q.reach; } // z lotu ptaka dach zasłaniałby drogę
      const dist = i * CH + CH / 2 - camera.position.x;
      for (const kind in ch.inst) {
        const m = ch.inst[kind], d = Math.abs(dist);
        if (kind === 'shade' || kind === 'glow') { m.visible = m.count > 0 && d < 420; continue; }
        if (SMALL.has(kind)) m.visible = m.count > 0 && d < (kind === 'post' || kind === 'fence' || kind === 'rail' || kind === 'bend' ? 330 : 165) * this.view;
        else if (this.stock.has(kind)) {
          // Z bliska pełny model, dalej prostszy, a za rogiem nic, bo i tak zasłaniają go domy.
          m.visible = m.count > 0 && d < (kind === 'tramwaj' || kind === 'autobus' ? 420 : 270) * this.view; const g = modelFor(kind, d > 150 || !this.detail ? 2 : this.detail > 1 && d < 72 ? 0 : 1); if (m.geometry !== g) m.geometry = g;
        } else {
          const level = d > (this.detail ? 230 * this.view : 110) ? 2 : this.detail > 1 && d < this.close * (this.homes.has(kind) ? 0.7 : 1) ? 0 : 1, g = modelFor(kind, level);
          if (m.geometry !== g) { m.geometry = g; m.material = level === 0 && LEAFY.has(kind) ? this.mats.tree : this.mats.prop; }
        }
        if (kind in FANS || FAUNA.has(kind)) { m.visible = m.count > 0 && d < (kind in FANS ? 420 : 340); const g = modelFor(kind, d > 150 ? 2 : this.detail > 1 && d < 64 ? 0 : 1); if (m.geometry !== g) m.geometry = g; }
        m.castShadow = this.shadows && SHADOW.has(kind) && d < (this.stock.has(kind) || SMALL.has(kind) ? 60 + this.reach : 48 + this.reach * 1.6);
      }
    }
  }
  /** Wykonuje zaległą pracę przez najwyżej tyle milisekund. */
  work(ms) {
    if (this.place) return this.place.work(ms);
    const end = performance.now() + ms;
    while (this.jobs.length && performance.now() < end) this.jobs.shift().run();
    return this.jobs.length;
  }
  /** Buduje wszystko naraz, za ekranem ładowania. */
  fill(camera, focus) {
    if (this.place) { this.update(camera, focus, shared.uTime.value); this.place.fill(); return; }
    for (let i = 0; i < AHEAD + BEHIND + 2; i++) { this.update(camera, focus, shared.uTime.value); this.work(1e9); }
  }
}
