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
  uSkyMap: { value: null },                         // gotowe chmury
  uCloud: { value: 0.4 },                           // siła cieni chmur
  uWet: { value: 0.25 },                            // połysk drogi
  uRain: { value: 0 },                              // ile wody stoi w kałużach
  uDamp: { value: 0 },                              // jak mokra jest cała nawierzchnia i ziemia
  uDrops: { value: 0 },                             // jak mocno teraz pada: kręgi na wodzie
  uSnow: { value: new THREE.Vector2() },            // śnieg na jezdni: ile leży i jak mocno przewiewa go wiatr
  uMist: { value: new THREE.Vector3(0, 0, 0.2) },   // mgła przy ziemi: siła, poziom drogi, 1 / grubość warstwy
  uPave: { value: null },                           // druga nawierzchnia: bruk, szuter albo ubity śnieg
  uFine: { value: 0 },                              // relief ziemi i drogi z bliska, tylko na najwyższym poziomie
  uGrain: { value: 1 },                             // faktury modeli z bliska: kora, deski, dachówki, kamień
  uLeaf: { value: null },                           // kępki liści i gałązek z wyciętymi brzegami
  uRes: { value: new THREE.Vector2(1, 1) },
  uCold: { value: 0 },                              // zima: długie rękawy, nogawki i czapki
  uNight: { value: 0 },                             // miasto po zmroku: ile okien, latarni i iluminacji świeci
  uGrade: { value: new THREE.Vector3(1.0, 0.24, 0.4) }, // nasycenie, kontrast, przyciemnione rogi
  uSigns: { value: null },                         // atlas szyldów, plakatów i tablic (ulice.js)
  uPlot: { value: null },                          // nawierzchnie prawdziwych miejsc: trawa, asfalt, płyty, bruk, żwir, farba
  uStreet: { value: Array.from({ length: 16 }, () => new THREE.Vector4()) }, // rodzaje ulic w mieście: pasy, tory, drogi rowerowe
  uCrop: { value: [0, 0, 0, 0].map(() => new THREE.Color()) }, // kolory pól uprawnych
};

/** Kałuże: najpierw stają w najniższych miejscach, potem się rozlewają. Kręgi rysują spadające krople, a w wodzie odbijają się chmury. */
const POOLS = `
  uniform float uRain, uDamp, uDrops; float puddle = 0.0;
  float pool(vec2 g) { float lo = mix(0.7, 0.55, uRain); return min(1.0, uRain * 4.0) * smoothstep(lo, lo + 0.08, texture2D(uNoise, g * vec2(0.031, 0.044)).r + (texture2D(uNoise, g * 0.21).g - 0.5) * 0.1); }
  float ring(vec2 p, float speed) {
    vec2 c = mod(floor(p), 61.0); float h = fract(sin(dot(c, vec2(12.9898, 78.233))) * 43758.5), k = fract(uTime * speed + h), d = length(fract(p) - 0.5 - (vec2(fract(h * 17.3), fract(h * 41.7)) - 0.5) * 0.5) - k * 0.3;
    return step(h, uDrops) * smoothstep(0.05, 0.0, abs(d)) * (1.0 - k) * (1.0 - k);
  }
  vec3 mirror(vec3 ray, vec2 g, float wide, float far) {
    vec2 u = ray.xz / (abs(ray.y) + 0.16); vec3 sky = uSkyTint * mix(0.8, 1.3, smoothstep(0.42, 0.6, texture2D(uNoise, (u + uTime * vec2(0.014, 0.004)) * 0.075).r));
    float near = uDrops > 0.0 ? smoothstep(24.0, 8.0, far) : 0.0, rings = near > 0.0 ? (ring(g * 2.3, 1.3) + ring(g * 3.7 + 9.4, 1.7)) * near : 0.0;
    return sky * (puddle * (0.1 + 0.66 * wide) + rings * (0.05 + 0.3 * puddle));
  }`;

/** Barwy zorzy, które powoli płyną: rower specjalny i jego smuga na drodze. */
export const DAWN = `
  vec3 dawn(vec2 p) {
    float u = p.x * 1.5 + p.y * 0.8, a = 0.5 + 0.5 * sin(6.2832 * u - uTime * 1.5 + 1.2 * sin(p.y * 8.0 + uTime * 0.7)), b = 0.5 + 0.5 * sin(3.9 * u + uTime * 0.9 + 2.0);
    return mix(mix(vec3(0.02, 0.78, 0.36), vec3(0.03, 0.36, 0.98), a), vec3(0.33, 0.06, 0.92), b * b) * (0.45 + 0.75 * smoothstep(0.1, 1.0, a * 0.6 + b * 0.6));
  }`;
/** Końcowa obróbka barw, ta sama dla nieba, ziemi i modeli: kontrast, nasycenie, chłodniejsze cienie i cieplejsze światła. */
export const GRADE = `
  uniform vec2 uRes; uniform vec3 uGrade;
  vec3 grade(vec3 c) {
    c = clamp(c, 0.0, 1.0);
    c = mix(c, c * c * (3.0 - 2.0 * c), uGrade.y); float l = dot(c, vec3(0.3, 0.59, 0.11));
    c = max(mix(vec3(l), c, uGrade.x), 0.0) * mix(vec3(0.94, 0.985, 1.08), vec3(1.025, 1.0, 0.965), l);
    vec2 q = gl_FragCoord.xy / uRes - 0.5;
    return c * (1.0 - dot(q, q) * uGrade.z);
  }`;
export const gradeUniforms = { uRes: shared.uRes, uGrade: shared.uGrade };

const SOFT_LIGHT = THREE.ShaderChunk.lights_lambert_pars_fragment.replace(
  'saturate( dot( geometryNormal, directLight.direction ) )',
  'saturate( dot( geometryNormal, directLight.direction ) * ( 1.0 - WRAP ) + WRAP )');

/**
 * Barwienie powyżej 1,5 to numer części ubioru albo ciała, więc każdy w tłumie i w peletonie wygląda inaczej.
 * Kolarz: 2 skóra, 3 dodatki (na głowie włosy), 4 zarost, 5–8 pola wzoru koszulki, 9 ręce, 10 nogi, 11 lakier zorzy, 12 świecący pierścień na kole, 13 tęczówka, 14 powieka.
 * Głowa ma w iSkin.w numer koloru oczu, a w ułamku gęstość zarostu (0,9 to pełna broda).
 * Kibic: 2 skóra, 3 włosy, 4 spodnie, 5 przedramiona, 6 łydki; kolory losuje się z miejsca, w którym stoi. 7 to dach domu, 8 dach chaty.
 */
const TONES = {
  kolarz: `if (extra.x > 13.5) tone = iSkin.rgb; else if (extra.x > 12.5) tone = iSkin.w > 1.99 ? vec3(0.11, 0.2, 0.075) : iSkin.w > 0.99 ? vec3(0.095, 0.23, 0.42) : vec3(0.15, 0.06, 0.022);
    else if (extra.x > 10.5) tone = instanceColor.rgb; else if (extra.x < 2.5) tone = iSkin.rgb; else if (extra.x < 3.5) tone = iAcc; else if (extra.x < 4.5) tone = mix(iSkin.rgb, iAcc * (0.72 + 0.56 * fract(sin(dot(position.yz, vec2(1291.7, 7823.3))) * 437.585)), fract(iSkin.w) * 1.111 * min(1.0, extra.x * 2.0 - 7.0)); // ułamek numeru to gęstość zarostu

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
export const GRAIN = { brzoza: 0.7, kora: 1, skala: 2, deski: 3, pion: 4, dachowka: 5, tynk: 6, mur: 7, gont: 8, siano: 9, gaszcz: 10, cegielka: 10.7, warstwy: 11, okna: 12, gladka: 12.3, biuro: 13, szklo: 14, witryna: 15, lisc: 20, cegla: 21, ciosy: 22, szyld: 23, plakat: 24, napis: 25, nazwa: 26 };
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
    else if (kind < 10.9) {
      // Cegły w wiązaniu, z jaśniejszą spoiną.
      float row = floor(q.y / 0.083); vec2 c = vec2(q.x / 0.26 + row * 0.5, q.y / 0.083), f = fract(c), e = smoothstep(vec2(0.0), vec2(0.05, 0.16), f) * smoothstep(vec2(1.0), vec2(0.95, 0.84), f); near = smoothstep(0.06, 0.015, dot1);
      bump = e.x * e.y * 0.008; k = mix(1.4, 0.7 + 0.54 * rnd(floor(c)), e.x * e.y) * (0.88 + 0.24 * SPECK(vec2(0.07)).g);
    } else {
      // Skała osadowa: poziome warstwy, w dół spływają ciemne zacieki.
      float w = SPECK(vec2(0.012)).r, a = SPECK(vec2(0.02, 0.11)).g, c = SPECK(vec2(0.12)).g, d = SPECK(vec2(0.06, 0.006)).g; near = smoothstep(1.6, 0.2, dot1);
      float band = texture2DGradEXT(uNoise, vec2(q.y * 0.021 + w * 0.05, 0.37), vec2(gx.y * 0.021, 0.0), vec2(gy.y * 0.021, 0.0)).g; bump = band * 0.5 + a * 0.3 + c * 0.1;
      k = (0.5 + 0.55 * band + 0.3 * a + 0.2 * c) * (0.76 + 0.44 * d);
    }
    near *= uGrain; bump *= near; return mix(1.0, k, near);
  }
  uniform float uNight; vec3 lit = vec3(0.0); float glassy = 0.0;
  /** Fasada: surf liczy kolumny okien i piętra. Z bliska widać cegły, ramy, parapety i zasłony, z daleka zostaje ich średni kolor, a po zmroku część okien świeci. */
  void facade(inout vec3 c, vec2 q, float kind, vec2 gx, vec2 gy) {
    bool plain = kind > 12.1 && kind < 12.5, home = kind < 12.5 || kind > 20.5, office = kind > 12.5 && kind < 13.5, shop = kind > 14.5 && kind < 15.5;
    vec2 id = floor(q), f = q - id, aa = max(abs(gx) + abs(gy), vec2(0.0005)), size = plain ? vec2(0.2, 0.245) : home ? vec2(0.2, 0.31) : office ? vec2(0.4, 0.27) : vec2(0.475, 0.46), d = abs(f - 0.5);
    float a = rnd(id), b = rnd(id + 41.7), e2 = rnd(id + 7.7), faint = smoothstep(0.3, 0.8, max(aa.x, aa.y)), fine = smoothstep(0.09, 0.025, aa.x), under = 0.5 - size.y - f.y, dx = f.x - 0.5;
    vec2 e = clamp((size - d) / aa + 0.5, 0.0, 1.0), o = clamp((size + vec2(0.055, 0.035) - d) / aa + 0.5, 0.0, 1.0);
    float win = mix(e.x * e.y, 4.0 * size.x * size.y, faint);
    if (home) {
      // Mur: tynk w pasach, cegły w wiązaniu albo kamienne ciosy.
      if (kind > 20.5) {
        vec2 grid = kind < 21.5 ? vec2(11.0, 38.0) : vec2(2.5, 6.0), k = q * grid; float row = floor(k.y); k.x += 0.5 * mod(row, 2.0);
        vec2 g = abs(fract(k) - 0.5), w = aa * grid, edge = clamp((g - 0.5 + (kind < 21.5 ? vec2(0.05, 0.11) : vec2(0.018, 0.03))) / w + 0.5, 0.0, 1.0); float near = smoothstep(0.9, 0.3, w.y), tone = rnd(vec2(floor(k.x), row));
        c *= mix(1.0, kind < 21.5 ? 0.76 + 0.42 * tone : 0.93 + 0.12 * tone, near); c = mix(c, kind < 21.5 ? c * 0.6 + 0.13 : c * 0.66, max(edge.x, edge.y) * near);
      } else if (plain) c *= 0.97 + 0.07 * fine * texture2DGradEXT(uNoise, q * vec2(2.1, 2.3), gx * 2.1, gy * 2.3).g; // tynk zacierany, bez pasów
      else c *= 1.0 - 0.11 * fine * smoothstep(0.06, 0.0, abs(fract(f.y * 6.0) - 0.5));
      c *= 0.93 + 0.1 * texture2DGradEXT(uNoise, q * vec2(0.11, 0.05), gx * 0.11, gy * 0.05).r;
      float wide = clamp((size.x + 0.075 - d.x) / aa.x + 0.5, 0.0, 1.0) * (1.0 - faint);
      c *= 1.0 - 0.34 * wide * smoothstep(0.035, 0.045, under) * smoothstep(0.1, 0.05, under); // cień pod parapetem
      c = mix(c, vec3(0.78, 0.75, 0.68), (o.x * o.y - e.x * e.y) * (1.0 - faint) * 0.8);
      c = mix(c, vec3(0.84, 0.81, 0.74), wide * clamp((0.022 - abs(under - 0.022)) / aa.y + 0.5, 0.0, 1.0));
      float bar = fine * max(smoothstep(0.022, 0.012, d.x), smoothstep(0.016, 0.008, abs(f.y - 0.62))); if (plain) c = mix(c, vec3(0.78, 0.77, 0.73), bar * e.x * e.y); win *= 1.0 - bar;
    } else if (office) {
      c *= 1.0 - 0.12 * fine * max(smoothstep(0.03, 0.0, abs(fract(f.y * 8.0) - 0.5)), smoothstep(0.03, 0.0, abs(fract(f.x * 5.0) - 0.5)));
      win *= 1.0 - fine * 0.8 * smoothstep(0.02, 0.01, d.x);
    }
    if (home && e2 > 0.86) { // skrzynka z kwiatami
      float bed = step(d.x, size.x + 0.02) * smoothstep(0.075, 0.06, abs(under + 0.02)) * (1.0 - faint), leaf = rnd(floor(q * vec2(44.0, 60.0)));
      c = mix(c, mix(vec3(0.07, 0.2, 0.04), a < 0.5 ? vec3(0.62, 0.05, 0.07) : vec3(0.75, 0.25, 0.42), step(0.62, leaf) * fine) * (0.7 + 0.5 * leaf), bed); win *= 1.0 - bed;
    }
    if (win <= 0.0) return; // sam mur: szyby, zasłony i światła nie trzeba liczyć
    vec3 glass = mix(vec3(0.03, 0.042, 0.055), uSkyTint * (0.34 + 0.22 * a), (home || office ? 0.2 : 0.45) + 0.32 * f.y);
    if (home) {
      vec3 cloth = mix(vec3(0.46, 0.42, 0.34), vec3(0.5, 0.47, 0.43), a);
      glass = mix(glass, cloth, step(b, 0.3) * smoothstep(0.35, 0.6, f.y) * 0.7);
      glass = mix(glass, cloth * 0.9, step(e2, 0.55) * smoothstep(0.52, 0.66, d.x / size.x) * (0.75 + 0.25 * sin(d.x * 160.0)) * (1.0 - faint) * 0.75);
    } else if (office) glass = mix(glass, vec3(0.5, 0.5, 0.47) * (0.82 + 0.18 * step(0.5, fract(f.y * 26.0))), step(0.77 - 0.5 * e2 * e2, f.y) * 0.6 * (1.0 - faint));
    else if (!shop) glass *= mix(1.0, 0.5 + 0.2 * b, smoothstep(0.24, 0.21, f.y) * (1.0 - faint)) * (0.86 + 0.28 * e2);
    glass *= 1.0 - 0.45 * smoothstep(size.y - 0.13, size.y, f.y - 0.5); glass *= 1.0 - 0.4 * smoothstep(size.x - 0.05, size.x, dx) * (1.0 - faint); // okno siedzi w grubym murze
    // Sklep: regały z towarem w głębi, lampy pod sufitem i odbicie nieba w szybie.
    float item = 0.0, ceil2 = 0.0; vec3 thing = vec3(0.0), room = vec3(0.0);
    if (shop) {
      vec2 g = vec2(f.x * 6.0, (f.y - 0.06) * 4.2), k = vec2(floor(g.x) + id.x * 6.0, floor(g.y)); float h = rnd(k + 3.1), t = rnd(k + 5.3), inside = 1.0 - faint;
      item = smoothstep(0.06, 0.0, max(abs(fract(g.x) - 0.5) - 0.2 - 0.22 * t, fract(g.y) - 0.24 - 0.5 * h)) * step(0.2, h) * step(0.0, g.y) * step(g.y, 3.0) * inside;
      float shelf = smoothstep(0.1, 0.05, fract(g.y)) * step(0.0, g.y) * step(g.y, 3.2) * inside, warm = 0.6 + 0.5 * rnd(vec2(id.x * 0.37, 2.0));
      thing = mix(vec3(0.5, 0.42, 0.33), 0.5 + 0.4 * cos(6.283 * (t * 2.7 + vec3(0.0, 0.33, 0.67))), 0.55) * (0.5 + 0.5 * h);
      ceil2 = smoothstep(0.3, 0.2, abs(fract(f.x * 3.0) - 0.5)) * smoothstep(0.025, 0.012, abs(f.y - 0.88)) * inside;
      room = mix(vec3(0.11, 0.09, 0.07), vec3(0.46, 0.37, 0.25), f.y) * warm; room = mix(room, thing * 0.78, item); room = mix(room, vec3(0.13, 0.08, 0.05), shelf) + ceil2 * vec3(0.8, 0.7, 0.5);
      float streak = smoothstep(0.1, 0.0, abs(fract(f.x * 0.5 + f.y * 0.35 + a) - 0.5) - 0.12); glass = room + uSkyTint * (0.05 + 0.075 * f.y + 0.05 * streak);
    }
    c = mix(c, glass, win); glassy = win * (home || office ? 0.5 : shop ? 0.7 : 1.0);
    if (uNight > 0.0) {
      float on = shop ? 1.0 : home ? step(b, 0.42) : step(b, 0.2 + 0.55 * step(0.55, rnd(vec2(id.y, floor(id.x / 6.0)))));
      vec3 warm = a < 0.62 ? vec3(1.0, 0.56, 0.2) : a < 0.88 ? vec3(1.0, 0.74, 0.42) : vec3(0.5, 0.72, 1.0);
      lit = win * mix(on * warm, vec3(0.4, 0.26, 0.13), faint) * (0.42 + 0.5 * a) * uNight * (home ? 1.0 - 0.45 * step(e2, 0.55) * smoothstep(0.52, 0.66, d.x / size.x) : 0.8);
      if (shop) lit = win * uNight * (mix(warm * (0.26 + 0.5 * f.y), thing * mix(warm, vec3(1.0), 0.45) * 0.8, item) + ceil2 * 0.8) * (0.75 + 0.35 * a);
    }
  }`;

/**
 * Kora brzozy, namalowana na pniu: białe płaty, cienkie poziome kreski, ciemne blizny i spękany dół. Nic nie odstaje od pnia.
 * q: obrót wokół pnia (0-1) i wysokość nad ziemią w metrach. Każde drzewo dostaje inny kawałek kory, a numer kawałka siedzi w `kind`.
 */
const BIRCH = `
  float streak(vec2 q, float blur, float high, float n, vec4 size, float many) {
    float row = floor(q.y / high), x = q.x * n + rnd(vec2(row, 5.0)) * n, i = mod(floor(x), n);
    float a = rnd(vec2(i + 11.0, row)), b = rnd(vec2(i * 3.7 + 2.0, row + 9.0)), c = rnd(vec2(i * 1.9 + 7.0, row + 23.0)), w = mix(size.x, size.y, b * b);
    float dx = (fract(x) - 0.5 - (c - 0.5) * (1.0 - 2.0 * w)) / w, dy = (fract(q.y / high) - 0.5 - (b - 0.5) * 0.5) * high, thick = mix(size.z, size.w, c) * max(1.0 - dx * dx, 0.0);
    return step(a, many) * (clamp((dy + thick) / blur + 0.5, 0.0, 1.0) - clamp((dy - thick) / blur + 0.5, 0.0, 1.0));
  }
  void birch(inout vec3 c, vec2 q, float kind, vec2 gx, vec2 gy) {
    float high = q.y, blur = max(abs(gx.y) + abs(gy.y), 0.0005), id = floor((kind - 0.55) * 50.0), near = smoothstep(0.03, 0.008, blur) * uGrain; q += id * vec2(0.37, 3.17);
    float fleck = SPECK(vec2(1.0, 0.9)).g, patchy = SPECK(vec2(1.0, 0.45)).r, ragged = fleck - 0.5;
    float foot = smoothstep(0.75, 0.12, high + (patchy - 0.5) * 1.1), crack = smoothstep(0.62, 0.4, SPECK(vec2(3.0, 0.5)).g + (1.0 - foot) * 0.45);
    float scar = streak(q + vec2(0.04, 0.045) * ragged, blur, 0.4, 2.0, vec4(0.14, 0.4, 0.01, 0.034), 0.6), line = 0.0;
    if (near > 0.0) line = max(streak(q + vec2(0.0, 0.012) * ragged, blur, 0.061, 3.0, vec4(0.07, 0.42, 0.002, 0.0055), 0.62), streak(q + vec2(0.31, 0.03), blur, 0.113, 2.0, vec4(0.1, 0.34, 0.003, 0.008), 0.4)) * near;
    float ink = max(max(scar * 0.94, line * 0.72), crack * foot * 0.9);
    c *= 0.8 + 0.34 * patchy + 0.12 * ragged; c *= mix(vec3(1.0), vec3(0.96, 0.84, 0.72), smoothstep(0.5, 0.72, fleck * 0.5 + patchy * 0.5) * 0.6);
    c = mix(c, vec3(0.034, 0.029, 0.027), ink); bump = -(scar * 0.004 + line * 0.0015 + crack * foot * 0.012) * near;
  }`;

/** Oznakowanie ulic. vStreet: metry od osi i metry wzdłuż, vPlan: gdzie jest najbliższe skrzyżowanie i numer rodzaju ulicy. uStreet: dwa wektory na rodzaj, opisane w ulice.js. */
const STREET = `
  varying vec2 vStreet; flat varying vec2 vPlan; uniform vec4 uStreet[16];
  float band(float x, float h, float a) { return clamp((x + h) / a + 0.5, 0.0, 1.0) - clamp((x - h) / a + 0.5, 0.0, 1.0); }
  vec3 paint(vec3 way, vec2 ground) {
    float w = vStreet.x, s = vStreet.y, t = s - vPlan.x, far = abs(t), side = abs(w), aw = max(fwidth(w), 0.002), as = max(fwidth(s), 0.002); int kind = int(mod(vPlan.y + 0.5, 8.0));
    vec4 A = uStreet[kind * 2], B = uStreet[kind * 2 + 1]; float clear = step(10.4, far), white = 0.0, yellow = 0.0, worn = 0.62 + 0.62 * texture2D(uNoise, ground * 0.83).g, main = step(side, 3.8), clean = 1.0 - smoothstep(0.4, 0.6, vPave), brim = B.z > 0.5 && B.z < 1.5 ? 5.6 : 3.7;
    way *= abs(B.x);
    if (B.y > 0.5) way *= 1.0 - 0.3 * main * max(band(mod(s + 2.5, 5.0) - 2.5, 0.02, as), band(w, 0.02, aw)); // płyty betonowe
    float lid = length(vec2(side - 1.95, mod(s + 14.0 * step(0.0, w), 32.0) - 16.0)); // studzienki
    way *= 1.0 - main * clean * smoothstep(0.36, 0.33, lid) * (0.2 + 0.45 * smoothstep(0.045, 0.02, abs(lid - 0.32)) + 0.2 * step(0.5, fract(w * 9.0)) * smoothstep(0.05, 0.02, aw));
    if (A.w > 0.5) {
      float lane = side - 2.95, v = (mod(s + 12.0, A.w > 2.5 ? 8.0 : 24.0) - (A.w > 2.5 ? 4.0 : 12.0)) * sign(w), arrow = 0.0;
      for (int i = 0; i < 2; i++) arrow += band(v - float(i) * (A.w > 2.5 ? 0.9 : 0.5) + abs(lane) * 1.1, A.w > 2.5 ? 0.26 : 0.09, as + aw);
      arrow *= step(abs(lane), 0.4) * clear;
      if (A.w > 2.5) way = mix(way, vec3(0.05, 0.2, 0.5), arrow * 0.8 * clean * worn);
      else { way = mix(way, (A.w < 1.5 ? vec3(0.36, 0.085, 0.06) : vec3(0.07, 0.27, 0.13)) * (0.55 + 1.6 * way.g), band(lane, 0.62, aw) * 0.86 * clean * step(3.8, far)); white += band(lane + 0.66, 0.05, aw) * clear + arrow; }
    }
    if (A.z > 0.5) { // tor tramwajowy w bruku, na środku albo po lewej stronie
      float u = w + (A.z > 1.5 ? A.z : 0.0), off = abs(u), bed = main * step(off, 1.16); way = mix(way, texture2D(uPave, vec2(0.5 + u * 0.125, s / 12.0)).rgb * 0.92, bed * step(vPave, 0.5)); way = mix(way, vec3(0.27, 0.265, 0.25) * (0.7 + 1.2 * way.g), band(off - 1.2, 0.07, aw) * main);
      way = mix(way, vec3(0.03), band(off - 0.67, 0.035, aw)); way = mix(way, uSkyTint * 0.36 + 0.06, band(off - 0.735, 0.035, aw));
    }
    if (vPlan.y > 7.5) { way = mix(way, vec3(0.03), band(far - 0.67, 0.035, as)); way = mix(way, uSkyTint * 0.36 + 0.06, band(far - 0.735, 0.035, as)); } // tory z bocznej ulicy w poprzek
    if (A.x > 0.5) {
      float dash = band(mod(s, 7.5) - 3.75, 1.5, as);
      if (A.x < 1.5) white += band(w, 0.06, aw) * dash * clear; else if (A.x < 2.5) yellow += band(side - 0.13, 0.055, aw) * clear; else if (A.x < 3.5) white += band(w, 0.06, aw) * clear; else yellow += band(w, 0.07, aw) * clear;
    }
    if (A.y > 0.5) white += band(side - 3.3, 0.06, aw) * clear;
    if (B.z > 1.5) white += clear * step(3.8, side) * max(band(mod(s + 3.0, 6.0) - 3.0, 0.05, as), band(side - 3.9, 0.05, aw));
    if (far < 24.0) {
      // Przejście dla pieszych, linia zatrzymania i strzałka na wprost.
      float bars = B.w > 1.5 && B.w < 2.5 ? mix(band(mod(w + 0.45, 0.9) - 0.45, 0.16, aw), 0.36, smoothstep(0.4, 0.9, aw)) : mix(band(mod(w + 0.5, 1.0) - 0.5, 0.25, aw), 0.5, smoothstep(0.4, 1.0, aw)), walk = band(far - 7.9, 1.6, as);
      white += bars * walk * step(side, brim); if (B.w > 1.5 && B.w < 2.5) white += (band(far - 6.2, 0.1, as) + band(far - 9.6, 0.1, as)) * main * (1.0 - bars);
      float mine = step(0.12, -w * sign(t) * sign(B.x)), u = abs(side - 1.75); white += mine * step(side, brim) * band(far - 10.65, 0.2, as) * step(0.5, B.w);
      if (A.w < 0.5 && A.z < 0.5 && A.x > 0.5) white += mine * (band(far - 17.6, 1.7, as) * band(u, 0.08, aw) + step(14.4, far) * step(far, 15.9) * clamp(((far - 14.4) * 0.3 - u) / aw + 0.5, 0.0, 1.0));
      if (B.w > 2.5 && far < 6.2) { // skrzyżowanie jak w Shibui, z pasami na ukos
        float p = (w + t) * 0.7071, q = (w - t) * 0.7071; white += clamp(step(abs(p), 1.5) * band(mod(q + 0.5, 1.0) - 0.5, 0.25, aw) + step(abs(q), 1.5) * band(mod(p + 0.5, 1.0) - 0.5, 0.25, aw), 0.0, 1.0);
      }
    }
    way = mix(way, vec3(0.8, 0.8, 0.77), min(white, 1.0) * max(clean, 0.72 * step(far, 10.9)) * min(worn, 0.94)); // na bruku maluje się tylko przejścia
    return mix(way, vec3(0.78, 0.45, 0.04), min(yellow, 1.0) * clean * min(worn, 0.94));
  }`;

/**
 * Światło jak w plenerze: cienie chmur, mgła jaśniejsza w stronę słońca, liście prześwitują pod światło,
 * a lakier i kask łapią odblask. kind: model, drzewo (liście z wyciętymi brzegami), trawa, kolarz, zwierz, teren albo droga.
 */
function patch(material, kind) {
  const street = kind === 'ulica', road = street || kind === 'droga', plot = kind === 'grunt', props = !road && !plot && kind !== 'teren', tree = kind === 'drzewo', rich = tree || kind === 'model';
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, shared);
    let v = shader.vertexShader, f = shader.fragmentShader;
    v = v.replace('#include <common>', `#include <common>
      varying vec3 vToFrag; uniform float uTime;
      ${props ? 'attribute vec4 extra; varying vec2 vMat; uniform float uCold, uNight;' : ''}${rich ? 'attribute vec3 surf; varying vec3 vSurf;' : ''}${kind === 'kolarz' ? 'attribute vec4 iSkin; attribute vec3 iAcc; varying vec3 vDot;' : ''}${kind === 'zwierz' ? 'attribute vec4 iMove;' : ''}${kind === 'teren' ? 'attribute float farm; varying float vFarm;' : ''}${plot ? 'attribute float layer; flat varying float vLayer; varying vec2 vFlat;' : ''}${road ? 'attribute float pave; varying float vPave;' : ''}${street ? 'attribute vec2 street, plan; varying vec2 vStreet; flat varying vec2 vPlan;' : ''}`);
    v = v.replace('#include <fog_vertex>', `#include <fog_vertex>
      ${rich ? `vSurf = surf;
      #ifdef USE_INSTANCING
        if (surf.z < 11.5) { if (surf.z > 0.9) vSurf.xy *= length(instanceMatrix[0].xyz); } // faktura ma stałą wielkość także na dużych egzemplarzach
        else if (surf.z < 19.0 || (surf.z > 20.5 && surf.z < 22.5)) vSurf.xy += floor(fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * vec2(43758.5, 9341.7)) * 64.0); // w każdym domu świecą inne okna
        float own = fract(sin(dot(instanceMatrix[3].xz, vec2(39.346, 11.135))) * 24634.63);
      #else
        float own = 0.37;
      #endif
      if (surf.z > 0.5 && surf.z < 0.9) vSurf.z = 0.56 + 0.02 * floor(own * 16.0);
      // Szyldy i plakaty losują pole atlasu, więc każdy dom ma własne. W surf.x siedzi numer szyldu na domu i miejsce w polu.
      if (surf.z > 22.5) {
        float slot = floor(surf.x * 0.5 + 0.0001), u = 0.008 + 0.984 * (surf.x - slot * 2.0);
        if (surf.z < 23.5) { float n = slot < 3.5 ? mod(floor(own * 20.0) + slot * 7.0, 20.0) : mod(floor(own * 10.0) + slot * 3.0, 10.0) * 2.0 + step(7.5, slot); vSurf.xy = vec2((mod(n, 2.0) + u) * 0.5, 1.0 - (floor(n * 0.5) + 1.0 - surf.y) / 16.0); }
        else if (surf.z < 24.5) vSurf.xy = vec2((mod(floor(own * 8.0) + slot * 3.0, 8.0) + u) * 0.125, surf.y * 0.25);
        else if (surf.z > 25.5) vSurf.xy = vec2((floor(own * 4.0) + u) * 0.25, 0.25 + surf.y * 0.0625);
      }` : ''}${kind === 'teren' ? 'vFarm = farm;' : ''}${plot ? 'vLayer = layer; vFlat = position.xz;' : ''}${road ? 'vPave = pave;' : ''}${street ? 'vStreet = street; vPlan = plan;' : ''}
      vToFrag = (vec4(mvPosition.xyz, 0.0) * viewMatrix).xyz;`);
    f = f.replace('#include <common>', `#include <common>
      varying vec3 vToFrag; uniform vec3 uSunDir, uSunFog, uSkyTint; uniform sampler2D uNoise; uniform float uTime, uCloud, uWet;
      ${props ? 'varying vec2 vMat;' : ''}${kind === 'kolarz' ? `varying vec3 vDot; ${DAWN}` : ''}${kind === 'teren' ? 'varying float vFarm; uniform vec3 uCrop[4];' : ''}${plot ? 'flat varying float vLayer; varying vec2 vFlat; uniform sampler2DArray uPlot;' : ''}
      uniform vec3 uMist; ${kind === 'teren' ? 'uniform float uDamp;' : ''}${road || plot ? POOLS : ''}
      ${road ? 'varying float vPave; uniform sampler2D uPave; uniform vec2 uSnow;' : ''}${street ? STREET : ''}
      ${rich ? `${SURFACE}${BIRCH} uniform sampler2D uSigns;` : ''}${tree ? 'uniform sampler2D uLeaf;' : ''}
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
      #endif` : road ? `
      float wide = rim * rim; rim = wide * rim; rim *= rim;
      shine = uSkyTint * rim * uWet; if (uRain > 0.0) shine += mirror(normalize(vToFrag), ground, wide * wide, vFogDepth);
      #if NUM_DIR_LIGHTS > 0
        float glint = max(dot(reflect(-seen, normal), directionalLights[0].direction), 0.0); shine += directionalLights[0].color * sunny * (pow(glint, 26.0) * uWet * (0.55 - 0.34 * uDamp) + puddle * (pow(glint, 900.0) * 0.6 + pow(glint, 90.0) * 0.07));
      #endif` : plot ? 'if (puddle > 0.0) { rim *= rim; shine = mirror(normalize(vToFrag), vToFrag.xz + cameraPosition.xz, rim * rim, vFogDepth); }' : ''}`);
    f = f.replace('+ totalEmissiveRadiance;', '+ totalEmissiveRadiance + shine;');
    // Łagodne wygaszanie najjaśniejszych miejsc zamiast wypalonej bieli.
    f = f.replace('#include <tonemapping_fragment>', 'gl_FragColor.rgb = mix(gl_FragColor.rgb, 1.0 - 0.4 * exp((0.6 - gl_FragColor.rgb) / 0.4), step(0.6, gl_FragColor.rgb));');
    f = f.replace('#include <fog_fragment>', `
      #ifdef USE_FOG
        float fogAmount = smoothstep(fogNear, fogFar, vFogDepth);
        if (uMist.x > 0.0) { // mgła snuje się nisko: wypełnia doliny, a korony drzew zostają nad nią
          float low = exp(-max(vToFrag.y + cameraPosition.y - uMist.y, 0.0) * uMist.z), thick = smoothstep(0.32, 0.6, texture2D(uNoise, (vToFrag.xz + cameraPosition.xz) / 210.0 + uTime * vec2(0.005, 0.002)).r);
          fogAmount = max(fogAmount, uMist.x * low * (0.3 + 0.7 * thick) * smoothstep(3.0, 36.0, vFogDepth));
        }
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
        ${tree ? '' : 'if (vSurf.z > 22.5) { vec3 sign = texture2DGradEXT(uSigns, vSurf.xy, gx, gy).rgb; diffuseColor.rgb *= sign; if (vSurf.z < 24.5) lit = sign * uNight * 0.6; } else if (vSurf.z > 20.5) facade(diffuseColor.rgb, vSurf.xy, vSurf.z, gx, gy); else'}
        if (vSurf.z > 0.5 && vSurf.z < 0.9) birch(diffuseColor.rgb, vSurf.xy, vSurf.z, gx, gy);
        else if (vSurf.z > 11.5 && vSurf.z < 19.0) facade(diffuseColor.rgb, vSurf.xy, vSurf.z, gx, gy);
        else if (vSurf.z > 0.5 && vSurf.z < 19.0 && uGrain > 0.0) diffuseColor.rgb *= surface(vSurf.xy, vSurf.z, gx, gy);`);
      f = f.replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
        if (vSurf.z > 0.5 && vSurf.z < 11.5) {
          vec2 dH = clamp(vec2(dFdx(bump), dFdy(bump)), -dot1 * 0.7, dot1 * 0.7);
          vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1);
          normal = normalize(abs(det) * normal - sign(det) * (dH.x * r1 + dH.y * r2));
        }`);
    }
    if (road || kind === 'teren') {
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
    if (road) {
      // Postrzępiona granica między asfaltem a brukiem i kałuże po deszczu.
      f = f.replace('#include <map_fragment>', `
        vec2 ground = vToFrag.xz + cameraPosition.xz; vec3 way = texture2D(map, vMapUv).rgb;
        if (vPave > 0.01) way = mix(way, texture2D(uPave, vMapUv).rgb, smoothstep(0.4, 0.6, vPave + (texture2D(uNoise, ground * 0.09).g - 0.5) * 0.5));
        ${street ? 'way = paint(way, ground);' : ''}
        if (vPave < -0.01) { // słynny podjazd: im stromiej, tym ciemniejsza czerwień
          float k = -vPave; vec3 hue = k < 0.5 ? mix(vec3(1.0, 0.5, 0.16), vec3(0.8, 0.1, 0.04), k * 2.0) : mix(vec3(0.8, 0.1, 0.04), vec3(0.24, 0.02, 0.2), k * 2.0 - 1.0);
          way = mix(way, hue * (0.2 + 1.7 * dot(way, vec3(0.333))), 0.62 * smoothstep(0.0, 0.2, k));
        }
        if (uRain > 0.0) { puddle = pool(ground) * smoothstep(0.02, 0.09, vMapUv.x) * smoothstep(0.98, 0.91, vMapUv.x); way *= 1.0 - 0.22 * uDamp - 0.42 * puddle; }
        if (uSnow.x > 0.0) { // śnieg najpierw zasypuje brzegi i środek, w koleinach asfalt widać najdłużej, a wiatr przegania po jezdni białe pasma
          float x = abs(vMapUv.x * 2.0 - 1.0), fine = texture2D(uNoise, ground * 0.33).g, rut = smoothstep(0.15, 0.03, min(abs(x - 0.28), abs(x - 0.66)));
          float heap = texture2D(uNoise, ground * 0.045).r * 0.55 + fine * 0.45 + 0.28 * smoothstep(0.7, 0.98, x) + 0.1 * smoothstep(0.14, 0.0, x) - 0.34 * rut, low = 1.0 - 0.9 * uSnow.x, blow = 0.0;
          if (uSnow.y > 0.0) { float s = dot(ground, vec2(-0.555, 0.832)), t = dot(ground, vec2(0.832, 0.555)); blow = uSnow.y * smoothstep(0.5, 0.68, texture2D(uNoise, vec2(s * 0.02 - uTime * 0.15, t * 0.13 + 0.35 * texture2D(uNoise, vec2(s * 0.011 - uTime * 0.05, t * 0.02)).g)).r); }
          way = mix(way, vec3(0.74, 0.8, 0.9) * (0.88 + 0.24 * fine), max(0.94 * smoothstep(low, low + 0.25, heap), 0.62 * blow));
        }
        diffuseColor.rgb *= way;`);
    }
    if (plot) {
      // Każda nawierzchnia to osobna warstwa tekstury, liczona w metrach wprost z położenia, więc łaty stykają się bez szwów.
      f = f.replace('#include <map_fragment>', `
        diffuseColor.rgb *= vColor.rgb;
        vec2 q = vFlat / (vLayer < 0.5 ? 12.0 : vLayer < 2.5 ? 6.0 : vLayer < 3.5 ? 4.0 : vLayer < 4.5 ? 4.2 : 8.0);
        vec3 close = texture(uPlot, vec3(q, vLayer)).rgb * 2.0, wide = texture(uPlot, vec3(q * 0.19 + vec2(0.37, 0.11), vLayer)).rgb * 2.0;
        diffuseColor.rgb *= mix(vec3(1.0), wide, vLayer < 0.5 ? 1.0 : 0.45) * mix(vec3(1.0), close, 0.22 + 0.78 * smoothstep(75.0, 8.0, vFogDepth));
        if (uRain > 0.0 && vLayer < 4.5) { if (vLayer > 0.5) puddle = pool(vToFrag.xz + cameraPosition.xz); diffuseColor.rgb *= 1.0 - (vLayer < 0.5 ? 0.12 : 0.22) * uDamp - 0.42 * puddle; }`).replace('#include <color_fragment>', '');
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
        diffuseColor.rgb *= wide * mix(vec3(1.0), close, 0.22 + 0.78 * smoothstep(75.0, 8.0, vFogDepth)) * (1.0 - 0.12 * uDamp);`).replace('#include <color_fragment>', '');
    }
    // Koszulka w grochy: czerwone u górala, złote na sylwestra. Rzędy są przesunięte o pół kropki.
    if (kind === 'kolarz') f = f.replace('#include <color_fragment>', `#include <color_fragment>
        if (vDot.z < -0.5) diffuseColor.rgb = dawn(vDot.xy);
        if (vDot.z > 0.6) { vec2 g = vDot.xy; g.x += 0.5 * mod(floor(g.y), 2.0); float r = length(fract(g) - 0.5), w = clamp(fwidth(g.y) * 1.2, 0.02, 0.3); diffuseColor.rgb = mix(diffuseColor.rgb, vDot.z > 1.5 ? vec3(0.92, 0.52, 0.05) : vec3(0.68, 0.02, 0.045) * max(diffuseColor.r, 0.35), smoothstep(0.31 + w, 0.31 - w, r) * (1.0 - 0.6 * smoothstep(0.25, 0.9, fwidth(g.y)))); }`);
    if (props) {
      v = v.replace('#include <color_vertex>', `
        vColor = vec4(color.rgb, 1.0);
        #ifdef USE_INSTANCING_COLOR
          vec3 tone = mix(vec3(1.0), instanceColor.rgb, extra.x);
          ${TONES[rich ? 'model' : kind] ? `if (extra.x > 1.5) { ${TONES[rich ? 'model' : kind]} }` : ''}
          vColor.rgb *= tone;
          ${kind === 'kolarz' ? `float girth = length(position.xz), turns = girth > 0.075 ? 10.0 : 4.0;
          vDot = vec3(atan(position.z, position.x) * turns / 6.28318, position.y * 11.0, iSkin.w > 3.5 && ((extra.x > 0.5 && extra.x < 1.5) || (extra.x > 4.5 && extra.x < 8.5)) ? iSkin.w - 3.0 : 0.0);
          if (extra.x > 10.5 && extra.x < 12.5) vDot = vec3(extra.x > 11.5 ? vec2(0.0) : position.xy, -1.0);` : ''}
          ${rich ? 'if (uCold > 0.5 && surf.z > 1.5 && surf.z < 2.5) vColor.rgb = mix(vColor.rgb, vec3(0.86, 0.91, 1.0), smoothstep(0.45, 0.75, normal.y)); // śnieg na głazach' : ''}
        #endif
        vMat = vec2(extra.y > 13.5 && extra.y < 25.0 ? 0.0 : extra.z < 0.0 ? -extra.z * uNight : extra.z, extra.w); // ujemne świecenie włącza się po zmroku${kind === 'kolarz' ? '\n        if (extra.x > 13.5) vMat.x = 0.0;' : ''}`);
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
        ${kind === 'kolarz' ? `if (extra.x > 3.5 && extra.x < 4.5) { float thick = fract(iSkin.w) * 1.111; transformed += objectNormal * thick * thick * min(1.0, extra.x * 2.0 - 7.0) * 0.005; } // broda ma grubość
        if (extra.x > 13.5) { float wink = fract(uTime * 0.21 + dot(iAcc, vec3(7.3, 3.1, 5.7)) + iSkin.r * 9.0); transformed.y -= extra.z * smoothstep(0.0, 0.013, wink) * smoothstep(0.036, 0.02, wink); } // mrugnięcie co kilka sekund, każdy w swoim czasie` : ''}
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
      f = f.replace('#include <emissivemap_fragment>', `${kind === 'trawa' ? 'normal = normalize(vNormal);' : ''} totalEmissiveRadiance += ${kind === 'kolarz' ? '(vDot.z < -0.5 ? diffuseColor.rgb : vColor.rgb)' : rich && !tree ? '(vSurf.z > 22.5 ? diffuseColor.rgb : vColor.rgb)' : 'vColor.rgb'} * vMat.x${rich ? ' + lit' : ''};`);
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
/** Ziemia prawdziwego miejsca: kolor z wierzchołków, faktura z warstwy `layer`. */
export const plotMaterial = options => patch(new THREE.MeshLambertMaterial({ vertexColors: true, ...options }), 'grunt');
export const roadMaterial = options => patch(new THREE.MeshLambertMaterial(options), 'droga');
/** Jezdnia w mieście: asfalt z tekstury, a wszystkie linie, pasy i tory liczone w metrach. */
export const streetMaterial = options => patch(new THREE.MeshLambertMaterial(options), 'ulica');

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

/** Dalekie góry i panorama miasta. Kolory są policzone z góry dla pogodnego dnia, a `veil` zasłania je mgłą i deszczem. */
export function ridgeMaterial(veil) {
  const m = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
  m.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, gradeUniforms, { uVeil: veil });
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nuniform vec4 uVeil;\n${GRADE}`).replace('#include <fog_fragment>', 'gl_FragColor.rgb = grade(mix(gl_FragColor.rgb, uVeil.rgb, uVeil.a));');
  };
  m.customProgramCacheKey = () => 'pasmo';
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
 * Chmury policzone raz, przed jazdą: R gęstość, G i B w którą stronę rośnie, A ile dociera słońca.
 * Niebo czyta je z gotowego obrazu, zamiast składać w każdej klatce z sześciu warstw szumu. Obraz powtarza się co 8 jednostek nieba.
 */
export function cloudTexture() {
  const S = 512, L = S - 1, r = rng(2718), D = new Float32Array(S * S), out = new Uint8Array(S * S * 4);
  // Gdzie w ogóle są chmury: łagodny szum bez widocznej kratki.
  const drift = (n, k) => {
    const turn = Float32Array.from({ length: n * n }, () => r() * 6.283), X = turn.map(Math.cos), Y = turn.map(Math.sin), ease = t => t * t * t * (t * (t * 6 - 15) + 10);
    for (let y = 0, i = 0; y < S; y++) {
      const fy = (y / S) * n, iy = Math.floor(fy), v = fy - iy, sv = ease(v), a = iy * n, b = ((iy + 1) % n) * n;
      for (let x = 0; x < S; x++, i++) { const fx = (x / S) * n, ix = Math.floor(fx), u = fx - ix, su = ease(u), jx = (ix + 1) % n, p = X[a + ix] * u + Y[a + ix] * v, q = X[a + jx] * (u - 1) + Y[a + jx] * v, s = X[b + ix] * u + Y[b + ix] * (v - 1), w = X[b + jx] * (u - 1) + Y[b + jx] * (v - 1), top = p + (q - p) * su; D[i] += k * (top + (s + (w - s) * su - top) * sv); }
    }
  };
  // Kłęby: kopuły wokół rozrzuconych punktów, coraz mniejsze.
  const lumps = (n, k) => {
    const w = S / n, reach = w * 1.25, F = new Float32Array(S * S).fill(1.4);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const X = (i + r()) * w, Y = (j + r()) * w; for (let y = Math.ceil(Y - reach); y <= Y + reach; y++) for (let x = Math.ceil(X - reach), row = (y & L) * S; x <= X + reach; x++) { const d = ((x - X) ** 2 + (y - Y) ** 2) / (w * w), o = row + (x & L); if (d < F[o]) F[o] = d; } }
    for (let o = 0; o < F.length; o++) D[o] -= k * F[o];
  };
  drift(4, 0.5); drift(9, 1); lumps(15, 0.5); lumps(33, 0.3); lumps(70, 0.16);
  let mean = 0, wide = 0; for (const v of D) mean += v; mean /= D.length; for (const v of D) wide += (v - mean) ** 2; wide = Math.sqrt(wide / D.length);
  for (let o = 0; o < D.length; o++) D[o] = 0.533 + ((D[o] - mean) / wide) * 0.072;
  const at = (x, y) => D[(y & L) * S + (x & L)], byte = v => Math.max(0, Math.min(255, Math.round(v * 255)));
  for (let y = 0, o = 0; y < S; y++) for (let x = 0; x < S; x++, o += 4) { out[o] = byte((at(x, y) - 0.25) / 0.6); out[o + 1] = byte(0.5 + (at(x + 7, y) - at(x - 7, y)) * 4); out[o + 2] = byte(0.5 + (at(x, y + 7) - at(x, y - 7)) * 4); out[o + 3] = 255; }
  const t = new THREE.DataTexture(out, S, S);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  /** Światło na chmurach, gdy słońce świeci od strony (sx, sz): kłęby mają jasny bok i ciemny, a wyższe rzucają cień na niższe. */
  t.light = (sx, sz) => {
    const key = `${sx.toFixed(2)}/${sz.toFixed(2)}`; if (t.key === key) return; t.key = key;
    const steps = [4, 8, 13, 19].map(j => [Math.round(sx * j), Math.round(sz * j), j * 0.0012]);
    for (let y = 0; y < S; y++) {
      const row = y * S, up = ((y - 2) & L) * S, down = ((y + 2) & L) * S, [[ax, ay, ar], [bx, by, br], [cx, cy, cr], [dx, dy, dr]] = steps, A = ((y + ay) & L) * S, B = ((y + by) & L) * S, C = ((y + cy) & L) * S, E = ((y + dy) & L) * S;
      for (let x = 0; x < S; x++) {
        const n = D[row + x], over = Math.max(n, D[A + ((x + ax) & L)] - ar, D[B + ((x + bx) & L)] - br, D[C + ((x + cx) & L)] - cr, D[E + ((x + dx) & L)] - dr) - n, face = 0.72 - ((D[row + ((x + 2) & L)] - D[row + ((x - 2) & L)]) * sx + (D[down + x] - D[up + x]) * sz) * 9;
        out[(row + x) * 4 + 3] = face <= 0 ? 0 : Math.min(255, 255 * face * Math.exp(-9 * over));
      }
    }
    t.needsUpdate = true;
  };
  return t;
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

/** Faktura ziemi mnożona przez kolory terenu. Szary środek nie zmienia koloru. kind: trawa, piach albo snieg. back: obraz będzie odczytany z powrotem. */
export function groundTexture(kind, back = false) {
  const S = 512, r = rng(77), c = canvas(S, S), g = c.getContext('2d', { willReadFrequently: back });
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

/** Sześć nawierzchni jedna pod drugą w jednej teksturze: 0 trawa, 1 asfalt, 2 płyty, 3 bruk, 4 żwir, 5 farba na jezdni. Szary środek nie zmienia koloru. */
export function plotTexture() {
  const S = 512, all = new Uint8Array(S * S * 4 * 6), grey = v => `rgb(${v},${v},${v})`;
  const sheet = (seed, draw) => { const c = canvas(S, S), g = c.getContext('2d', { willReadFrequently: true }), r = rng(seed); /* rysuje procesor, bo odczyt z karty graficznej trwa dłużej niż samo rysowanie */ g.fillStyle = '#808080'; g.fillRect(0, 0, S, S); draw(g, r); return c; };
  const specks = (g, r, n, lo, hi) => { for (let i = 0; i < n; i++) { const v = r() < 0.5 ? 40 : 220; g.fillStyle = `rgba(${v},${v},${v},${r.range(lo, hi)})`; g.fillRect(r() * S, r() * S, r.range(0.8, 1.9), r.range(0.8, 1.9)); } };
  const asphalt = (g, r) => {
    for (let i = 0; i < 46; i++) { const w = r.range(20, 90), v = r() < 0.5 ? 104 : 148; wrapped(S, r() * S, r() * S, w, (x, y) => { const q = g.createRadialGradient(x, y, 0, x, y, w); q.addColorStop(0, `rgba(${v},${v},${v},.26)`); q.addColorStop(1, `rgba(${v},${v},${v},0)`); g.fillStyle = q; g.fillRect(x - w, y - w, w * 2, w * 2); }); }
    specks(g, r, 17000, 0.06, 0.24);
    g.strokeStyle = 'rgba(40,40,42,.3)'; g.lineWidth = 1.1; for (let i = 0; i < 5; i++) { let x = 60 + r() * 390, y = 60 + r() * 390, a = r() * 6.283; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 7; k++) { a += r.range(-0.8, 0.8); x += Math.cos(a) * 9; y += Math.sin(a) * 9; g.lineTo(x, y); } g.stroke(); }
  };
  const tiles = (n, gap, lo, hi, shift, round) => (g, r) => {
    const w = S / n; g.fillStyle = grey(66); g.fillRect(0, 0, S, S);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const v = Math.round(r.range(lo, hi)), dx = (y % 2) * shift * w; for (const o of [0, -S]) { const a = x * w + dx + o; if (a > S || a < -w) continue; const q = g.createLinearGradient(0, y * w, 0, y * w + w); q.addColorStop(0, grey(Math.min(255, v + (round ? 26 : 5)))); q.addColorStop(1, grey(v - (round ? 26 : 5))); g.fillStyle = q; g.beginPath(); g.roundRect(a + gap, y * w + gap, w - gap * 2, w - gap * 2, round); g.fill(); } }
    specks(g, r, 6000, 0.03, 0.12);
  };
  [groundTexture('trawa', true).image, sheet(301, asphalt), sheet(302, tiles(12, 0.9, 116, 140, 0.5, 0)), sheet(303, tiles(32, 0.9, 104, 156, 0.5, 4)), groundTexture('piach', true).image, sheet(304, (g, r) => { specks(g, r, 9000, 0.04, 0.2); for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(70,70,72,${r.range(0.1, 0.4)})`; g.fillRect(r() * S, r() * S, r.range(1, 6), r.range(1, 4)); } })]
    .forEach((c, i) => all.set(c.getContext('2d').getImageData(0, 0, S, S).data, i * S * S * 4));
  const t = new THREE.DataArrayTexture(all, S, S, 6);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 6; t.needsUpdate = true;
  return t;
}

const css = (hex, k = 1) => { const p = v => Math.min(255, Math.round(v * k)); return `rgb(${p(hex >> 16)},${p((hex >> 8) & 255)},${p(hex & 255)})`; };
/** Pas drogi o szerokości 8 m i długości 12 m, malowany w kolorach krainy: trawa, żwir, asfalt z łatami, linie. */
export function roadTexture(look) {
  const W = 512, H = 768, r = rng(99), c = canvas(W, H), g = c.getContext('2d'), m = W / 8, { ground } = look, snow = ground.snow !== undefined && ground.a > 0xd00000;
  g.fillStyle = css(ground.dirt, 0.82); g.fillRect(0, 0, W, H);
  // Pobocze: żwir i ziemia
  for (let i = 0; i < 5200; i++) {
    const x = r() < 0.5 ? r() * m * 0.95 : W - r() * m * 0.95, w = r.range(0.8, 3.4), y = r() * H;
    g.fillStyle = css(ground.dirt, r.range(0.66, 1.16)); g.beginPath(); g.ellipse(x, y, w, w * 0.75, 0, 0, 7); g.fill();
  }
  // Od strony łąki pobocze przechodzi w kolor ziemi, więc nie widać, gdzie kończy się pas drogi.
  if (!look.city) for (const [x0, x1] of [[0, m * 0.62], [W, W - m * 0.62]]) { const q = g.createLinearGradient(x0, 0, x1, 0), tone = [16, 8, 0].map(k => Math.round((((ground.a >> k) & 255) + ((ground.b >> k) & 255)) * 0.3 + ((ground.dirt >> k) & 255) * 0.4)); [[0, 0.95], [0.3, 0.72], [0.65, 0.25], [1, 0]].forEach(([k, a]) => q.addColorStop(k, `rgba(${tone},${a})`)); g.fillStyle = q; g.fillRect(Math.min(x0, x1), 0, m * 0.62, H); }
  // Brzeg asfaltu jest nierówny. Fale mają okres 12 m, więc pas się powtarza bez szwu.
  const edge = y => Math.sin((y / H) * 6.283 * 3 + 1) * 1.6 + Math.sin((y / H) * 6.283 * 11) * 1.3 + Math.sin((y / H) * 6.283 * 29 + 2) * 0.9;
  g.fillStyle = css(look.road, 0.8);
  if (look.city) g.fillRect(0, 0, W, H);
  g.beginPath(); g.moveTo(m * 0.62 + edge(0), 0);
  for (let y = 0; y <= H; y += 4) g.lineTo(m * 0.62 + edge(y), y);
  for (let y = H; y >= 0; y -= 4) g.lineTo(m * 7.38 - edge(y + 90), y);
  if (!look.city) { g.shadowColor = 'rgba(16,13,9,.55)'; g.shadowBlur = 7; } // krawędź asfaltu rzuca miękki cień na żwir
  g.fill(); g.shadowColor = 'transparent'; g.shadowBlur = 0;
  const inside = () => (look.city ? r() * W : r.range(m * 0.66, m * 7.34));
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
  if (look.city) return texture(c, { aniso: 8 }); // linie w mieście rysuje shader ulicy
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
