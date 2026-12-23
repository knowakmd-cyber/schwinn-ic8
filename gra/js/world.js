// Świat 3D: teren i ozdoby w kawałkach po 96 m, budowane z wyprzedzeniem po trochu w każdej klatce.
// Kawałki są używane ponownie, więc w czasie jazdy nie przybywa pamięci i nie ma przycięć.

import * as THREE from 'three';
import { clamp, fbm, hash, lerp, noise2, rng, smooth } from './util.js';
import { LOOK, SMALL, SHADOW, SPOT, GRASSY, ALIGNED } from './look.js';
import { Builder, box, model, modelFor, tube } from './props.js';
import { GRADE, bannerTexture, checkerTexture, gradeUniforms, grassMaterial, groundMaterial, groundTexture, noiseTexture, paintedMaterial, propMaterial, roadMaterial, roadTexture, shared, spotMaterial, spriteTexture, stoneTexture } from './materials.js';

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
const STRIP = [[-4.7, -0.62], [-3.8, -0.05], [0, 0.03], [3.8, -0.05], [4.7, -0.62]]; // przekrój drogi: [w bok, w dół]
const RS = STRIP.length;

const c1 = new THREE.Color(), c2 = new THREE.Color(), tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler();
const tmpP = new THREE.Vector3(), tmpS = new THREE.Vector3(), axisX = new THREE.Vector3(), axisY = new THREE.Vector3(), SLOPE = { x: 0, z: 0 };

/** Gdzie stoją kibice: od i do ilu metrów względem bramy, i co ile metrów. */
const CROWD = { meta: [-80, 26, 2.4], start: [-8, 45, 3], premia: [-50, 8, 3], koniec: [-30, 8, 4] };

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

    this.noise = shared.uNoise.value = noiseTexture();
    this.mats = {
      ground: groundMaterial({ vertexColors: true }), road: roadMaterial(), prop: propMaterial(), grass: grassMaterial(),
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
    this.pool = [];
    this.chunks = new Map();
    this.jobs = [];
    this.soil = new Map(); this.asphalt = new Map(); // tekstury krain, rysowane przy pierwszym użyciu
    this.setDetail(2);
  }

  /** 0: bez cieni i bliskich modeli, 1: tablet, 2: pełna jakość. */
  setDetail(detail) {
    this.detail = detail; this.shadows = detail > 0; this.view = detail > 1 ? 1 : 0.65;
    this.sun.castShadow = this.shadows;
    const size = detail > 1 ? 2048 : 1024, R = this.reach = detail > 1 ? 36 : 25, sh = this.sun.shadow;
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
  }

  // ---------- niebo, dalekie góry, morze ----------
  #makeSky() {
    this.skyUniforms = {
      top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, low: { value: new THREE.Color() }, sunColor: { value: new THREE.Color() },
      sunDir: shared.uSunDir, uTime: shared.uTime, noiseMap: { value: this.noise }, clouds: { value: 0.5 }, stars: { value: 0 }, aurora: { value: 0 }, night: { value: 0 }, ...gradeUniforms,
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.skyUniforms, side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
      vertexShader: 'varying vec3 dir; void main(){ dir = position; gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); }',
      fragmentShader: `
        varying vec3 dir; uniform vec3 top, mid, low, sunColor, sunDir; uniform sampler2D noiseMap;
        uniform float uTime, clouds, stars, aurora, night;
        ${GRADE}
        float puff(vec2 p) { return texture2D(noiseMap, p * 0.075).r * 0.62 + texture2D(noiseMap, p * 0.27 + 0.3).r * 0.27 + texture2D(noiseMap, p * 0.42 + 0.7).g * 0.11; }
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
          float disc = smoothstep(0.99935, 0.9997, s);
          c += sunColor * (pow(s, 6.0) * 0.14 + pow(s, 90.0) * 0.35) * (1.0 - night * 0.7);
          vec2 cu = uv + vec2(uTime * 0.014, uTime * 0.004);
          float n = puff(cu), edge = 0.6 - clouds * 0.22;
          float k = smoothstep(edge, edge + 0.13, n) * smoothstep(0.02, 0.17, h);
          // Strona chmury zwrócona do słońca jest jasna, spód i środek ciemniejsze.
          float lit = clamp((n - puff(cu + sunDir.xz * 0.55)) * 4.5 + 0.55, 0.0, 1.0) * (1.0 - 0.45 * smoothstep(edge + 0.08, edge + 0.3, n));
          vec3 cloud = mix(mix(mid, low, 0.45) * 0.8, mix(low, vec3(1.02), 0.8), lit) + sunColor * pow(s, 8.0) * 0.25;
          c = mix(c, mix(cloud, mid * 1.5, night), k * mix(0.92, 0.35, night));
          c = mix(c, vec3(1.0, 0.985, 0.94), disc * (1.0 - k * 0.7));
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
          gl_FragColor.rgb = grade(gl_FragColor.rgb);
        }`,
    });
    this.sky = new THREE.Mesh(new THREE.IcosahedronGeometry(10, 4), mat);
    this.sky.frustumCulled = false; this.sky.renderOrder = -20;
    this.scene.add(this.sky);
    this.ridge = new THREE.Mesh(new THREE.BufferGeometry(), paintedMaterial({ vertexColors: true, fog: false }));
    this.ridge.frustumCulled = false; this.ridge.renderOrder = -10;
    this.scene.add(this.ridge);
  }

  /** Pasmo gór na horyzoncie: prawdziwa rzeźba z policzonym z góry światłem, śniegiem i mgłą w dolinach. */
  #makeRidge(look, seed) {
    this.ridge.geometry.dispose();
    this.ridge.geometry = look.night ? this.#skyline(look, seed) : this.#mountains(look, seed);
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
      const y = height(x, z), nx = -(height(x + 16, z) - height(x - 16, z)) / 32, nz = -(height(x, z + 16) - height(x, z - 16)) / 32, L = Math.hypot(nx, 1, nz);
      pos.push(x, y, z);
      const steep = Math.hypot(nx, nz), spot = noise2(x / 130, z / 130, seed + 8);
      if (bands) c.copy(bands[Math.abs(Math.floor((y + spot * 7) / 21)) % 5]).lerp(rock, steep > 0.5 ? 0.15 : 0.55);
      else {
        c.copy(grass).lerp(wood, smooth(-0.25, 0.3, spot));
        if (look.peaks) c.lerp(rock, Math.max(smooth(0.75, 1.25, steep), smooth(150, 260, y + spot * 40)));
        if (ground.snow !== undefined) c.lerp(snow, smooth((look.farSnow ?? 230) - 30, (look.farSnow ?? 230) + 60, y + spot * 55) * (1 - 0.7 * smooth(1.15, 1.9, steep)));
      }
      const sun = Math.max(0, (nx * S.x + S.y + nz * S.z) / L);
      lit.copy(sky).multiplyScalar(0.42).add(c1.copy(warm).multiplyScalar(0.95 * sun));
      c.multiply(lit);
      const haze = clamp(lerp(look.peaks ? 0.2 : 0.34, look.peaks ? 0.52 : 0.68, j / M) + 0.6 * (1 - smooth(-20, look.peaks ? 210 : 130, y)), 0, 1);
      c.lerp(c1.copy(air).lerp(fog, 1 - smooth(0, 220, y)), haze);
      col.push(c.r, c.g, c.b);
      if (i < N && j < M) { const p = j * (N + 1) + i, q = p + N + 1; idx.push(p, p + 1, q, p + 1, q + 1, q); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
    return g;
  }
  /** Nocne miasto w oddali: wieżowce z oknami, im dalej, tym bardziej toną w łunie. */
  #skyline(look, seed) {
    const r = rng(seed), pos = [], col = [], fog = this.scene.fog.color, c = new THREE.Color(), lights = [0xffd27a, 0xffe6b0, 0x9fe8ff, 0xff9fd6].map(v => new THREE.Color(v));
    const quad = (P, lo, hi) => { for (const k of [0, 1, 2, 0, 2, 3]) { pos.push(...P[k]); const q = k < 2 ? lo : hi; col.push(q.r, q.g, q.b); } };
    for (const [n, R, tall, haze] of [[120, 2050, 420, 0.62], [105, 1650, 300, 0.42], [90, 1300, 190, 0.24]]) for (let i = 0; i < n; i++) {
      const a = (i + r() * 0.7) / n * 6.283, w = (R * 6.283) / n * r.range(0.4, 0.95) / 2, h = 40 + tall * r() ** 2.1, ca = Math.cos(a), sa = Math.sin(a), at = (u, y, d = 0) => [ca * (R - d) - sa * u, y, sa * (R - d) + ca * u];
      const body = c1.set(look.ridge[0]).multiplyScalar(r.range(0.5, 0.9)).clone(), low = body.clone().lerp(fog, Math.min(1, haze + 0.45)), top = body.clone().lerp(fog, haze);
      quad([at(-w, -60), at(w, -60), at(w, h), at(-w, h)], low, top);
      for (let y = 26; y < h - 8; y += 15) for (let u = -w + 6; u < w - 5; u += 13) if (r() < 0.3) { c.copy(r.pick(lights)).multiplyScalar(r.range(0.45, 1)).lerp(fog, haze * 0.8); quad([at(u - 2.6, y, 4), at(u + 2.6, y, 4), at(u + 2.6, y + 6, 4), at(u - 2.6, y + 6, 4)], c, c); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    return g;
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
  setRoute(route) {
    this.route = route;
    const look = this.look = LOOK[route.biome];
    for (const ch of this.chunks.values()) this.#release(ch);
    this.chunks.clear(); this.jobs.length = 0;
    // Pula z innej krainy ma inne ozdoby, więc zaczynamy od nowa.
    if (this.poolBiome !== route.biome) { for (const ch of this.pool) this.#destroy(ch); this.pool.length = 0; this.poolBiome = route.biome; }

    const S = this.skyUniforms, { sky, sun, ambient, ground } = look;
    S.top.value.set(sky.top); S.mid.value.set(sky.mid); S.low.value.set(sky.low); S.sunColor.value.set(sun.color);
    S.clouds.value = sky.clouds; S.stars.value = sky.stars ?? 0; S.aurora.value = sky.aurora ?? 0; S.night.value = look.night ? 1 : 0;
    this.scene.fog.color.set(sky.low).lerp(c1.set(sky.mid), 0.3);
    shared.uSunFog.value.set(sky.low).lerp(c1.set(sun.color), 0.6).convertLinearToSRGB(); // mgła miesza się po konwersji kolorów
    const flat = Math.cos(sun.alt);
    shared.uSunDir.value.set(flat * Math.cos(sun.az), Math.sin(sun.alt), flat * Math.sin(sun.az)).normalize();
    this.sun.color.set(sun.color); this.sun.intensity = sun.power;
    this.ambient.color.set(ambient.sky); this.ambient.groundColor.set(ambient.ground); this.ambient.intensity = ambient.power;
    if (!this.asphalt.has(route.biome)) this.asphalt.set(route.biome, roadTexture(look));
    if (!this.soil.has(look.soil)) this.soil.set(look.soil, groundTexture(look.soil));
    this.mats.road.map = this.asphalt.get(route.biome); this.mats.ground.map = this.soil.get(look.soil);
    shared.uSkyTint.value.set(sky.mid).lerp(c1.set(sky.low), 0.4); shared.uWet.value = look.wet ?? 0.25; shared.uCloud.value = look.night ? 0 : 0.2 + sky.clouds * 0.45;
    shared.uCrop.value.forEach((q, i) => q.set((look.crops ?? [ground.field, ground.a, ground.fieldB, ground.b])[i]));
    this.mats.shade.uniforms.uInk.value.set(look.shade ?? 0x16240f); this.mats.shade.uniforms.uDark.value = look.night ? 0.35 : 0.5;
    this.colors = Object.fromEntries(Object.entries(ground).filter(([k]) => !['hill', 'wall', 'snowLine'].includes(k)).map(([k, v]) => [k, new THREE.Color(v)]));
    this.sea.visible = Boolean(look.sea);
    if (look.sea) { const U = this.seaUniforms; U.shallow.value.set(look.sea.shallow); U.deep.value.set(look.sea.deep); U.sky.value.set(sky.mid); U.low.value.copy(this.scene.fog.color); U.sunColor.value.set(sun.color); }
    this.#makeRidge(look, route.seed);
    this.#makeDust(look.dust);
    this.markers = this.#markers(route);
  }

  #markers(route) {
    const list = [{ kind: 'start', s: 0 }, { kind: 'meta', s: route.length }];
    for (const p of route.sprints) list.push({ kind: 'sprint', s: p.s0 }, { kind: 'koniec', s: p.s1 });
    for (const c of route.climbs) if (c.s1 < route.length - 120) list.push({ kind: 'premia', s: c.s1 });
    for (let km = 1; km * 1000 < route.length - 60; km++) list.push({ kind: 'km', s: km * 1000, km });
    return list.map(m => ({ ...m, ...route.at(m.s) }));
  }

  /** Najbliższy punkt drogi i wysokość gruntu. hint: s w okolicy tego X. */
  ground(x, z, hint, out = {}) {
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
    out.farm = 0;
    // Pod drogą grunt jest niżej, żeby nie przebijał asfaltu.
    let y = roadY - 0.5 * (1 - smooth(ROAD + 0.2, ROAD + 3, d)) - 0.05;
    const wide = smooth(16, 170, d);
    if (d > 6) {
      const base = lerp(roadY, R.baseAt(s), wide);
      const n = fbm(x / 95, z / 95, seed + 31, 3);
      y = (d < 16 ? lerp(y, base, smooth(6, 16, d)) : base) + n * g.hill * smooth(8, 120, d) + noise2(x / 21, z / 21, seed + 5) * 0.7 * smooth(8, 22, d);
      if (g.wall) {
        const rugged = look.peaks ? 1 - Math.abs(fbm(x / 330, z / 330, seed + 71, 2)) : 0.55 + 0.45 * noise2(x / 260, z / 260, seed + 71);
        y += g.wall * smooth(110, 660, d) ** 1.35 * (look.peaks ? rugged ** 2 : Math.max(0, rugged));
      }
      if (look.sea && side < 0) {
        const wob = noise2(x / 60, 3.3, seed + 12) * 9, shore = smooth(15 + wob, 62 + roadY * 1.15 + wob, d);
        y = lerp(y, SEA_Y - 9, shore);
      }
    }
    out.y = y; out.d = d; out.s = s; out.side = side; out.roadY = roadY;
    return out;
  }

  #colorAt(x, z, g, slope, c) {
    const { look, colors: C, route } = this, seed = route.seed;
    const blot = noise2(x / 38, z / 38, seed + 3) * 0.5 + 0.5 + noise2(x / 9, z / 9, seed + 4) * 0.22;
    c.copy(C.a).lerp(C.b, clamp(blot, 0, 1));
    const field = noise2(x / 74 + 40, z / 74, seed + 21);
    if (g.d > 34) {
      if (look.farm) g.farm = smooth(36, 62, g.d) * smooth(-0.22, 0.02, noise2(x / 240, z / 240, seed + 44)) * (1 - smooth(0.32, 0.6, slope));
      if (field > 0.28) c.lerp(C.field, smooth(0.28, 0.42, field) * smooth(34, 52, g.d) * 0.85);
      else if (field < -0.3) c.lerp(C.fieldB, smooth(-0.3, -0.45, field) * smooth(34, 52, g.d) * 0.8);
    }
    if (look.sea && g.side < 0) c.lerp(C.sand, smooth(SEA_Y + 5.5, SEA_Y + 2, g.y));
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
    for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2]]) road.setAttribute(name, new THREE.BufferAttribute(new Float32Array((ROAD_STEPS + 1) * RS * size), size));
    road.setIndex(this.roadIndex);
    const group = new THREE.Group();
    const land = new THREE.Mesh(ground, this.mats.ground), way = new THREE.Mesh(road, this.mats.road);
    land.receiveShadow = way.receiveShadow = true;
    ground.boundingSphere = new THREE.Sphere(); road.boundingSphere = new THREE.Sphere();
    group.add(land, way);
    const inst = {};
    const list = [...this.look.props.map(([kind, n]) => [kind, Math.ceil(n * CH / 100 * 1.15) + 2]), ['post', 14], ['rail', 60], ['bend', 6], ['fan', 24], ['fan2', 20], ['fan3', 20]];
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
    for (const [kind, max, mat, order] of [['shade', 190, this.mats.shade, 1], ['glow', 26, this.mats.glow, 2]]) {
      if (kind === 'glow' && !this.look.lamps) continue;
      const m = inst[kind] = new THREE.InstancedMesh(this.flat, mat, max);
      m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3).fill(1), 3);
      m.boundingSphere = new THREE.Sphere(); m.userData.max = max; m.renderOrder = order; group.add(m);
    }
    return { group, land, way, inst, extras: [], heights: new Float32Array((ROWS + 3) * NC), info: Array.from({ length: (ROWS + 3) * NC }, () => ({})) };
  }
  #destroy(ch) {
    this.scene.remove(ch.group);
    ch.land.geometry.dispose(); ch.way.geometry.dispose();
    for (const m of Object.values(ch.inst)) m.dispose();
  }
  #release(ch) {
    ch.group.visible = false; ch.ready = false;
    for (const e of ch.extras) ch.group.remove(e);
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
    // Praca podzielona na etapy, każdy mieści się w ułamku klatki.
    const half = Math.ceil((ROWS + 3) / 2);
    this.jobs.push(
      { ch, index, run: () => this.#heights(ch, 0, half) }, { ch, index, run: () => this.#heights(ch, half, ROWS + 3) },
      { ch, index, run: () => this.#land(ch) }, { ch, index, run: () => this.#road(ch) },
      { ch, index, run: () => this.#scatter(ch, 0) }, { ch, index, run: () => this.#scatter(ch, 1) },
      { ch, index, run: () => { this.#extras(ch); ch.ready = true; ch.group.visible = true; } },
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
    const { route } = this, { position, normal, uv } = ch.way.geometry.attributes;
    const a = route.sAtX(ch.ox), b = route.sAtX(ch.ox + CH), p = {};
    for (let i = 0; i <= ROAD_STEPS; i++) {
      const s = lerp(a, b, i / ROAD_STEPS);
      route.at(s, p);
      const nx = -Math.sin(p.heading), nz = Math.cos(p.heading); // w prawo
      STRIP.forEach(([w, dy], c) => {
        const k = i * RS + c;
        position.setXYZ(k, p.x + nx * w - ch.ox, p.y + dy, p.z + nz * w - ch.oz);
        normal.setXYZ(k, -p.grade * Math.cos(p.heading), 1, -p.grade * Math.sin(p.heading));
        uv.setXY(k, (w + 4) / 8, s / 12);
      });
    }
    position.needsUpdate = normal.needsUpdate = uv.needsUpdate = true;
    ch.way.geometry.boundingSphere.set(tmpP.set(CH / 2, ch.midY, 0), 130);
  }

  /** Wysokość narysowanej siatki terenu w danym punkcie, żeby nic nie lewitowało ani się nie zapadało. */
  #surface(ch, x, z) {
    const f = clamp((x - ch.ox) / (CH / ROWS), 0, ROWS - 0.001) + 1, r = Math.floor(f), t = f - r, I = ch.info, H = ch.heights;
    const at = c => lerp(I[r * NC + c].z, I[(r + 1) * NC + c].z, t);
    let lo = 0, hi = NC - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (at(m) <= z) lo = m; else hi = m; }
    const a = at(lo), u = clamp((z - a) / (at(hi) - a), 0, 1);
    const y0 = lerp(H[r * NC + lo], H[r * NC + hi], u), y1 = lerp(H[(r + 1) * NC + lo], H[(r + 1) * NC + hi], u);
    // Nachylenie zbocza, żeby cienie i kępy lasu leżały na ziemi.
    SLOPE.z = (lerp(H[r * NC + hi], H[(r + 1) * NC + hi], t) - lerp(H[r * NC + lo], H[(r + 1) * NC + lo], t)) / (at(hi) - a || 1);
    SLOPE.x = (y1 - y0 - SLOPE.z * (lerp(I[(r + 1) * NC + lo].z, I[(r + 1) * NC + hi].z, u) - lerp(I[r * NC + lo].z, I[r * NC + hi].z, u))) / (CH / ROWS);
    return lerp(y0, y1, t);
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
    m.setMatrixAt(n, SPOT[kind]?.[2] ? this.#lean(tmpM) : tmpM);
    if (tint !== undefined) { c1.set(tint); const k = 0.9 + r() * 0.2; m.instanceColor.setXYZ(n, c1.r * k, c1.g * k, c1.b * k); }
    return true;
  }
  #seal(ch, kind, n) {
    const m = ch.inst[kind];
    m.count = n; m.visible = n > 0;
    m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true;
    m.boundingSphere.set(tmpP.set(CH / 2, ch.midY + 8, 0), SMALL.has(kind) ? 110 : 330);
  }

  #scatter(ch, part) {
    const { route, look } = this, g = {}, p = {};
    look.props.forEach(([kind, per100, from, far, s0, s1, clump], order) => {
      if (order % 2 !== part) return;
      const near = from < 10 ? from - 0.8 : from;
      const r = rng(hash(`${route.seed}/${ch.index}/${kind}`));
      const aligned = ALIGNED.has(kind);
      const amount = (per100 * CH) / 100, want = Math.floor(amount) + (r() < amount % 1 ? 1 : 0);
      const seed = route.seed + kind.length * 101 + kind.charCodeAt(1), tints = look.tint[kind] ?? (kind === 'neon' ? [0xff2f8e, 0x19e3ff, 0xffd000, 0x8dff5a] : kind === 'balloon' ? [0xe8413a, 0xffb52e, 0x2e9be6, 0x8d5be0] : undefined);
      let n = 0;
      for (let i = 0; i < want; i++) {
        let x = ch.ox + r() * CH;
        const d = near + (far - near) * r() ** (far > 60 ? 2 : 1.25);
        let side = r() < 0.5 ? -1 : 1;
        if (kind === 'streetLamp' || kind === 'lantern') { x = ch.ox + ((i + 0.5) / want) * CH; side = (ch.index + i) % 2 ? 1 : -1; }
        if (kind === 'fence') { x = ch.ox + ((i + 0.5) / want) * CH; side = noise2(x / 130, 1.5, seed) > 0 ? 1 : -1; }
        if (look.sea && kind === 'boat') side = -1;
        if (look.sea && kind === 'lighthouse') side = -1;
        const s = route.sAtX(x); route.at(s, p);
        if (d < 15 && !SMALL.has(kind) && !look.lamps?.[kind] && this.#cheered(s)) continue; // tu stoją kibice
        // Odsuwamy w poprzek siatki, nie w poprzek drogi, żeby rzecz została w swoim kawałku terenu.
        const turn = 1 / Math.cos(p.heading), wx = p.x, wz = p.z + d * side * turn;
        if (clump && noise2(wx / 46, wz / 46, seed) < clump * 1.15 - 0.62) continue;
        this.ground(wx, wz, s, g);
        if (g.d < near * 0.93) continue; // droga zakręca i jest tu bliżej, niż się wydaje
        const top = this.#surface(ch, wx, wz);
        let y = top - 0.05;
        if (kind === 'boat') { if (top > SEA_Y - 3) continue; y = SEA_Y - 0.15; }
        else if (look.sea && top < SEA_Y + (SMALL.has(kind) ? 2.4 : 1.6)) continue;
        if (kind === 'balloon') y = Math.max(g.y, p.y) + 6 + r() * 26;
        const yaw = kind === 'boat' ? r() * 6.3 : aligned ? -p.heading + (side < 0 ? Math.PI : 0) + (d > 20 && kind !== 'tower' ? (r() - 0.5) * 0.5 : 0) : r() * 6.283;
        if (this.#put(ch, kind, n, wx, y, wz, yaw, s0 + (s1 - s0) * r(), tints && r.pick(tints), r)) {
          n++;
          if (SPOT[kind]) this.#shade(ch, kind, wx, top, wz, s0 + (s1 - s0) * 0.5);
          const light = look.lamps?.[kind];
          if (light) { const q = d - light[2], tilt = { x: p.grade * Math.cos(p.heading), z: p.grade * Math.sin(p.heading) }; this.#lamp(ch, p.x, p.y + 0.07, p.z + q * side * turn, light[1], light[0], tilt); }
        }
      }
      this.#seal(ch, kind, n);
    });
    if (part) return;
    this.#roadside(ch);
  }
  #cheered(s) { return this.markers.some(m => CROWD[m.kind] && s > m.s + CROWD[m.kind][0] - 5 && s < m.s + CROWD[m.kind][1] + 5); }
  /** Słupki co 24 m, a na zakrętach i nad skarpą stalowe bariery i tablice ze strzałkami. */
  #roadside(ch) {
    const { route, look } = this, r = rng(ch.index + 5), p = {}, g = {};
    let posts = 0, rails = 0, signs = 0;
    const a = route.sAtX(ch.ox), b = route.sAtX(ch.ox + CH), beside = (s, d) => { route.at(s, p); return [p.x - Math.sin(p.heading) * d, p.z + Math.cos(p.heading) * d]; };
    for (let k = Math.floor(a / 24); k * 24 < b; k++) {
      const s0 = k * 24, mid = s0 + 12, bend = (route.at(mid + 14).heading - route.at(mid - 14).heading) / 28, outer = bend > 0 ? -1 : 1;
      for (const side of [-1, 1]) {
        const [x, z] = beside(mid, 15 * side); this.ground(x, z, mid, g);
        const railed = !look.night && ((side === outer && Math.abs(bend) > 0.0115) || g.y < g.roadY - 3.4);
        if (railed) for (let s = s0 + 2; s < s0 + 24; s += 4) {
          const [rx, rz] = beside(s, (ROAD + 0.75) * side);
          if (rx < ch.ox || rx >= ch.ox + CH) continue;
          if (this.#put(ch, 'rail', rails, rx, p.y - 0.16, rz, -p.heading + (side < 0 ? Math.PI : 0), 1, undefined, r)) { const m = ch.inst.rail; m.getMatrixAt(rails, tmpM); m.setMatrixAt(rails, this.#lean(tmpM, { x: p.grade * Math.cos(p.heading), z: p.grade * Math.sin(p.heading) })); rails++; }
        } else {
          const [px, pz] = beside(s0, (ROAD + 0.55) * side);
          if (px >= ch.ox && px < ch.ox + CH && this.#put(ch, 'post', posts, px, p.y - 0.2, pz, -p.heading, 1, undefined, r)) posts++;
        }
        if (side === outer && Math.abs(bend) > 0.0145) {
          const [bx, bz] = beside(mid, (ROAD + 1.5) * side);
          if (bx >= ch.ox && bx < ch.ox + CH && this.#put(ch, 'bend', signs, bx, p.y - 0.25, bz, -p.heading + (bend > 0 ? -1 : 1) * 1.35, 1, undefined, r)) signs++;
        }
      }
    }
    this.#seal(ch, 'post', posts); this.#seal(ch, 'rail', rails); this.#seal(ch, 'bend', signs);
  }

  #extras(ch) {
    const { route } = this, r = rng(ch.index * 31 + route.seed), p = {};
    const fans = { fan: 0, fan2: 0, fan3: 0 };
    const crowd = (s0, s1, every) => {
      for (let s = s0; s < s1; s += every * (0.6 + r() * 0.8)) for (const side of [-1, 1]) {
        if (r() < 0.25) continue;
        route.at(s, p);
        if (p.x < ch.ox || p.x >= ch.ox + CH) continue;
        const d = ROAD + 0.8 + r() * 1.2;
        const x = p.x, z = p.z + (d * side) / Math.cos(p.heading);
        const who = r.pick(['fan', 'fan', 'fan2', 'fan3']);
        if (this.#put(ch, who, fans[who], x, this.#surface(ch, x, z), z, -p.heading + (side < 0 ? Math.PI : 0) + (r() - 0.5) * 0.9, 0.98 + r() * 0.16, r.pick([0xe02f3c, 0xffc21a, 0x2e9be6, 0xffffff, 0x1f8a4c, 0xff7fb0, 0xff7f2a]), r)) fans[who]++;
      }
    };
    for (const m of this.markers) {
      const wide = m.kind === 'km' ? 0 : 45;
      if (m.x < ch.ox - wide || m.x >= ch.ox + CH + wide) continue;
      const fanZone = CROWD[m.kind];
      if (fanZone) crowd(m.s + fanZone[0], m.s + fanZone[1], fanZone[2]);
      if (m.x >= ch.ox && m.x < ch.ox + CH) ch.extras.push(m.kind === 'km' ? this.#stone(ch, m) : this.#gate(ch, m));
    }
    for (const who in fans) this.#seal(ch, who, fans[who]);
    this.#seal(ch, 'shade', ch.spots); if (ch.inst.glow) this.#seal(ch, 'glow', ch.lamps);
    for (const e of ch.extras) ch.group.add(e);
  }

  #gate(ch, m) {
    const g = new THREE.Group();
    this.gateGeo ??= { banner: new THREE.PlaneGeometry(8.2, 1.28), flat: new THREE.PlaneGeometry(ROAD * 1.76, 1).rotateX(-Math.PI / 2).rotateY(Math.PI / 2) };
    // Dmuchana brama jak na wyścigu.
    const arch = this.gateGeo[m.kind] ??= (() => {
      const b = new Builder(5), color = this.gates[m.kind][1], P = [[4.9, -0.3], [4.9, 4.6], [4.55, 5.65], [3.75, 6.3], [2.6, 6.5]], o = { sides: 12, gloss: 0.35, shade: [1, 1] };
      for (const s of [-1, 1]) {
        P.slice(1).forEach(([z, y], i) => tube(b, [0, P[i][1], P[i][0] * s], [0, y, z * s], 0.52, 0.52, i === 0 ? color : i % 2 ? 0xffffff : color, o));
        b.add(box(1.5, 0.5, 1.5), 0x3b444a, { at: [0, 0, 4.9 * s] });
        for (const x of [-1, 1]) tube(b, [0.2 * x, 5.4, 4.8 * s], [2.6 * x, 0, 6.2 * s], 0.015, 0.015, 0xe8e8e8, { sides: 4 });
      }
      tube(b, [0, 6.5, -2.65], [0, 6.5, 2.65], 0.52, 0.52, color, o); b.add(box(1, 1.42, 8.4), color, { at: [0, 6.1, 0], shade: [0.8, 1] });
      return b.build();
    })();
    const body = new THREE.Mesh(arch, this.mats.prop); body.castShadow = this.shadows; g.add(body);
    for (const [x, ry] of [[-0.52, -Math.PI / 2], [0.52, Math.PI / 2]]) { const t = new THREE.Mesh(this.gateGeo.banner, this.gateMat[m.kind]); t.position.set(x, 6.1, 0); t.rotation.y = ry; g.add(t); }
    if (m.kind === 'meta' || m.kind === 'start') {
      const l = new THREE.Mesh(this.gateGeo.flat, this.mats.checker);
      l.position.y = 0.06; l.rotation.z = Math.atan(m.grade); g.add(l);
    }
    g.position.set(m.x - ch.ox, m.y, m.z - ch.oz); g.rotation.y = -m.heading;
    return g;
  }
  #stone(ch, m) {
    this.stoneGeo ??= new THREE.BoxGeometry(0.34, 1, 0.62);
    this.stoneMats ??= new Map();
    if (!this.stoneMats.has(m.km)) this.stoneMats.set(m.km, new THREE.MeshLambertMaterial({ map: stoneTexture(m.km) }));
    const q = new THREE.Mesh(this.stoneGeo, this.stoneMats.get(m.km));
    q.position.set(m.x - Math.sin(m.heading) * (ROAD + 0.8) - ch.ox, m.y + 0.25, m.z + Math.cos(m.heading) * (ROAD + 0.8) - ch.oz);
    q.rotation.y = -m.heading; q.scale.setScalar(1.25);
    return q;
  }

  // ---------- drobinki w powietrzu ----------
  #makeDust({ kind, color, n }) {
    if (this.dust) { this.scene.remove(this.dust); this.dust.geometry.dispose(); this.dust.material.dispose(); }
    const big = kind === 'mewy', g = new THREE.BufferGeometry(), r = rng(5);
    g.setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, () => r()), 3));
    const box = big ? [260, 34, 260] : [46, 15, 46];
    const speed = { pylek: [0.5, 0.12, 0.3], liscie: [1.6, -0.9, 0.7], platki: [1.3, -0.6, 0.6], snieg: [0.9, -1.3, 0.5], swietliki: [0.3, 0.1, 0.2], mewy: [5, 0, 3] }[kind];
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uTime: shared.uTime, cam: { value: new THREE.Vector3() }, box: { value: new THREE.Vector3(...box) }, speed: { value: new THREE.Vector3(...speed) }, map: { value: spriteTexture(kind) }, color: { value: new THREE.Color(color) }, size: { value: { pylek: 26, liscie: 95, platki: 74, snieg: 52, swietliki: 60, mewy: 900 }[kind] }, alpha: { value: { pylek: 0.55, snieg: 0.95, swietliki: 0.8 }[kind] ?? 1 }, lift: { value: big ? 26 : 0 } },
      vertexShader: `uniform float uTime, size, lift; uniform vec3 cam, box, speed; varying float a;
        void main(){ vec3 p = position * box + speed * uTime + vec3(sin(uTime * 0.9 + position.y * 40.0), sin(uTime * 1.3 + position.x * 50.0) * 0.4, cos(uTime * 0.7 + position.z * 30.0)) * 0.6;
          p = mod(p - cam, box) - box * 0.5; p.y += lift; float d = length(p); a = smoothstep(box.x * 0.5, box.x * 0.3, d) * smoothstep(1.2, 4.0, d);
          vec4 v = viewMatrix * vec4(cam + p, 1.0); gl_Position = projectionMatrix * v; gl_PointSize = min(size / -v.z, 48.0); }`,
      fragmentShader: `uniform sampler2D map; uniform vec3 color; uniform float alpha; varying float a;
        void main(){ float t = texture2D(map, gl_PointCoord).a * a * alpha; if (t < 0.02) discard; gl_FragColor = vec4(color, t);
        #include <colorspace_fragment>
        }`,
    });
    this.dust = new THREE.Points(g, mat);
    this.dust.frustumCulled = false; this.dust.renderOrder = 5;
    this.scene.add(this.dust);
  }

  // ---------- klatka ----------
  update(camera, focus, time) {
    shared.uTime.value = time;
    this.ridge.position.set(camera.position.x, camera.position.y * 0.6, camera.position.z);
    this.sea.position.set(camera.position.x, SEA_Y, camera.position.z);
    this.dust.material.uniforms.cam.value.copy(camera.position);
    // Cienie obejmują to, na co patrzy kamera. Przesuwają się o całe piksele mapy, więc krawędzie nie migoczą.
    const S = shared.uSunDir.value, T = this.sun.target.position, texel = (this.reach * 2) / this.sun.shadow.mapSize.x;
    camera.getWorldDirection(T); T.y = 0; T.normalize().multiplyScalar(this.reach * 0.55).add(tmpP.set(focus.x, focus.y, focus.z));
    axisX.set(0, 1, 0).cross(S).normalize(); axisY.copy(S).cross(axisX);
    for (const ax of [axisX, axisY]) { const v = T.dot(ax); T.addScaledVector(ax, Math.round(v / texel) * texel - v); }
    this.sun.position.copy(T).addScaledVector(S, 80);
    this.mats.shade.uniforms.uFocus.value.copy(T);

    const at = Math.floor(focus.x / CH), last = Math.floor((this.route.at(this.route.end).x - 1) / CH);
    for (const [i, ch] of this.chunks) {
      if (i < at - BEHIND || i > at + AHEAD) { this.chunks.delete(i); this.jobs = this.jobs.filter(j => j.ch !== ch); this.#release(ch); }
    }
    for (let i = Math.max(1, at - BEHIND); i <= Math.min(last - 1, at + AHEAD); i++) if (!this.chunks.has(i)) { this.#start(i); break; }
    for (const [i, ch] of this.chunks) {
      if (!ch.ready) continue;
      const dist = i * CH + CH / 2 - camera.position.x;
      for (const kind in ch.inst) {
        const m = ch.inst[kind], d = Math.abs(dist);
        if (kind === 'shade' || kind === 'glow') { m.visible = m.count > 0 && d < 420; continue; }
        if (SMALL.has(kind)) m.visible = m.count > 0 && d < (kind === 'post' || kind === 'fence' || kind === 'rail' || kind === 'bend' ? 330 : 165) * this.view;
        else { const g = modelFor(kind, d > (this.detail ? 230 * this.view : 110) ? 2 : this.detail > 1 && d < 145 ? 0 : 1); if (m.geometry !== g) m.geometry = g; }
        if (kind.startsWith('fan')) m.visible = m.count > 0 && d < 420;
        m.castShadow = this.shadows && SHADOW.has(kind) && d < 48 + this.reach * 1.6;
      }
    }
  }
  /** Wykonuje zaległą pracę przez najwyżej tyle milisekund. */
  work(ms) {
    const end = performance.now() + ms;
    while (this.jobs.length && performance.now() < end) this.jobs.shift().run();
    return this.jobs.length;
  }
  /** Buduje wszystko naraz, za ekranem ładowania. */
  fill(camera, focus) {
    for (let i = 0; i < AHEAD + BEHIND + 2; i++) { this.update(camera, focus, shared.uTime.value); this.work(1e9); }
  }
}
