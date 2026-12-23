// Wspólne materiały i tekstury rysowane w kodzie.

import * as THREE from 'three';
import { rng } from './util.js';

/** Wartości wspólne dla wszystkich materiałów świata. */
export const shared = {
  uTime: { value: 0 },
  uSunDir: { value: new THREE.Vector3(0.5, 0.6, 0.3).normalize() },
  uSunFog: { value: new THREE.Color(0xffffff) },
  uSkyTint: { value: new THREE.Color(0xffffff) },   // odblask nieba na krawędziach i na asfalcie
  uNoise: { value: null },
  uCloud: { value: 0.4 },                           // siła cieni chmur
  uWet: { value: 0.25 },                            // połysk drogi
  uRain: { value: 0 },                              // kałuże
  uPave: { value: null },                           // druga nawierzchnia: bruk, szuter albo ubity śnieg
  uFine: { value: 0 },                              // relief ziemi i drogi z bliska, tylko na najwyższym poziomie
  uRes: { value: new THREE.Vector2(1, 1) },
  uCold: { value: 0 },                              // zima: długie rękawy, nogawki i czapki
  uGrade: { value: new THREE.Vector3(1.0, 0.24, 0.4) }, // nasycenie, kontrast, przyciemnione rogi
  uCrop: { value: [0, 0, 0, 0].map(() => new THREE.Color()) }, // kolory pól uprawnych
};

/** Końcowa obróbka barw, ta sama dla nieba, ziemi i modeli. */
export const GRADE = `
  uniform vec2 uRes; uniform vec3 uGrade;
  vec3 grade(vec3 c) {
    c = clamp(c, 0.0, 1.0);
    c = max(mix(vec3(dot(c, vec3(0.3, 0.59, 0.11))), c, uGrade.x), 0.0);
    c = mix(c, c * c * (3.0 - 2.0 * c), uGrade.y);
    vec2 q = gl_FragCoord.xy / uRes - 0.5;
    return c * (1.0 - dot(q, q) * uGrade.z);
  }`;
export const gradeUniforms = { uRes: shared.uRes, uGrade: shared.uGrade };

const SOFT_LIGHT = THREE.ShaderChunk.lights_lambert_pars_fragment.replace(
  'saturate( dot( geometryNormal, directLight.direction ) )',
  'saturate( dot( geometryNormal, directLight.direction ) * ( 1.0 - WRAP ) + WRAP )');

/**
 * Barwienie powyżej 1,5 to numer części ubioru albo ciała, więc każdy w tłumie i w peletonie wygląda inaczej.
 * Kolarz: 2 skóra, 3 dodatki (na głowie włosy), 4 zarost, 5–8 pola wzoru koszulki, 9 ręce, 10 nogi.
 * Kibic: 2 skóra, 3 włosy, 4 spodnie, 5 przedramiona, 6 łydki; kolory losuje się z miejsca, w którym stoi.
 */
const TONES = {
  kolarz: `if (extra.x < 2.5) tone = iSkin.rgb; else if (extra.x < 3.5) tone = iAcc; else if (extra.x < 4.5) tone = mix(iSkin.rgb, iAcc, iSkin.w);
    else if (extra.x < 8.5) tone = abs(extra.x - 5.0 - iSkin.w) < 0.5 ? iAcc : instanceColor.rgb;
    else tone = uCold < 0.5 ? iSkin.rgb : extra.x < 9.5 ? instanceColor.rgb * 0.8 : vec3(0.012, 0.014, 0.018);`,
  model: `float part = extra.x > 5.5 ? (uCold > 0.5 ? 4.0 : 2.0) : extra.x > 4.5 ? (uCold > 0.5 ? 1.0 : 2.0) : floor(extra.x + 0.5);
    float h = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233)) + part * 3.7) * 43758.5453);
    tone = part < 1.5 ? instanceColor.rgb : part < 2.5 ? mix(vec3(0.8, 0.45, 0.29), vec3(0.17, 0.07, 0.03), h * h * h)
      : part < 3.5 ? (uCold > 0.5 ? instanceColor.brg * 0.8 + 0.06 : h < 0.34 ? vec3(0.03, 0.018, 0.012) : h < 0.6 ? vec3(0.11, 0.05, 0.022) : h < 0.78 ? vec3(0.55, 0.34, 0.12) : h < 0.87 ? vec3(0.42, 0.11, 0.03) : vec3(0.45, 0.45, 0.46))
      : h < 0.35 ? vec3(0.03, 0.055, 0.12) : h < 0.55 ? vec3(0.06, 0.06, 0.07) : h < 0.75 ? vec3(0.36, 0.27, 0.16) : h < 0.9 ? vec3(0.1, 0.17, 0.3) : vec3(0.1, 0.14, 0.07);`,
};
/**
 * Światło jak w plenerze: cienie chmur, mgła jaśniejsza w stronę słońca, liście prześwitują pod światło,
 * a lakier i kask łapią odblask. kind: model, trawa, kolarz, zwierz, teren albo droga.
 */
function patch(material, kind) {
  const props = !['teren', 'droga'].includes(kind);
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, shared);
    let v = shader.vertexShader, f = shader.fragmentShader;
    v = v.replace('#include <common>', `#include <common>
      varying vec3 vToFrag; uniform float uTime;
      ${props ? 'attribute vec4 extra; varying vec2 vMat; uniform float uCold;' : ''}${kind === 'kolarz' ? 'attribute vec4 iSkin; attribute vec3 iAcc;' : ''}${kind === 'zwierz' ? 'attribute vec4 iMove;' : ''}${kind === 'teren' ? 'attribute float farm; varying float vFarm;' : ''}${kind === 'droga' ? 'attribute float pave; varying float vPave;' : ''}`);
    v = v.replace('#include <fog_vertex>', `#include <fog_vertex>
      ${kind === 'teren' ? 'vFarm = farm;' : ''}${kind === 'droga' ? 'vPave = pave;' : ''}
      vToFrag = (vec4(mvPosition.xyz, 0.0) * viewMatrix).xyz;`);
    f = f.replace('#include <common>', `#include <common>
      varying vec3 vToFrag; uniform vec3 uSunDir, uSunFog, uSkyTint; uniform sampler2D uNoise; uniform float uTime, uCloud, uWet;
      ${props ? 'varying vec2 vMat;' : ''}${kind === 'teren' ? 'varying float vFarm; uniform vec3 uCrop[4];' : ''}
      ${kind === 'droga' ? 'varying float vPave; uniform sampler2D uPave; uniform float uRain; float puddle = 0.0;' : ''}
      #define WRAP ${props ? '(max(-vMat.y, 0.0) * 0.5)' : '0.0'}
      ${GRADE}`);
    f = f.replace('#include <lights_lambert_pars_fragment>', SOFT_LIGHT);
    f = f.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      float sunny = 1.0 - uCloud * smoothstep(0.47, 0.6, texture2D(uNoise, (vToFrag.xz + cameraPosition.xz) / 1100.0 + uTime * vec2(0.0034, 0.0013)).r);
      reflectedLight.directDiffuse *= sunny;
      vec3 shine = vec3(0.0), seen = normalize(vViewPosition);
      float rim = 1.0 - max(dot(normal, seen), 0.0);
      ${props ? `
      float gloss = max(vMat.y, 0.0), leaf = max(-vMat.y, 0.0), through = max(dot(normalize(vToFrag), uSunDir), 0.0);
      shine = uSkyTint * rim * rim * rim * (0.05 + gloss * 0.5) * (1.0 - leaf);
      #if NUM_DIR_LIGHTS > 0
        shine += directionalLights[0].color * pow(max(dot(normalize(directionalLights[0].direction + seen), normal), 0.0), 60.0) * gloss * min(1.0, dot(reflectedLight.directDiffuse, vec3(3.0)));
        shine += diffuseColor.rgb * directionalLights[0].color * (leaf * sunny * through * through * through * 0.3);
      #endif` : kind === 'droga' ? `
      float wide = rim * rim; rim = wide * rim; rim *= rim;
      shine = uSkyTint * (rim * uWet + puddle * (0.1 + 0.62 * wide * wide));
      #if NUM_DIR_LIGHTS > 0
        shine += directionalLights[0].color * pow(max(dot(reflect(-seen, normal), directionalLights[0].direction), 0.0), 26.0) * uWet * 0.55 * sunny;
      #endif` : ''}`);
    f = f.replace('+ totalEmissiveRadiance;', '+ totalEmissiveRadiance + shine;');
    // Łagodne wygaszanie najjaśniejszych miejsc zamiast wypalonej bieli.
    f = f.replace('#include <tonemapping_fragment>', 'gl_FragColor.rgb = mix(gl_FragColor.rgb, 1.0 - 0.4 * exp((0.6 - gl_FragColor.rgb) / 0.4), step(0.6, gl_FragColor.rgb));');
    f = f.replace('#include <fog_fragment>', `
      #ifdef USE_FOG
        float fogAmount = smoothstep(fogNear, fogFar, vFogDepth);
        float toSun = max(dot(normalize(vToFrag), uSunDir), 0.0);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, mix(fogColor, uSunFog, toSun * toSun * toSun * toSun * 0.75), fogAmount);
      #endif
      gl_FragColor.rgb = grade(gl_FragColor.rgb);`);
    if (kind === 'droga' || kind === 'teren') {
      // Nierówności liczone z rysunku nawierzchni: światło łapie krawędzie kostek, kamyki i kępki.
      f = f.replace('#include <map_pars_fragment>', `#include <map_pars_fragment>
        uniform float uFine;
        float relief(vec2 uv) { return ${kind === 'teren' ? 'texture2D(map, uv).g * 0.11' : 'mix(texture2D(map, uv).g * 0.012, texture2D(uPave, uv).g * 0.034, smoothstep(0.4, 0.6, vPave)) * (1.0 - puddle)'}; }`);
      f = f.replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
        if (uFine > 0.0) {
          vec2 ux = dFdx(vMapUv), uy = dFdy(vMapUv); float h0 = relief(vMapUv);
          vec2 dH = vec2(relief(vMapUv + ux) - h0, relief(vMapUv + uy) - h0) * uFine * smoothstep(42.0, 7.0, vFogDepth);
          vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1);
          normal = normalize(abs(det) * normal - sign(det) * (dH.x * r1 + dH.y * r2));
        }`);
    }
    if (kind === 'droga') {
      // Postrzępiona granica między asfaltem a brukiem i kałuże po deszczu.
      f = f.replace('#include <map_fragment>', `
        vec2 ground = vToFrag.xz + cameraPosition.xz; vec3 way = texture2D(map, vMapUv).rgb;
        if (vPave > 0.01) way = mix(way, texture2D(uPave, vMapUv).rgb, smoothstep(0.4, 0.6, vPave + (texture2D(uNoise, ground * 0.09).g - 0.5) * 0.5));
        if (uRain > 0.0) { puddle = uRain * smoothstep(0.55, 0.63, texture2D(uNoise, ground * vec2(0.031, 0.044)).r + (texture2D(uNoise, ground * 0.21).g - 0.5) * 0.1) * smoothstep(0.02, 0.09, vMapUv.x) * smoothstep(0.98, 0.91, vMapUv.x); way *= 1.0 - 0.22 * uRain - 0.3 * puddle; }
        diffuseColor.rgb *= way;`);
    }
    if (kind === 'teren') {
      // Dwie skale tej samej faktury: z bliska źdźbła, z daleka łagodne plamy bez widocznej kratki.
      // Pola uprawne to szachownica działek z miedzami i rzędami, liczona wprost z położenia.
      f = f.replace('#include <map_fragment>', `
        diffuseColor.rgb *= vColor.rgb;
        if (vFarm > 0.02) {
          vec2 g = mat2(0.94, -0.34, 0.34, 0.94) * (vToFrag.xz + cameraPosition.xz);
          float row = floor(g.y / 84.0), h1 = fract(sin(row * 12.9898) * 43758.5), len = 38.0 + 52.0 * h1, gx = g.x / len + h1 * 7.0;
          float h = fract(sin(dot(vec2(floor(gx), row), vec2(127.1, 311.7))) * 43758.5453);
          vec2 e = vec2(fract(gx) * len, fract(g.y / 84.0) * 84.0); e = min(e, vec2(len, 84.0) - e);
          vec3 crop = h < 0.3 ? uCrop[0] : h < 0.52 ? uCrop[1] : h < 0.76 ? uCrop[2] : uCrop[3];
          crop *= 1.0 + sin((h < 0.5 ? g.x : g.y) * 3.1) * 0.1 * smoothstep(130.0, 30.0, vFogDepth);
          crop *= 0.62 + 0.38 * smoothstep(0.3, 2.6, min(e.x, e.y));
          diffuseColor.rgb = mix(diffuseColor.rgb, crop, smoothstep(0.35, 0.65, vFarm));
        }
        vec3 wide = texture2D(map, vMapUv * 0.19 + vec2(0.37, 0.11)).rgb * 2.0, close = texture2D(map, vMapUv).rgb * 2.0;
        diffuseColor.rgb *= wide * mix(vec3(1.0), close, 0.22 + 0.78 * smoothstep(75.0, 8.0, vFogDepth));`).replace('#include <color_fragment>', '');
    }
    if (props) {
      v = v.replace('#include <color_vertex>', `
        vColor = vec4(color.rgb, 1.0);
        #ifdef USE_INSTANCING_COLOR
          vec3 tone = mix(vec3(1.0), instanceColor.rgb, extra.x);
          ${TONES[kind] ? `if (extra.x > 1.5) { ${TONES[kind]} }` : ''}
          vColor.rgb *= tone;
        #endif
        vMat = vec2(extra.y > 13.5 && extra.y < 25.0 ? 0.0 : extra.z, extra.w);`);
      // Głowa i nogi zwierząt obracają się wokół stawu. Jego położenie jest zapisane w miejscu świecenia.
      v = v.replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        float bend = 0.0; vec2 pivot = vec2(floor(extra.z) * 0.05 - 2.0, fract(extra.z) * 4.0);
        #ifdef USE_INSTANCING
          float phase = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.23;
          ${kind === 'zwierz' ? `float legs = iMove.x + (extra.y > 20.5 ? 3.1416 : 0.0);
          if (extra.y > 13.5 && extra.y < 15.0) bend = -(extra.y - 14.0) * iMove.z; else if (extra.y > 19.5 && extra.y < 25.0) bend = sin(legs) * iMove.y;`
          : kind === 'model' ? 'if (extra.y > 13.5 && extra.y < 15.0) bend = -(extra.y - 14.0) * (smoothstep(-0.1, 0.35, sin(uTime * 0.32 + phase * 5.0)) * 1.75 + 0.05 * sin(uTime * 5.0 + phase));' : ''}
        #endif
        objectNormal.xy = mat2(cos(bend), sin(bend), -sin(bend), cos(bend)) * objectNormal.xy;`);
      v = v.replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          if (bend != 0.0) transformed.xy = pivot + mat2(cos(bend), sin(bend), -sin(bend), cos(bend)) * (transformed.xy - pivot);
          if (extra.y > 25.0) { // śmigła wiatraków
            float turn = uTime * 0.9 + phase, hub = extra.y - 30.0; vec2 q = transformed.xy - vec2(0.0, hub);
            transformed.xy = vec2(q.x * cos(turn) - q.y * sin(turn), q.x * sin(turn) + q.y * cos(turn) + hub);
          } else if (extra.y > 19.5) { ${kind === 'zwierz' ? 'float fold = max(cos(legs), 0.0) * iMove.y * pow(fract(extra.y), 2.0) * pivot.y; transformed.xy += vec2(-0.3, 0.34) * fold;' : ''}
          } else if (extra.y > 15.5) { ${kind === 'zwierz' ? 'float lift = iMove.w * (0.75 + 0.5 * fract(extra.y)); transformed.y += abs(transformed.z) * sin(lift); transformed.z *= cos(lift);' : ''}
          } else if (extra.y > 14.99) { transformed.z += sin(uTime * ${kind === 'zwierz' ? '(3.0 + iMove.y * 9.0)' : '2.4'} + phase * 5.0) * (extra.y - 15.0);
          } else if (extra.y > 13.5) {
          } else if (extra.y > 5.0) {
            // Jedni skaczą, inni tylko kołyszą się i klaszczą.
            float eager = fract(phase * 3.77);
            transformed.y += abs(sin(uTime * 5.5 + phase * 9.0)) * 0.26 * smoothstep(0.35, 0.95, eager);
            if (extra.y > 11.5) transformed.x -= sign(transformed.x) * (0.5 + 0.5 * sin(uTime * 15.0 + phase * 9.0)) * max(extra.y - 12.0, 0.0);
            else transformed.x += sin(uTime * (5.0 + eager * 4.0) + phase * 7.0) * (extra.y - 10.0);
          } else { transformed.x += (sin(uTime * 1.7 + phase) + 0.35 * sin(uTime * 4.3 + phase * 3.0)) * extra.y; transformed.z += cos(uTime * 1.3 + phase) * extra.y * 0.6; }
        #endif`);
      f = f.replace('#include <emissivemap_fragment>', `${kind === 'trawa' ? 'normal = normalize(vNormal);' : ''} totalEmissiveRadiance += vColor.rgb * vMat.x;`);
    }
    shader.vertexShader = v; shader.fragmentShader = f;
  };
  material.customProgramCacheKey = () => kind;
  return material;
}

/** kind: model (ozdoby i kibice), kolarz (własne kolory skóry i dodatków) albo zwierz (ruch nóg, głowy i skrzydeł). */
export const propMaterial = (options, kind = 'model') => patch(new THREE.MeshLambertMaterial({ vertexColors: true, ...options }), kind);
export const grassMaterial = () => patch(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 'trawa');
export const groundMaterial = options => patch(new THREE.MeshLambertMaterial(options), 'teren');
export const roadMaterial = options => patch(new THREE.MeshLambertMaterial(options), 'droga');

/** Zwykły materiał z gotowymi kolorami, tylko z końcową obróbką barw. */
export function paintedMaterial(options) {
  const m = new THREE.MeshBasicMaterial(options);
  m.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, gradeUniforms);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${GRADE}`).replace('#include <fog_fragment>', '#include <fog_fragment>\ngl_FragColor.rgb = grade(gl_FragColor.rgb);');
  };
  m.customProgramCacheKey = () => 'malowany';
  return m;
}

/** Miękkie plamy na ziemi: cień drzewa daleko od kolarza albo krąg światła latarni. */
export function spotMaterial(light) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8,
    blending: light ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: { uFocus: { value: new THREE.Vector3() }, uReach: { value: 0 }, uInk: { value: new THREE.Color(0x0c1a24) }, uDark: { value: 0.5 }, uNoise: shared.uNoise },
    vertexShader: `uniform vec3 uFocus; uniform float uReach; varying vec2 q; varying float a; varying vec3 c; varying vec2 w2;
      void main(){ vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); q = position.xz * 2.0; w2 = w.xz;
        ${light ? 'c = instanceColor; a = 1.0;' : 'c = vec3(0.0); a = uReach > 0.0 ? smoothstep(uReach * 0.72, uReach * 0.95, distance(w.xz, uFocus.xz)) : 1.0;'}
        vec4 v = viewMatrix * w; a *= smoothstep(420.0, 150.0, -v.z); gl_Position = projectionMatrix * v; }`,
    fragmentShader: `uniform vec3 uInk; uniform float uDark; uniform sampler2D uNoise; varying vec2 q; varying float a; varying vec3 c; varying vec2 w2;
      void main(){ float d = length(q);
        ${light ? 'float k = smoothstep(1.0, 0.0, d); gl_FragColor = vec4(c * k * k * a, 1.0);' : 'float k = smoothstep(1.0, 0.45, d + (texture2D(uNoise, w2 * 0.055).g - 0.5) * 0.7); gl_FragColor = vec4(uInk, k * a * uDark);'}
      }`,
  });
}

const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
function texture(c, { repeat = true, srgb = true, aniso = 4 } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  return t;
}
/** Powtarza rysunek przy krawędziach, żeby tekstura nie miała szwów. */
const wrapped = (S, x, y, reach, draw) => { for (const dx of [0, -S, S]) for (const dy of [0, -S, S]) if (x + dx > -reach && x + dx < S + reach && y + dy > -reach && y + dy < S + reach) draw(x + dx, y + dy); };

/** Powtarzalny szum: R grube plamy, G drobne, B kropki (gwiazdy). */
export function noiseTexture() {
  const S = 256, r = rng(4242), c = canvas(S, S), g = c.getContext('2d'), img = g.createImageData(S, S);
  const layer = n => {
    const grid = Float32Array.from({ length: n * n }, () => r());
    return (x, y) => {
      const fx = (x / S) * n, fy = (y / S) * n, ix = Math.floor(fx), iy = Math.floor(fy);
      let tx = fx - ix, ty = fy - iy; tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
      const at = (a, b) => grid[((b + n) % n) * n + ((a + n) % n)];
      return (at(ix, iy) * (1 - tx) + at(ix + 1, iy) * tx) * (1 - ty) + (at(ix, iy + 1) * (1 - tx) + at(ix + 1, iy + 1) * tx) * ty;
    };
  };
  const a = [layer(4), layer(8), layer(16), layer(32)], b = [layer(24), layer(48), layer(96)];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = (y * S + x) * 4;
    img.data[i] = 255 * (a[0](x, y) * 0.5 + a[1](x, y) * 0.27 + a[2](x, y) * 0.15 + a[3](x, y) * 0.08);
    img.data[i + 1] = 255 * (b[0](x, y) * 0.5 + b[1](x, y) * 0.3 + b[2](x, y) * 0.2);
    img.data[i + 2] = r() < 0.0045 ? 120 + r() * 135 : 0;
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return texture(c, { srgb: false, aniso: 1 });
}

/** Faktura ziemi mnożona przez kolory terenu. Szary środek nie zmienia koloru. kind: trawa, piach albo snieg. */
export function groundTexture(kind) {
  const S = 512, r = rng(77), c = canvas(S, S), g = c.getContext('2d');
  g.fillStyle = '#808080'; g.fillRect(0, 0, S, S);
  const blot = (n, lo, hi, dark, light, alpha) => {
    for (let i = 0; i < n; i++) {
      const w = r.range(lo, hi), col = r() < 0.5 ? dark : light, turn = r() * 3;
      wrapped(S, r() * S, r() * S, w, (x, y) => { const q = g.createRadialGradient(x, y, 0, x, y, w); q.addColorStop(0, `rgba(${col},${alpha})`); q.addColorStop(1, `rgba(${col},0)`); g.fillStyle = q; g.save(); g.translate(x, y); g.rotate(turn); g.scale(1, 0.6); g.translate(-x, -y); g.fillRect(x - w, y - w, w * 2, w * 2); g.restore(); });
    }
  };
  if (kind === 'trawa') {
    blot(70, 24, 90, '78,92,70', '170,164,104', 0.34);
    g.lineCap = 'round';
    for (let i = 0; i < 15000; i++) {
      const L = r.range(4, 13), a = r() * 6.283, t = r();
      g.strokeStyle = t < 0.48 ? `rgba(62,78,52,${r.range(0.2, 0.5)})` : t < 0.9 ? `rgba(182,190,130,${r.range(0.18, 0.46)})` : `rgba(214,200,140,${r.range(0.2, 0.42)})`;
      g.lineWidth = r.range(0.8, 1.9);
      wrapped(S, r() * S, r() * S, 14, (x, y) => { g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L); g.stroke(); });
    }
  } else if (kind === 'piach') {
    blot(60, 20, 80, '100,92,88', '156,150,140', 0.32);
    for (let i = 0; i < 5200; i++) { const v = r() < 0.5 ? 84 : 176, w = r.range(0.6, 2); g.fillStyle = `rgba(${v},${v - 4},${v - 8},${r.range(0.12, 0.4)})`; wrapped(S, r() * S, r() * S, 4, (x, y) => g.fillRect(x, y, w, w * 0.8)); }
    for (let i = 0; i < 210; i++) { const w = r.range(2, 6.5), v = r.int(110, 170); wrapped(S, r() * S, r() * S, 10, (x, y) => { g.fillStyle = 'rgba(56,48,46,.5)'; g.beginPath(); g.ellipse(x + w * 0.35, y + w * 0.4, w, w * 0.7, 0, 0, 7); g.fill(); g.fillStyle = `rgb(${v},${v - 5},${v - 10})`; g.beginPath(); g.ellipse(x, y, w, w * 0.72, 0, 0, 7); g.fill(); }); }
  } else {
    blot(60, 26, 110, '112,118,132', '141,142,144', 0.5);
    for (let i = 0; i < 1300; i++) { const w = r.range(0.7, 1.7); g.fillStyle = r() < 0.4 ? `rgba(104,114,136,${r.range(0.15, 0.4)})` : `rgba(168,170,176,${r.range(0.2, 0.7)})`; wrapped(S, r() * S, r() * S, 4, (x, y) => g.fillRect(x, y, w, w)); }
  }
  return texture(c, { srgb: false, aniso: 6 });
}

const css = (hex, k = 1) => { const p = v => Math.min(255, Math.round(v * k)); return `rgb(${p(hex >> 16)},${p((hex >> 8) & 255)},${p(hex & 255)})`; };
/** Pas drogi o szerokości 8 m i długości 12 m, malowany w kolorach krainy: trawa, żwir, asfalt z łatami, linie. */
export function roadTexture(look) {
  const W = 512, H = 768, r = rng(99), c = canvas(W, H), g = c.getContext('2d'), m = W / 8, { ground } = look, snow = ground.snow !== undefined && ground.a > 0xd00000;
  g.fillStyle = css(ground.dirt, 0.82); g.fillRect(0, 0, W, H);
  // Pobocze: żwir i ziemia
  for (let i = 0; i < 5200; i++) {
    const x = r() < 0.5 ? r() * m * 0.95 : W - r() * m * 0.95, w = r.range(0.8, 3.4), y = r() * H;
    g.fillStyle = css(ground.dirt, r.range(0.55, 1.22)); g.beginPath(); g.ellipse(x, y, w, w * 0.75, 0, 0, 7); g.fill();
  }
  // Brzeg asfaltu jest nierówny. Fale mają okres 12 m, więc pas się powtarza bez szwu.
  const edge = y => Math.sin((y / H) * 6.283 * 3 + 1) * 1.6 + Math.sin((y / H) * 6.283 * 11) * 1.3 + Math.sin((y / H) * 6.283 * 29 + 2) * 0.9;
  g.fillStyle = css(look.road, 0.8);
  g.beginPath(); g.moveTo(m * 0.62 + edge(0), 0);
  for (let y = 0; y <= H; y += 4) g.lineTo(m * 0.62 + edge(y), y);
  for (let y = H; y >= 0; y -= 4) g.lineTo(m * 7.38 - edge(y + 90), y);
  g.fill();
  const inside = () => r.range(m * 0.66, m * 7.34);
  for (let i = 0; i < 26000; i++) { const v = r(); g.fillStyle = v < 0.5 ? `rgba(20,22,26,${r.range(0.06, 0.26)})` : `rgba(225,225,222,${r.range(0.04, 0.2)})`; g.fillRect(inside(), r() * H, r.range(0.8, 1.7), r.range(0.8, 1.7)); }
  // Jaśniejsze, wyślizgane ślady kół i ciemniejszy środek pasa
  for (const [x, w, col] of [[2.05, 0.5, '215,215,212,.13'], [3.15, 0.5, '215,215,212,.11'], [4.85, 0.5, '215,215,212,.11'], [5.95, 0.5, '215,215,212,.13'], [2.6, 0.36, '18,20,24,.17'], [5.4, 0.36, '18,20,24,.17']]) {
    const q = g.createLinearGradient((x - w) * m, 0, (x + w) * m, 0), [cr, cg, cb, a] = col.split(',');
    q.addColorStop(0, `rgba(${cr},${cg},${cb},0)`); q.addColorStop(0.5, `rgba(${cr},${cg},${cb},${a})`); q.addColorStop(1, `rgba(${cr},${cg},${cb},0)`); g.fillStyle = q; g.fillRect((x - w) * m, 0, w * 2 * m, H);
  }
  // Łaty i spękania
  for (const [x, y, w, h] of [[1.3, 90, 1.5, 120], [5.2, 470, 1.9, 96]]) { g.fillStyle = 'rgba(20,22,26,.1)'; g.fillRect(x * m, y, w * m, h); g.strokeStyle = 'rgba(12,13,16,.14)'; g.lineWidth = 2; g.strokeRect(x * m, y, w * m, h); }
  g.strokeStyle = 'rgba(14,15,18,.2)'; g.lineWidth = 1.1;
  for (let i = 0; i < 8; i++) { let x = inside(), y = r() * H, a = r() * 6.283; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 9; k++) { a += r.range(-0.7, 0.7); x += Math.cos(a) * 9; y += Math.sin(a) * 13; g.lineTo(x, y); } g.stroke(); }
  // Linie, miejscami starte
  g.fillStyle = 'rgba(250,250,246,.94)';
  g.fillRect(m * 0.9, 0, m * 0.13, H); g.fillRect(m * 6.97, 0, m * 0.13, H);
  g.fillRect(m * 3.94, 0, m * 0.12, H * 0.3); g.fillRect(m * 3.94, H * 0.5, m * 0.12, H * 0.3);
  for (let i = 0; i < 1500; i++) { const x = r.pick([0.9, 3.94, 6.97]) * m + r() * m * 0.13; g.fillStyle = css(look.road, 0.8); g.globalAlpha = r.range(0.2, 0.75); g.fillRect(x, r() * H, r.range(0.8, 2.6), r.range(1, 3)); }
  g.globalAlpha = 1;
  // Trawa albo śnieg wchodzi na pobocze
  if (snow) {
    for (let i = 0; i < 900; i++) { const left = r() < 0.5, x = r() ** 1.6 * m * 1.05, w = r.range(3, 15); g.fillStyle = `rgba(240,245,255,${r.range(0.2, 0.75)})`; g.beginPath(); g.ellipse(left ? x : W - x, r() * H, w * 0.6, w * 1.5, 0, 0, 7); g.fill(); }
    for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(236,242,255,${r.range(0.05, 0.16)})`; g.beginPath(); g.ellipse(m * r.pick([1.35, 4, 6.7]) + r.range(-14, 14), r() * H, r.range(3, 9), r.range(14, 50), 0, 0, 7); g.fill(); }
  } else {
    for (let i = 0; i < 1500; i++) {
      const left = r() < 0.5, x = r() ** 1.5 * m * 0.55, L = r.range(4, 13), a = r.range(-0.9, 0.9);
      g.strokeStyle = css(r() < 0.5 ? ground.a : ground.b, r.range(0.62, 1.12)); g.lineWidth = r.range(1, 2.4); const X = left ? x : W - x, y = r() * H;
      g.beginPath(); g.moveTo(X, y); g.lineTo(X + (left ? 1 : -1) * Math.cos(a) * L, y + Math.sin(a) * L); g.stroke();
    }
  }
  return texture(c, { aniso: 8 });
}

/** Druga nawierzchnia w tym samym układzie co asfalt: kocie łby, szuter z koleinami albo ubity śnieg. */
export function paveTexture(kind, look) {
  const W = 512, H = 768, r = rng(41), c = canvas(W, H), g = c.getContext('2d'), m = W / 8, { ground } = look;
  g.fillStyle = css(ground.dirt, 0.8); g.fillRect(0, 0, W, H);
  for (let i = 0; i < 5200; i++) { const w = r.range(0.8, 3.4); g.fillStyle = css(ground.dirt, r.range(0.55, 1.22)); g.beginPath(); g.ellipse(r() * W, r() * H, w, w * 0.75, 0, 0, 7); g.fill(); }
  if (kind === 'bruk') {
    const x0 = m * 0.62, x1 = m * 7.38, rows = 64, hh = H / rows, tone = look.night ? [0x6a6e92, 0x5a5e84, 0x7a7ea6] : [0x9c9890, 0x8b8780, 0xaaa49a, 0x948a80];
    g.fillStyle = look.night ? '#23253c' : '#5a544c'; g.fillRect(x0, 0, x1 - x0, H);
    for (let y = 0; y < rows; y++) for (let x = x0 + (y % 2 ? -5 : 5); x < x1 - 3;) {
      const w = r.range(15, 23), a = Math.max(x, x0) + 1.2, b = Math.min(x + w, x1) - 1.2, top = y * hh + 1.1; x += w;
      if (b - a < 4) continue;
      const q = g.createLinearGradient(0, top, 0, top + hh - 2.2), base = r.pick(tone), k = r.range(0.82, 1.14);
      q.addColorStop(0, css(base, k * 1.2)); q.addColorStop(0.55, css(base, k)); q.addColorStop(1, css(base, k * 0.7));
      g.fillStyle = q; g.beginPath(); g.roundRect(a, top, b - a, hh - 2.2, 3.6); g.fill();
    }
    for (const x of [x0 - 4, x1 - 5]) for (let y = 0; y < 16; y++) { g.fillStyle = css(look.night ? 0x8a8eb4 : 0xc4beb2, r.range(0.85, 1.08)); g.fillRect(x, (y * H) / 16 + 1, 9, H / 16 - 2); }
  } else if (kind === 'szuter') {
    g.fillStyle = css(ground.dirt, 1.1); g.fillRect(m * 0.55, 0, m * 6.9, H);
    for (let i = 0; i < 15000; i++) { const w = r.range(0.7, 2.5); g.fillStyle = css(r() < 0.5 ? ground.dirt : ground.rock, r.range(0.68, 1.36)); g.beginPath(); g.ellipse(r.range(m * 0.5, m * 7.5), r() * H, w, w * 0.8, 0, 0, 7); g.fill(); }
    for (const x of [2.15, 5.85]) { const q = g.createLinearGradient((x - 0.75) * m, 0, (x + 0.75) * m, 0); q.addColorStop(0, 'rgba(60,44,34,0)'); q.addColorStop(0.5, 'rgba(60,44,34,.34)'); q.addColorStop(1, 'rgba(60,44,34,0)'); g.fillStyle = q; g.fillRect((x - 0.75) * m, 0, 1.5 * m, H); }
    for (let i = 0; i < 420; i++) { const L = r.range(4, 11), y = r() * H, x = m * 4 + r.range(-0.42, 0.42) * m; g.strokeStyle = css(ground.a, r.range(0.7, 1.1)); g.lineWidth = r.range(1, 2.2); g.beginPath(); g.moveTo(x, y); g.lineTo(x + r.range(-5, 5), y + L); g.stroke(); }
  } else {
    g.fillStyle = '#dfe7f5'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '176,192,222'},${r.range(0.1, 0.4)})`; g.beginPath(); g.ellipse(r() * W, r() * H, r.range(2, 9), r.range(3, 16), 0, 0, 7); g.fill(); }
    for (const x of [1.9, 2.9, 5.1, 6.1]) { g.fillStyle = 'rgba(142,160,198,.4)'; g.fillRect((x - 0.13) * m, 0, 0.26 * m, H); }
  }
  return texture(c, { aniso: 8 });
}

/** Tablica z prędkością: rysowana na nowo, gdy zbliżasz się do radaru. */
export function radarTexture() {
  const c = canvas(128, 128), t = texture(c, { repeat: false }), g = c.getContext('2d');
  t.write = (text, color = '#ffc400') => { if (t.text === text + color) return; t.text = text + color; g.fillStyle = '#101814'; g.fillRect(0, 0, 128, 128); g.fillStyle = color; g.textAlign = 'center'; g.font = '700 78px "Barlow Condensed", sans-serif'; g.fillText(text, 64, 82); g.font = '700 26px "Barlow Condensed", sans-serif'; g.fillText('km/h', 64, 114); t.needsUpdate = true; };
  t.write('--');
  return t;
}

export function checkerTexture() {
  const c = canvas(128, 32), g = c.getContext('2d');
  for (let y = 0; y < 2; y++) for (let x = 0; x < 8; x++) { g.fillStyle = (x + y) % 2 ? '#111' : '#fff'; g.fillRect(x * 16, y * 16, 16, 16); }
  return texture(c, { repeat: false });
}

/** Napis na bramie nad drogą, z pasami w kolorach szlaku. */
export function bannerTexture(text, color, ink = '#fff') {
  const c = canvas(1024, 160), g = c.getContext('2d');
  g.fillStyle = color; g.fillRect(0, 0, 1024, 160);
  g.fillStyle = 'rgba(255,255,255,.95)'; g.fillRect(0, 0, 1024, 14); g.fillRect(0, 146, 1024, 14);
  g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '700 112px "Barlow Condensed", "Roboto Condensed", sans-serif';
  g.fillText(text, 512, 86, 940);
  return texture(c, { repeat: false });
}

const stones = new Map();
export function stoneTexture(km) {
  if (!stones.has(km)) {
    const c = canvas(64, 96), g = c.getContext('2d');
    g.fillStyle = '#f8f7f2'; g.fillRect(0, 0, 64, 96);
    g.fillStyle = '#ffc400'; g.fillRect(0, 0, 64, 34);
    g.fillStyle = '#14211d'; g.textAlign = 'center';
    g.font = '700 46px "Barlow Condensed", sans-serif'; g.fillText(String(km), 32, 78);
    stones.set(km, texture(c, { repeat: false }));
  }
  return stones.get(km);
}

export function spriteTexture(kind) {
  const c = canvas(64, 64), g = c.getContext('2d');
  g.translate(32, 32); g.fillStyle = '#fff'; g.strokeStyle = '#fff';
  if (kind === 'liscie') { g.rotate(0.7); g.beginPath(); g.ellipse(0, 0, 26, 12, 0, 0, 7); g.fill(); }
  else if (kind === 'platki') { g.rotate(-0.5); g.beginPath(); g.ellipse(0, 0, 20, 13, 0, 0, 7); g.fill(); }
  else if (kind === 'deszcz') { const q = g.createLinearGradient(0, -30, 0, 30); q.addColorStop(0, 'rgba(255,255,255,0)'); q.addColorStop(1, 'rgba(255,255,255,.95)'); g.fillStyle = q; g.fillRect(-1.6, -30, 3.2, 60); }
  else if (kind === 'mewy') { g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.moveTo(-28, 6); g.quadraticCurveTo(-14, -14, 0, 4); g.quadraticCurveTo(14, -14, 28, 6); g.stroke(); }
  else { const q = g.createRadialGradient(0, 0, 0, 0, 0, 30); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(kind === 'snieg' ? 0.55 : 0.25, 'rgba(255,255,255,.8)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(-32, -32, 64, 64); }
  return texture(c, { repeat: false, aniso: 1 });
}

export function blobTexture() {
  const c = canvas(64, 64), g = c.getContext('2d'), q = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  q.addColorStop(0, 'rgba(0,0,0,.55)'); q.addColorStop(0.6, 'rgba(0,0,0,.28)'); q.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = q; g.fillRect(0, 0, 64, 64);
  return texture(c, { repeat: false, aniso: 1 });
}
