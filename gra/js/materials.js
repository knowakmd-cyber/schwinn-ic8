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
  uGrain: { value: 1 },                             // faktury modeli z bliska: kora, deski, dachówki, kamień
  uLeaf: { value: null },                           // kępki liści i gałązek z wyciętymi brzegami
  uRes: { value: new THREE.Vector2(1, 1) },
  uCold: { value: 0 },                              // zima: długie rękawy, nogawki i czapki
  uNight: { value: 0 },                             // miasto po zmroku: ile okien, latarni i iluminacji świeci
  uGrade: { value: new THREE.Vector3(1.0, 0.24, 0.4) }, // nasycenie, kontrast, przyciemnione rogi
  uCrop: { value: [0, 0, 0, 0].map(() => new THREE.Color()) }, // kolory pól uprawnych
};

/** Barwy zorzy, które powoli płyną: rower specjalny i jego smuga na drodze. */
export const DAWN = `
  vec3 dawn(vec2 p) {
    float u = p.x * 1.5 + p.y * 0.8, a = 0.5 + 0.5 * sin(6.2832 * u - uTime * 1.5 + 1.2 * sin(p.y * 8.0 + uTime * 0.7)), b = 0.5 + 0.5 * sin(3.9 * u + uTime * 0.9 + 2.0);
    return mix(mix(vec3(0.02, 0.78, 0.36), vec3(0.03, 0.36, 0.98), a), vec3(0.33, 0.06, 0.92), b * b) * (0.45 + 0.75 * smoothstep(0.1, 1.0, a * 0.6 + b * 0.6));
  }`;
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
 * Kolarz: 2 skóra, 3 dodatki (na głowie włosy), 4 zarost, 5–8 pola wzoru koszulki, 9 ręce, 10 nogi, 11 lakier zorzy, 12 świecący pierścień na kole.
 * Kibic: 2 skóra, 3 włosy, 4 spodnie, 5 przedramiona, 6 łydki; kolory losuje się z miejsca, w którym stoi. 7 to dach domu, 8 dach chaty.
 */
const TONES = {
  kolarz: `if (extra.x > 10.5) tone = instanceColor.rgb; else if (extra.x < 2.5) tone = iSkin.rgb; else if (extra.x < 3.5) tone = iAcc; else if (extra.x < 4.5) tone = mix(iSkin.rgb, iAcc * (0.72 + 0.56 * fract(sin(dot(position.yz, vec2(1291.7, 7823.3))) * 437.585)), iSkin.w * min(1.0, extra.x * 2.0 - 7.0)); // ułamek numeru to gęstość zarostu

    else if (extra.x < 8.5) tone = abs(extra.x - 5.0 - iSkin.w) < 0.5 ? iAcc : instanceColor.rgb;
    else tone = uCold < 0.5 ? iSkin.rgb : extra.x < 9.5 ? instanceColor.rgb * 0.8 : vec3(0.012, 0.014, 0.018);`,
  model: `float part = extra.x > 7.5 ? 8.0 : extra.x > 6.5 ? 7.0 : extra.x > 5.5 ? (uCold > 0.5 ? 4.0 : 2.0) : extra.x > 4.5 ? (uCold > 0.5 ? 1.0 : 2.0) : floor(extra.x + 0.5);
    float h = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233)) + part * 3.7) * 43758.5453);
    tone = part > 7.5 ? (uCold > 0.5 ? vec3(0.9, 0.94, 1.0) : mix(vec3(0.17, 0.12, 0.09), vec3(0.3, 0.2, 0.14), h)) : part > 6.5 ? (h < 0.36 ? vec3(0.56, 0.105, 0.05) : h < 0.6 ? vec3(0.34, 0.08, 0.045) : h < 0.8 ? vec3(0.2, 0.105, 0.07) : vec3(0.13, 0.15, 0.17)) : part < 1.5 ? instanceColor.rgb : part < 2.5 ? mix(vec3(0.8, 0.45, 0.29), vec3(0.17, 0.07, 0.03), h * h * h)
      : part < 3.5 ? (uCold > 0.5 ? instanceColor.brg * 0.8 + 0.06 : h < 0.34 ? vec3(0.03, 0.018, 0.012) : h < 0.6 ? vec3(0.11, 0.05, 0.022) : h < 0.78 ? vec3(0.55, 0.34, 0.12) : h < 0.87 ? vec3(0.42, 0.11, 0.03) : vec3(0.45, 0.45, 0.46))
      : h < 0.35 ? vec3(0.03, 0.055, 0.12) : h < 0.55 ? vec3(0.06, 0.06, 0.07) : h < 0.75 ? vec3(0.36, 0.27, 0.16) : h < 0.9 ? vec3(0.1, 0.17, 0.3) : vec3(0.1, 0.14, 0.07);`,
};
/**
 * Faktury modeli liczone w metrach z atrybutu surf: (wzdłuż, w górę, rodzaj). Zmieniają kolor i załamują światło.
 * Dzięki nim ściana z kilku trójkątów ma dachówki, deski i cegły. Znikają, gdy są mniejsze niż piksel.
 */
export const GRAIN = { kora: 1, skala: 2, deski: 3, pion: 4, dachowka: 5, tynk: 6, mur: 7, gont: 8, siano: 9, gaszcz: 10, warstwy: 11, okna: 12, biuro: 13, szklo: 14, witryna: 15, lisc: 20 };
const SURFACE = `
  varying vec3 vSurf; uniform float uGrain; float bump = 0.0, dot1 = 1.0;
  float rnd(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  float surface(vec2 q, float kind, vec2 gx, vec2 gy) {
    #define SPECK(a) texture2DGradEXT(uNoise, q * (a), gx * (a), gy * (a))
    float k = 1.0, near = smoothstep(0.13, 0.035, dot1);
    if (kind < 1.5) { float r = SPECK(vec2(1.1, 0.17)).g, f = SPECK(vec2(2.2, 0.6)).g; bump = (r * 0.8 + f * 0.2) * 0.05; k = 0.42 + 1.0 * r + 0.16 * f; }
    else if (kind < 2.5) {
      float a = SPECK(vec2(0.13)).g, c = SPECK(vec2(0.55)).g; near = smoothstep(0.5, 0.09, dot1); bump = a * 0.14 + c * 0.035;
      k = (0.55 + 0.62 * a + 0.26 * c) * (1.0 - 0.34 * smoothstep(0.022, 0.0, abs(SPECK(vec2(0.07)).r - 0.5)));
    } else if (kind < 4.5) {
      if (kind > 3.5) { q = q.yx; gx = gx.yx; gy = gy.yx; }
      float row = floor(q.y / 0.21), f = fract(q.y / 0.21), h = rnd(vec2(row, 3.0)), edge = smoothstep(0.0, 0.1, f) * smoothstep(1.0, 0.9, f); q.x += h * 9.0;
      float g = SPECK(vec2(0.11, 1.5)).g; bump = edge * 0.014 + g * 0.007; k = (0.84 + 0.26 * h) * (0.72 + 0.52 * g) * (0.45 + 0.55 * edge);
    } else if (kind < 5.5) {
      vec2 c = vec2(q.x / 0.27, q.y / 0.36), f = fract(c); float wave = sin(f.x * 3.14159);
      bump = wave * 0.035 + (1.0 - f.y) * 0.03; k = (0.8 + 0.32 * rnd(floor(c))) * (0.68 + 0.42 * wave) * (1.0 - 0.45 * smoothstep(0.82, 1.0, f.y));
    } else if (kind < 6.5) { float a = SPECK(vec2(0.09)).r, c = SPECK(vec2(0.8)).g; bump = c * 0.005; k = (0.86 + 0.2 * a + 0.08 * c) * mix(0.74, 1.0, smoothstep(0.15, 1.2, q.y + a * 0.7)); near = max(near, 0.6); }
    else if (kind < 7.5) {
      float row = floor(q.y / 0.29); vec2 c = vec2(q.x / 0.52 + rnd(vec2(row, 1.0)) * 0.6 + row * 0.5, q.y / 0.29), f = fract(c), e = smoothstep(vec2(0.0), vec2(0.07, 0.12), f) * smoothstep(vec2(1.0), vec2(0.93, 0.88), f);
      float g = SPECK(vec2(0.6)).g; bump = e.x * e.y * 0.03 + g * 0.01; k = mix(0.62, 0.78 + 0.36 * rnd(floor(c)), e.x * e.y) * (0.82 + 0.34 * g);
    } else if (kind < 8.5) {
      float row = floor(q.y / 0.4); vec2 c = vec2(q.x / 0.17 + row * 0.37, q.y / 0.4), f = fract(c); float h = rnd(floor(c));
      bump = (1.0 - f.y) * 0.035 + smoothstep(0.0, 0.1, f.x) * 0.01; k = (0.68 + 0.52 * h) * (1.0 - 0.5 * smoothstep(0.76, 1.0, f.y + h * 0.1)) * (0.6 + 0.4 * smoothstep(0.0, 0.12, f.x) * smoothstep(1.0, 0.9, f.x));
    } else if (kind < 9.5) { float g = SPECK(vec2(0.22, 2.4)).g, f = SPECK(vec2(1.9, 0.5)).g; bump = g * 0.03; k = 0.55 + 0.66 * g + 0.26 * f; }
    else if (kind < 10.5) { float g = SPECK(vec2(0.2)).g; k = 0.34 + 1.1 * g; near = smoothstep(0.3, 0.06, dot1); }
    else {
      // Skała osadowa: poziome warstwy, w dół spływają ciemne zacieki.
      float w = SPECK(vec2(0.012)).r, a = SPECK(vec2(0.02, 0.11)).g, c = SPECK(vec2(0.12)).g, d = SPECK(vec2(0.06, 0.006)).g; near = smoothstep(1.6, 0.2, dot1);
      float band = texture2DGradEXT(uNoise, vec2(q.y * 0.021 + w * 0.05, 0.37), vec2(gx.y * 0.021, 0.0), vec2(gy.y * 0.021, 0.0)).g; bump = band * 0.5 + a * 0.3 + c * 0.1;
      k = (0.5 + 0.55 * band + 0.3 * a + 0.2 * c) * (0.76 + 0.44 * d);
    }
    near *= uGrain; bump *= near; return mix(1.0, k, near);
  }
  uniform float uNight; vec3 lit = vec3(0.0); float glassy = 0.0;
  /** Fasada: surf liczy kolumny okien i piętra. Z bliska widać ramy i szyby, z daleka zostaje ich średni kolor, a po zmroku część okien świeci. */
  void facade(inout vec3 c, vec2 q, float kind, vec2 gx, vec2 gy) {
    vec2 id = floor(q), f = q - id, aa = max(abs(gx) + abs(gy), vec2(0.0005)), size = kind < 12.5 ? vec2(0.2, 0.31) : kind < 13.5 ? vec2(0.4, 0.27) : vec2(0.475, 0.46), d = abs(f - 0.5);
    float a = rnd(id), b = rnd(id + 41.7), faint = smoothstep(0.3, 0.8, max(aa.x, aa.y)), fine = smoothstep(0.09, 0.025, aa.x);
    vec2 e = clamp((size - d) / aa + 0.5, 0.0, 1.0), o = clamp((size + vec2(0.055, 0.035) - d) / aa + 0.5, 0.0, 1.0);
    float win = mix(e.x * e.y, 4.0 * size.x * size.y, faint);
    if (kind < 12.5) {
      c *= 1.0 - 0.13 * fine * smoothstep(0.06, 0.0, abs(fract(f.y * 6.0) - 0.5)) ;
      c = mix(c, vec3(0.78, 0.75, 0.68), (o.x * o.y - e.x * e.y) * (1.0 - faint) * 0.8);
      win *= 1.0 - fine * max(smoothstep(0.022, 0.012, d.x), smoothstep(0.016, 0.008, abs(f.y - 0.62)));
    } else if (kind < 13.5) win *= 1.0 - fine * 0.8 * smoothstep(0.02, 0.01, d.x);
    vec3 glass = mix(vec3(0.03, 0.042, 0.055), uSkyTint * (0.34 + 0.22 * a), (kind > 13.5 ? 0.45 : 0.2) + 0.32 * f.y);
    if (kind < 12.5) glass = mix(glass, vec3(0.42, 0.38, 0.3), step(b, 0.34) * smoothstep(0.35, 0.6, f.y) * 0.7);
    glass *= 1.0 - 0.45 * smoothstep(size.y - 0.13, size.y, f.y - 0.5);
    // Na wystawie sklepowej stoją kolorowe rzeczy różnej wysokości.
    float item = 0.0; vec3 thing = vec3(0.0);
    if (kind > 14.5) {
      vec2 k = vec2(floor(f.x * 4.0) + id.x * 4.0, id.y + 9.0); float h = rnd(k), t = rnd(k + 5.3), u = abs(fract(f.x * 4.0) - 0.5) - 0.14 - 0.24 * t, top = f.y - 0.12 - 0.42 * h;
      item = smoothstep(0.03, 0.0, t > 0.5 ? max(u, top) : length(max(vec2(u, top + 0.1) * vec2(1.0, 1.6), 0.0)) - 0.08) * step(0.22, h) * (1.0 - faint);
      thing = mix(vec3(0.42, 0.25, 0.15), 0.5 + 0.42 * cos(6.283 * (t * 3.0 + vec3(0.0, 0.33, 0.67))), 0.5) * (0.55 + 0.5 * h); glass = mix(glass, thing * 0.3, item * 0.85);
    }
    c = mix(c, glass, win); glassy = win * (kind > 13.5 ? 1.0 : 0.5);
    if (uNight > 0.0) {
      float on = kind > 14.5 ? 1.0 : kind < 12.5 ? step(b, 0.42) : step(b, 0.2 + 0.55 * step(0.55, rnd(vec2(id.y, floor(id.x / 6.0)))));
      vec3 warm = a < 0.62 ? vec3(1.0, 0.56, 0.2) : a < 0.88 ? vec3(1.0, 0.74, 0.42) : vec3(0.5, 0.72, 1.0);
      lit = win * mix(on * warm, vec3(0.4, 0.26, 0.13), faint) * (0.42 + 0.5 * a) * uNight * (kind < 12.5 ? 1.0 : 0.8);
      if (kind > 14.5) lit = win * uNight * mix(warm * (0.3 + 0.62 * f.y), thing * mix(warm, vec3(1.0), 0.35) * 0.72, item) * (0.75 + 0.35 * a);
    }
  }`;

/**
 * Światło jak w plenerze: cienie chmur, mgła jaśniejsza w stronę słońca, liście prześwitują pod światło,
 * a lakier i kask łapią odblask. kind: model, drzewo (liście z wyciętymi brzegami), trawa, kolarz, zwierz, teren albo droga.
 */
function patch(material, kind) {
  const props = !['teren', 'droga'].includes(kind), tree = kind === 'drzewo', rich = tree || kind === 'model';
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, shared);
    let v = shader.vertexShader, f = shader.fragmentShader;
    v = v.replace('#include <common>', `#include <common>
      varying vec3 vToFrag; uniform float uTime;
      ${props ? 'attribute vec4 extra; varying vec2 vMat; uniform float uCold, uNight;' : ''}${rich ? 'attribute vec3 surf; varying vec3 vSurf;' : ''}${kind === 'kolarz' ? 'attribute vec4 iSkin; attribute vec3 iAcc; varying vec3 vDot;' : ''}${kind === 'zwierz' ? 'attribute vec4 iMove;' : ''}${kind === 'teren' ? 'attribute float farm; varying float vFarm;' : ''}${kind === 'droga' ? 'attribute float pave; varying float vPave;' : ''}`);
    v = v.replace('#include <fog_vertex>', `#include <fog_vertex>
      ${rich ? `vSurf = surf;
      #ifdef USE_INSTANCING
        if (surf.z < 11.5) vSurf.xy *= length(instanceMatrix[0].xyz); // faktura ma stałą wielkość także na dużych egzemplarzach
        else if (surf.z < 19.0) vSurf.xy += floor(fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * vec2(43758.5, 9341.7)) * 64.0); // w każdym domu świecą inne okna
      #endif` : ''}${kind === 'teren' ? 'vFarm = farm;' : ''}${kind === 'droga' ? 'vPave = pave;' : ''}
      vToFrag = (vec4(mvPosition.xyz, 0.0) * viewMatrix).xyz;`);
    f = f.replace('#include <common>', `#include <common>
      varying vec3 vToFrag; uniform vec3 uSunDir, uSunFog, uSkyTint; uniform sampler2D uNoise; uniform float uTime, uCloud, uWet;
      ${props ? 'varying vec2 vMat;' : ''}${kind === 'kolarz' ? `varying vec3 vDot; ${DAWN}` : ''}${kind === 'teren' ? 'varying float vFarm; uniform vec3 uCrop[4];' : ''}
      ${kind === 'droga' ? 'varying float vPave; uniform sampler2D uPave; uniform float uRain; float puddle = 0.0;' : ''}
      ${rich ? SURFACE : ''}${tree ? 'uniform sampler2D uLeaf;' : ''}
      #define WRAP ${props ? '(max(-vMat.y, 0.0) * 0.5)' : '0.0'}
      ${GRADE}`);
    f = f.replace('#include <lights_lambert_pars_fragment>', SOFT_LIGHT);
    f = f.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      float sunny = 1.0 - uCloud * smoothstep(0.47, 0.6, texture2D(uNoise, (vToFrag.xz + cameraPosition.xz) / 1100.0 + uTime * vec2(0.0034, 0.0013)).r);
      reflectedLight.directDiffuse *= sunny;
      vec3 shine = vec3(0.0), seen = normalize(vViewPosition);
      float rim = 1.0 - max(dot(normal, seen), 0.0);
      ${props ? `
      float gloss = max(vMat.y, 0.0)${rich ? ' + glassy' : ''}, leaf = max(-vMat.y, 0.0), through = max(dot(normalize(vToFrag), uSunDir), 0.0);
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
    if (rich) {
      f = f.replace('#include <color_fragment>', `#include <color_fragment>
        vec2 gx = dFdx(vSurf.xy), gy = dFdy(vSurf.xy); dot1 = max(length(gx), length(gy));
        ${tree ? `vec4 leafy = texture2D(uLeaf, vSurf.xy); float cover = vSurf.z > 19.5 ? clamp((leafy.a - 0.44) / max(fwidth(leafy.a), 0.002) + 0.5, 0.0, 1.0) : 1.0;
        if (cover < 0.12) discard;
        diffuseColor.a = cover; if (vSurf.z > 19.5) diffuseColor.rgb *= leafy.rgb * 2.0;` : ''}
        if (vSurf.z > 11.5 && vSurf.z < 19.0) facade(diffuseColor.rgb, vSurf.xy, vSurf.z, gx, gy);
        else if (vSurf.z > 0.5 && vSurf.z < 19.0 && uGrain > 0.0) diffuseColor.rgb *= surface(vSurf.xy, vSurf.z, gx, gy);`);
      f = f.replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
        if (vSurf.z > 0.5 && vSurf.z < 11.5) {
          vec2 dH = clamp(vec2(dFdx(bump), dFdy(bump)), -dot1 * 0.7, dot1 * 0.7);
          vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1);
          normal = normalize(abs(det) * normal - sign(det) * (dH.x * r1 + dH.y * r2));
        }`);
    }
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
        if (vPave < -0.01) { // słynny podjazd: im stromiej, tym ciemniejsza czerwień
          float k = -vPave; vec3 hue = k < 0.5 ? mix(vec3(1.0, 0.5, 0.16), vec3(0.8, 0.1, 0.04), k * 2.0) : mix(vec3(0.8, 0.1, 0.04), vec3(0.24, 0.02, 0.2), k * 2.0 - 1.0);
          way = mix(way, hue * (0.2 + 1.7 * dot(way, vec3(0.333))), 0.62 * smoothstep(0.0, 0.2, k));
        }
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
    // Koszulka górala w grochy. Rzędy są przesunięte o pół kropki.
    if (kind === 'kolarz') f = f.replace('#include <color_fragment>', `#include <color_fragment>
        if (vDot.z < -0.5) diffuseColor.rgb = dawn(vDot.xy);
        if (vDot.z > 0.6) { vec2 g = vDot.xy; g.x += 0.5 * mod(floor(g.y), 2.0); float r = length(fract(g) - 0.5), w = clamp(fwidth(g.y) * 1.2, 0.02, 0.3); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.68, 0.02, 0.045) * max(diffuseColor.r, 0.35), smoothstep(0.31 + w, 0.31 - w, r) * (1.0 - 0.6 * smoothstep(0.25, 0.9, fwidth(g.y)))); }`);
    if (props) {
      v = v.replace('#include <color_vertex>', `
        vColor = vec4(color.rgb, 1.0);
        #ifdef USE_INSTANCING_COLOR
          vec3 tone = mix(vec3(1.0), instanceColor.rgb, extra.x);
          ${TONES[rich ? 'model' : kind] ? `if (extra.x > 1.5) { ${TONES[rich ? 'model' : kind]} }` : ''}
          vColor.rgb *= tone;
          ${kind === 'kolarz' ? `float girth = length(position.xz), turns = girth > 0.075 ? 10.0 : 4.0;
          vDot = vec3(atan(position.z, position.x) * turns / 6.28318, position.y * 11.0, abs(iSkin.w - 4.0) < 0.5 && ((extra.x > 0.5 && extra.x < 1.5) || (extra.x > 4.5 && extra.x < 8.5)) ? 1.0 : 0.0);
          if (extra.x > 10.5) vDot = vec3(extra.x > 11.5 ? vec2(0.0) : position.xy, -1.0);` : ''}
          ${rich ? 'if (uCold > 0.5 && surf.z > 1.5 && surf.z < 2.5) vColor.rgb = mix(vColor.rgb, vec3(0.86, 0.91, 1.0), smoothstep(0.45, 0.75, normal.y)); // śnieg na głazach' : ''}
        #endif
        vMat = vec2(extra.y > 13.5 && extra.y < 25.0 ? 0.0 : extra.z < 0.0 ? -extra.z * uNight : extra.z, extra.w); // ujemne świecenie włącza się po zmroku`);
      // Głowa i nogi zwierząt obracają się wokół stawu. Jego położenie jest zapisane w miejscu świecenia.
      v = v.replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        float bend = 0.0; vec2 pivot = vec2(floor(extra.z) * 0.05 - 2.0, fract(extra.z) * 4.0);
        #ifdef USE_INSTANCING
          float phase = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.23;
          ${kind === 'zwierz' ? `float legs = iMove.x + (extra.y > 20.5 ? 3.1416 : 0.0);
          if (extra.y > 13.5 && extra.y < 15.0) bend = -(extra.y - 14.0) * iMove.z; else if (extra.y > 19.5 && extra.y < 25.0) bend = sin(legs) * iMove.y;`
          : rich ? 'if (extra.y > 13.5 && extra.y < 15.0) bend = -(extra.y - 14.0) * (smoothstep(-0.1, 0.35, sin(uTime * 0.32 + phase * 5.0)) * 1.75 + 0.05 * sin(uTime * 5.0 + phase));' : ''}
        #endif
        objectNormal.xy = mat2(cos(bend), sin(bend), -sin(bend), cos(bend)) * objectNormal.xy;`);
      v = v.replace('#include <begin_vertex>', `#include <begin_vertex>
        ${kind === 'kolarz' ? 'if (extra.x > 3.5 && extra.x < 4.5) transformed += objectNormal * iSkin.w * iSkin.w * min(1.0, extra.x * 2.0 - 7.0) * 0.005; // broda ma grubość' : ''}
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
      f = f.replace('#include <emissivemap_fragment>', `${kind === 'trawa' ? 'normal = normalize(vNormal);' : ''} totalEmissiveRadiance += ${kind === 'kolarz' ? '(vDot.z < -0.5 ? diffuseColor.rgb : vColor.rgb)' : 'vColor.rgb'} * vMat.x${rich ? ' + lit' : ''};`);
    }
    shader.vertexShader = v; shader.fragmentShader = f;
  };
  material.customProgramCacheKey = () => kind;
  return material;
}

/** kind: model (ozdoby i kibice), kolarz (własne kolory skóry i dodatków) albo zwierz (ruch nóg, głowy i skrzydeł). */
export const propMaterial = (options, kind = 'model') => patch(new THREE.MeshLambertMaterial({ vertexColors: true, ...options }), kind);
/** Drzewa z bliska: brzegi liści wygładza sprzętowe próbkowanie, a przezroczystość obrazu zostaje nietknięta. */
export const treeMaterial = () => patch(new THREE.MeshLambertMaterial({ vertexColors: true, alphaToCoverage: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }), 'drzewo');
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

/**
 * Kępki liści w czterech polach po ćwiartce tekstury: 0 duże liście, 1 igły sosny, 2 gałąź świerka, 3 drobne liście.
 * Kolor to jasność (połowa skali nic nie zmienia), kanał alfa to kształt. Wiersz 0 leży u nasady kępki.
 */
export function leafTexture() {
  const S = 512, H = S / 2, r = rng(515), tone = canvas(S, S), mask = canvas(S, S), a = tone.getContext('2d'), b = mask.getContext('2d');
  a.fillStyle = '#808080'; a.fillRect(0, 0, S, S); b.fillStyle = '#000'; b.fillRect(0, 0, S, S);
  const both = fn => { fn(a, true); fn(b, false); }, grey = (v, warm = 0) => `rgb(${Math.round(v + warm)},${Math.round(v + warm * 0.4)},${Math.round(v - warm)})`;
  const cell = (n, corners, draw) => { for (const g of [a, b]) { g.save(); g.translate((n % 2) * H, Math.floor(n / 2) * H); g.beginPath(); corners.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x * H, y * H)); g.closePath(); g.clip(); } draw(); a.restore(); b.restore(); };
  const leaf = (x, y, turn, L, W, v, warm) => both((g, color) => {
    g.save(); g.translate(x, y); g.rotate(turn);
    const shape = (k0, k1) => { g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(L * 0.25, W * k0, L * 0.7, W * k0 * 0.8, L, 0); g.bezierCurveTo(L * 0.7, W * k1 * 0.8, L * 0.25, W * k1, 0, 0); g.fill(); };
    if (!color) { g.fillStyle = '#fff'; shape(0.62, -0.62); }
    else {
      g.fillStyle = 'rgba(30,34,30,.5)'; g.save(); g.translate(2.5, -3.5); shape(0.64, -0.64); g.restore();
      const q = g.createLinearGradient(0, 0, L, 0); q.addColorStop(0, grey(v * 0.72, warm)); q.addColorStop(1, grey(v * 1.12, warm)); g.fillStyle = q; shape(0.62, -0.62);
      g.fillStyle = 'rgba(20,24,20,.2)'; shape(0.62, 0.04);
      g.strokeStyle = 'rgba(235,240,215,.36)'; g.lineWidth = Math.max(1, L / 36); g.beginPath(); g.moveTo(0, 0); g.lineTo(L * 0.94, 0); g.stroke();
    }
    g.restore();
  });
  const TRI = [[0.03, 0.03], [0.97, 0.03], [0.5, 0.97]], inside = (x, y) => y > 0.045 && Math.abs(x - 0.5) < (0.955 - y) * 0.5;
  const cluster = (count, L0, wide) => () => {
    for (let i = 0; i < count; i++) {
      // Od ciemnych liści pod spodem do jasnych na wierzchu.
      const t = i / count, y = 0.1 + 0.74 * r() ** 1.25, half = (0.97 - y) * 0.5 * 0.86, x = 0.5 + (r() * 2 - 1) * half, L = L0 * H * r.range(0.8, 1.15), out = Math.atan2(y - 0.3, x - 0.5) + r.range(-0.8, 0.8);
      // Liść, który wystawałby za kępkę, przesuwa się do środka, więc żaden nie ma uciętego brzegu.
      const c = Math.cos(out) * L / H, s = Math.sin(out) * L / H, w = wide * 0.5, fits = (X, Y) => [[-0.55, 0], [0.45, 0], [0, w], [0, -w]].every(([u, v]) => inside(X + c * u - s * v, Y + s * u + c * v));
      let X = x, Y = y; for (let k = 0; k < 30 && !fits(X, Y); k++) { X = lerpN(X, 0.5, 0.08); Y = lerpN(Y, 0.36, 0.08); }
      leaf((X - c * 0.55) * H, (Y - s * 0.55) * H, out, L, L * wide, 74 + 74 * t + r.range(-10, 14), r.range(-4, 12));
    }
  };
  cell(0, TRI, cluster(38, 0.3, 0.54)); cell(3, TRI, cluster(92, 0.185, 0.6));
  const needles = (x, y, turn, L, n, spread, v, w, keep = () => true) => {
    const list = Array.from({ length: n }, () => { const q = turn + r.range(-spread, spread), l = L * r.range(0.65, 1.05); return [x + Math.cos(q) * l, y + Math.sin(q) * l, v + r.range(-26, 26)]; }).filter(([a, b]) => keep(a / H, b / H));
    both((g, color) => { g.lineWidth = w; g.lineCap = 'round'; for (const [a, b, k] of list) { g.strokeStyle = color ? grey(k, 4) : '#fff'; g.beginPath(); g.moveTo(x, y); g.lineTo(a, b); g.stroke(); } });
  };
  cell(1, TRI, () => { for (let i = 0; i < 46; i++) { const t = i / 46, y = 0.08 + 0.72 * r() ** 1.2, x = 0.5 + (r() * 2 - 1) * (0.97 - y) * 0.42; needles(x * H, y * H, Math.atan2(y - 0.3, x - 0.5), H * 0.16, 17, 1.3, 78 + 68 * t, 3.2, inside); } });
  // Gałąź świerka: wierzchołek kępki u góry piętra, frędzle z igieł na dole. Trzy zachodzące na siebie rzędy.
  cell(2, [[0.5, 0], [1, 1], [0, 1]], () => {
    both((g, color) => { g.fillStyle = color ? grey(88) : '#fff'; g.fillRect(0, 0, H, H * 0.8); });
    for (const [row, y0, y1, n] of [[0, 0, 0.44, 9], [1, 0.26, 0.72, 15], [2, 0.5, 0.98, 21]]) for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n - 0.5 + r.range(-0.02, 0.02), end = y1 * r.range(0.86, 1), x0 = 0.5 + u * y0, x1 = 0.5 + u * end, steps = 9;
      for (let k = 0; k < steps; k++) { const t = k / (steps - 1), x = lerpN(x0, x1, t), y = lerpN(y0, end, t), dir = Math.atan2(end - y0, x1 - x0); for (const s of [-1, 1]) needles(x * H, y * H, dir + s * 0.62, H * 0.075, 3, 0.2, 70 + 70 * t + row * 5, 3.4); }
      both((g, color) => { g.strokeStyle = color ? grey(70, 14) : '#fff'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(x0 * H, y0 * H); g.lineTo(x1 * H, end * H); g.stroke(); });
    }
  });
  const A = a.getImageData(0, 0, S, S).data, B = b.getImageData(0, 0, S, S).data;
  for (let i = 0; i < A.length; i += 4) A[i + 3] = B[i];
  const t = new THREE.DataTexture(new Uint8Array(A.buffer), S, S);
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}
const lerpN = (p, q, t) => p + (q - p) * t;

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
  if (look.city) g.fillRect(0, 0, W, H);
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
  } else if (!look.city) {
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
    const x0 = m * 0.62, x1 = m * 7.38, rows = 64, hh = H / rows, dark = look.night && !look.city, tone = dark ? [0x6a6e92, 0x5a5e84, 0x7a7ea6] : [0x9c9890, 0x8b8780, 0xaaa49a, 0x948a80];
    g.fillStyle = dark ? '#23253c' : '#5a544c'; g.fillRect(x0, 0, x1 - x0, H);
    for (let y = 0; y < rows; y++) for (let x = x0 + (y % 2 ? -5 : 5); x < x1 - 3;) {
      const w = r.range(15, 23), a = Math.max(x, x0) + 1.2, b = Math.min(x + w, x1) - 1.2, top = y * hh + 1.1; x += w;
      if (b - a < 4) continue;
      const q = g.createLinearGradient(0, top, 0, top + hh - 2.2), base = r.pick(tone), k = r.range(0.82, 1.14);
      q.addColorStop(0, css(base, k * 1.2)); q.addColorStop(0.55, css(base, k)); q.addColorStop(1, css(base, k * 0.7));
      g.fillStyle = q; g.beginPath(); g.roundRect(a, top, b - a, hh - 2.2, 3.6); g.fill();
    }
    for (const x of [x0 - 4, x1 - 5]) for (let y = 0; y < 16; y++) { g.fillStyle = css(dark ? 0x8a8eb4 : 0xc4beb2, r.range(0.85, 1.08)); g.fillRect(x, (y * H) / 16 + 1, 9, H / 16 - 2); }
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

/** Chodnik na 8 m szerokości i 12 m długości: granitowy krawężnik, a dalej płyty. slab: [szerokość, długość płyty w metrach, kolory]. */
export function walkTexture(look) {
  const W = 512, H = 768, r = rng(63), c = canvas(W, H), g = c.getContext('2d'), m = W / 8, [sw, sl, ...tones] = look.slab;
  g.fillStyle = css(tones[0], 0.62); g.fillRect(0, 0, W, H);
  const n = Math.round(12 / sl), hh = H / n;
  for (let y = 0; y < n; y++) for (let x = (y % 2 ? -0.5 : 0) * sw * m; x < W; x += sw * m) {
    g.fillStyle = css(r.pick(tones), r.range(0.9, 1.08)); g.fillRect(x + 0.8, y * hh + 0.8, sw * m - 1.6, hh - 1.6);
  }
  for (let i = 0; i < 9000; i++) { const v = r() < 0.55 ? 30 : 235; g.fillStyle = `rgba(${v},${v},${v},${r.range(0.03, 0.13)})`; g.fillRect(r() * W, r() * H, r.range(0.8, 2), r.range(0.8, 2)); }
  for (let i = 0; i < 14; i++) { const x = r() * W, y = r() * H, w = r.range(18, 60), q = g.createRadialGradient(x, y, 0, x, y, w); q.addColorStop(0, 'rgba(40,38,36,.13)'); q.addColorStop(1, 'rgba(40,38,36,0)'); g.fillStyle = q; g.fillRect(x - w, y - w, w * 2, w * 2); }
  for (let y = 0; y < 12; y++) { g.fillStyle = css(0xb9b4ab, r.range(0.9, 1.08)); g.fillRect(0, (y * H) / 12 + 1, m * 0.3, H / 12 - 2); }
  g.fillStyle = 'rgba(30,28,28,.45)'; g.fillRect(m * 0.3, 0, 2, H);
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
