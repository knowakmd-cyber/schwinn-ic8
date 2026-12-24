// Twarz kolarza: nos, usta, podbródek i uszy wyrzeźbione w jednej gładkiej powierzchni, a nie sklejone z kulek.
// Wymiary w metrach, oś X do przodu, Y w górę. Ta sama rzeźba ma dwie gęstości siatki: na trasę i do garażu.

import * as THREE from 'three';
import { clamp, lerp, smooth } from './util.js';
import { sweep } from './props.js';

const SKIN = 2, BEARD = 4, PI = Math.PI; // numery części jak w materials.js, a zarost od 3,51 (ledwo widoczny) do 4 (gęsty)
const G = (v, s) => Math.exp(-(v * v) / (s * s));
/** Gładka krzywa przez punkty [x, wartości…] o rosnącym x. */
function curve(rows) {
  const slope = rows.map((_, i) => { const a = rows[Math.max(0, i - 1)], b = rows[Math.min(rows.length - 1, i + 1)]; return b.map((v, k) => (v - a[k]) / (b[0] - a[0])); });
  return x => {
    let i = 0; while (i < rows.length - 2 && x > rows[i + 1][0]) i++;
    const a = rows[i], b = rows[i + 1], d = b[0] - a[0], t = clamp((x - a[0]) / d, 0, 1), t2 = t * t, t3 = t2 * t;
    return a.slice(1).map((v, k) => v * (2 * t3 - 3 * t2 + 1) + slope[i][k + 1] * d * (t3 - 2 * t2 + t) + b[k + 1] * (3 * t2 - 2 * t3) + slope[i + 1][k + 1] * d * (t3 - t2));
  };
}
/** Czaszka na wysokości y: środek, promień do przodu, na bok i do tyłu. */
const SKULL = curve([[-0.123, 0.05, 0.018, 0.024, 0.022], [-0.114, 0.045, 0.027, 0.035, 0.033], [-0.098, 0.036, 0.046, 0.049, 0.062], [-0.072, 0.024, 0.064, 0.062, 0.084], [-0.04, 0.013, 0.076, 0.071, 0.092], [0, 0.006, 0.083, 0.077, 0.098], [0.045, 0.002, 0.085, 0.079, 0.1], [0.085, 0, 0.07, 0.066, 0.085]]);
/** Grzbiet nosa: jak daleko wystaje i jak jest szeroki. */
const NOSE = curve([[-0.047, 0, 0.0115], [-0.0438, 0.0032, 0.0115], [-0.0405, 0.0128, 0.0108], [-0.0365, 0.0192, 0.0102], [-0.0315, 0.0214, 0.0094], [-0.025, 0.0188, 0.0082], [-0.012, 0.0128, 0.0072], [0, 0.0085, 0.0072], [0.014, 0.0035, 0.009], [0.03, 0, 0.012]]);
const BASE = -0.1225, WIDTH = 0.0238;
/** Usta na szerokości z: linia między wargami i ich brzegi. Kąciki idą lekko w górę. */
function lips(z) {
  const u = Math.min(1, z / WIDTH), line = -0.0674 + 0.0019 * u * u;
  return { u, line, top: line + 0.0074 * (1 - u ** 2.2) ** 0.8 + 0.0009 * G(z - 0.0052, 0.0028) * (1 - u) - 0.0009 * G(z, 0.0022), low: line - 0.0094 * (1 - u * u) ** 0.75 };
}
/** Ile powierzchnia wystaje do przodu ponad gładką czaszkę. z to odległość od środka twarzy. */
function relief(y, z) {
  const [tall, wide] = NOSE(clamp(y, -0.047, 0.03)), m = lips(z), full = Math.sqrt(Math.max(0, 1 - m.u ** 2));
  let d = tall * Math.exp(-(Math.abs(z / wide) ** 2.3)) + 0.0092 * G(z - 0.0126, 0.0054) * G(y + 0.037, 0.0058) - 0.0045 * G(z - 0.0066, 0.0032) * G(y + 0.0425, 0.002); // grzbiet, skrzydełka i dziurki
  d += 0.0036 * G(z, 0.027) * G(y + 0.066, 0.019) + 0.0068 * G(z, 0.017) * G(y + 0.1, 0.0115) - 0.0026 * G(z, 0.02) * G(y + 0.0825, 0.0046); // okolica ust, podbródek i dołek nad nim
  d -= 0.0009 * G(z, 0.0028) * G(y + 0.0525, 0.005) + 0.0012 * G(z - (0.0195 + (-0.042 - y) * 0.36), 0.0032) * smooth(-0.038, -0.046, y) * smooth(-0.076, -0.064, y); // rynienka pod nosem i bruzda od nosa do ust
  if (m.u < 1) {
    if (y >= m.line && y < m.top) d += 0.0042 * full * Math.cos((((y - m.line) / (m.top - m.line)) * PI) / 2);
    else if (y < m.line && y > m.low) d += 0.0058 * full * Math.sin(PI * (0.3 + (0.7 * (m.line - y)) / (m.line - m.low)));
  }
  return d - 0.0036 * G(y - m.line, 0.0011) * (1 - m.u ** 6) - 0.0012 * G(z - WIDTH, 0.003) * G(y - m.line, 0.003);
}
/** Jak gęsty jest zarost, od 0 do 1: wąsy, bokobrody i broda poniżej linii policzka. a to kąt od przodu. Brzegi rzedną stopniowo. */
function beard(y, z, a) {
  const m = lips(z), over = -0.0478 - 0.0075 * (z / 0.03) ** 2, cheek = a < 0.85 ? -0.0555 - (a - 0.45) * 0.014 : -0.0611 + smooth(0.85, 1.45, a) * 0.075;
  const line = lerp(lerp(over, cheek, smooth(0.024, 0.038, z)), -0.08, smooth(1.5, 1.72, a)), soft = lerp(0.0022, 0.009, smooth(0.5, 0.95, a)), k = smooth(line + soft, line - soft, y) * smooth(2.2, 1.95, a);
  if (z > WIDTH + 0.003) return k;
  const free = y > m.line ? smooth(m.top + 0.0002, m.top + 0.0022, y) : Math.max(smooth(m.low - 0.0022, m.low - 0.006, y), smooth(0.0075, 0.0035, z) * smooth(m.low, m.low - 0.002, y));
  return k * lerp(free, 1, smooth(WIDTH - 0.001, WIDTH + 0.003, z));
}
const tint = (k, r = 1, g = 1, b = 1) => [k * r, k * g, k * b];

/** Dokleja do bryły siatkę punktów z własnym kolorem i numerem części w każdym rogu, więc granice są miękkie. */
function skin(b, grid, closed, flip) {
  const rows = grid.length, cols = grid[0].length, list = grid.flat(), idx = [], g = new THREE.BufferGeometry();
  for (let i = 0; i < rows - 1; i++) for (let j = 0; j < (closed ? cols : cols - 1); j++) { const p = i * cols + j, q = i * cols + ((j + 1) % cols), r = p + cols, s = q + cols; idx.push(...(flip ? [p, q, r, q, s, r] : [p, r, q, q, r, s])); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(list.flatMap(v => v.at), 3)); g.setIndex(idx); g.computeVertexNormals();
  const n = g.attributes.normal;
  for (const i of idx) { const v = list[i]; b.p.push(...v.at); b.n.push(n.getX(i), n.getY(i), n.getZ(i)); b.c.push(...v.color); b.e.push(v.part, 0, 0, v.gloss ?? 0.06); b.s.push(0, 0, 0); }
}
const spread = (stops, k) => stops.slice(0, -1).flatMap(([y, count], i) => { const m = Math.max(1, Math.round(count * k)); return Array.from({ length: m }, (_, q) => y + ((stops[i + 1][0] - y) * q) / m); }).concat(stops.at(-1)[0]);

/** Głowa od podbródka po czoło. fine: gęsta siatka do oglądania z bliska. */
export function face(b, fine) {
  // Wiersze i kolumny są gęste tam, gdzie są usta i nos, a rzadkie pod kaskiem i z tyłu.
  const ys = spread([[BASE, 6], [-0.108, 8], [-0.083, 17], [-0.058, 6], [-0.0475, 12], [-0.034, 9], [-0.008, 3], [0.02, 3], [0.085, 0]], fine ? 1 : 0.42), half = fine ? 36 : 13;
  const turn = Array.from({ length: half + 1 }, (_, i) => { const u = i / half; return 0.8 * u + (PI - 0.8) * u ** 4; }), angles = [...turn.slice(1).reverse().map(a => -a), ...turn.slice(0, -1)];
  skin(b, ys.map(y => {
    const [cx, front, side, back] = SKULL(y), q = y < -0.108 ? Math.sqrt(Math.max(0, 1 - ((-0.108 - y) / (-0.108 - BASE)) ** 2)) : 1, k = 0.86 + clamp((y + 0.11) * 1.4, 0, 0.2);
    return angles.map(a => {
      const c = Math.cos(a), s = Math.sin(a), z0 = s * side * q, z = Math.abs(z0), w = smooth(0.15, 0.55, c), cheek = 0.0028 * G(z - 0.046, 0.015) * G(y + 0.024, 0.016) * smooth(0, 0.3, c), m = lips(z);
      const at = [cx + c * ((c > 0 ? front : back) * q + cheek) + relief(y, z) * w, y - 0.0024 * G(z, 0.009) * G(y + 0.037, 0.005) * w, z0 + s * cheek];
      const mouth = w > 0.5 && m.u < 1 && y < m.top && y > m.low, hole = w > 0.5 && ((z - 0.0068) / 0.0036) ** 2 + ((y + 0.0424) / 0.0019) ** 2 < 1;
      if (hole) return { at, part: SKIN, color: tint(0.3, 1, 0.8, 0.8) };
      if (mouth) { const deep = 1 - 0.68 * G(y - m.line, 0.0012); return { at, part: SKIN, color: tint(k * deep, 0.8, 0.5, 0.53), gloss: 0.22 }; }
      // Lekkie przyciemnienie w załamaniach przy nosie i pod wargą oraz rumieniec na policzkach i nosie.
      const dim = 1 - w * (0.2 * G(z - 0.0186, 0.0028) * G(y + 0.039, 0.007) + 0.14 * G(z, 0.016) * G(y + 0.081, 0.0036) + 0.16 * G(z, 0.012) * G(y + 0.0468, 0.0026)), red = 0.09 * G(z - 0.044, 0.016) * G(y + 0.03, 0.015) + 0.07 * G(z, 0.009) * G(y + 0.033, 0.008);
      const hair = beard(y, z, Math.abs(a));
      return { at, part: hair > 0.03 ? BEARD - 0.49 + 0.49 * hair : SKIN, color: tint(k * dim, 1 + red * 0.3, 1 - red, 1 - red), gloss: 0.06 + 0.07 * G(z, 0.007) * G(y + 0.03, 0.01) };
    });
  }), true, false);
}

/** Ucho: zawinięty brzeg, grobelka, wgłębienie, skrawek i płatek. side: 1 prawe, -1 lewe. */
export function ear(b, side, fine) {
  const around = fine ? 40 : 14, rings = fine ? [0.001, 0.12, 0.24, 0.36, 0.46, 0.55, 0.64, 0.72, 0.8, 0.87, 0.93, 0.98, 1] : [0.001, 0.3, 0.55, 0.72, 0.87, 1], tilt = 0.44, C = Math.cos(tilt), S = Math.sin(tilt);
  const row = (r, lift) => Array.from({ length: around }, (_, i) => {
    const f = (i / around) * 2 * PI, c = Math.cos(f), s = Math.sin(f), v = r * s * (s > 0 ? 0.0315 : 0.0305), u = r * c * (c > 0 ? 0.0135 : 0.0205) * (1 - 0.34 * smooth(0, 1, -s * r)) - v * 0.2;
    // f: 0 przód, pół obrotu w górę i do tyłu. Zawinięty brzeg biegnie od przodu przez górę po płatek.
    const past = (f + 0.35) % (2 * PI), rim = smooth(0, 0.5, past) * smooth(4.75, 4.0, past), bow = smooth(1.5, 2.2, f) * smooth(4.35, 3.7, f), bowl = G(u - 0.001, 0.0085) * G(v + 0.004, 0.011);
    const h = lift ?? 0.0012 + 0.0052 * G(r - 0.87, 0.1) * rim + 0.0042 * G(r - 0.54, 0.12) * bow - 0.0062 * bowl + 0.0052 * G(u - 0.0112, 0.0034) * G(v + 0.0035, 0.0052) + 0.0028 * G(u + 0.001, 0.0045) * G(v + 0.0145, 0.004) + 0.003 * G(v + 0.0245, 0.0075) * (1 - r * r * 0.7) - 0.003 * smooth(0.93, 1, r);
    const groove = rim * G(r - 0.71, 0.065) * 0.24, k = lift === undefined ? 1.02 - 0.42 * bowl - groove : 0.8;
    return { at: [0.004 + u * C + h * S, -0.0125 + v, side * (0.0812 - u * S + h * C)], part: SKIN, color: tint(k, 1, 0.93, 0.91), gloss: 0.08 };
  });
  skin(b, [...rings.map(r => row(r)), row(0.95, -0.0042), row(0.7, -0.011)], true, side < 0);
}

/** Okulary: jedna wygięta szyba z wcięciem na nos, oprawka u góry i zauszniki. */
export function glasses(b, fine) {
  const cols = fine ? 44 : 14, rows = fine ? 8 : 3, END = 1.28, at = (f, y, out = 0) => [0.012 + (0.0985 + out) * Math.cos(f) - (0.037 - y) * 0.08, y, (0.0925 + out) * Math.sin(f)];
  const top = f => 0.0375 - 0.01 * smooth(0.75, END, Math.abs(f)), low = f => lerp(0.003, -0.0135, smooth(0.07, 0.34, Math.abs(f))) + 0.022 * smooth(0.72, END, Math.abs(f));
  const turn = Array.from({ length: cols + 1 }, (_, i) => (i / cols) * 2 * END - END);
  // Lustrzana szyba: u góry granat, niżej morski, a po bokach ciepły odblask.
  skin(b, Array.from({ length: rows + 1 }, (_, r) => turn.map(f => {
    const t = r / rows, warm = smooth(0.35, 1.15, Math.abs(f)) * (1 - t * 0.6);
    return { at: at(f, lerp(top(f), low(f), t)), part: 0, gloss: 1, color: [0.012 + 0.03 * t + 0.3 * warm, 0.05 + 0.2 * t + 0.07 * warm, 0.12 + 0.22 * t - 0.06 * warm] };
  })), false, true);
  const some = turn.filter((_, i) => i % (fine ? 2 : 1) === 0), rim = { sides: fine ? 8 : 4, gloss: 0.4 };
  sweep(b, some.map(f => at(f, top(f), 0.0004)), 0.0021, 0xf4f4f0, rim);
  if (fine) sweep(b, some.map(f => at(f, low(f), 0.0002)), 0.0009, 0x15181b, { ...rim, sides: 5 });
  for (const k of [1, -1]) sweep(b, [at(k * END, 0.022, 0.0006), [0.02, 0.018, k * 0.0885], [-0.012, 0.012, k * 0.0875]], [[0.0042, 0.0018], [0.0032, 0.0016], [0.0026, 0.0016]], 0xf4f4f0, { ...rim, sub: fine ? 3 : 1 });
}
