// Głowa kolarza: twarz wyrzeźbiona w jednej gładkiej powierzchni, oczy z powiekami, brwi, uszy i włosy.
// Wymiary w metrach, oś X do przodu, Y w górę. Ta sama rzeźba ma dwie gęstości siatki: na trasę i do garażu,
// i dwa zestawy rysów: mężczyzna ma szerszą szczękę, mocniejsze brwi i nos, kobieta węższy podbródek, pełniejsze usta i większe oczy.

import * as THREE from 'three';
import { clamp, lerp, smooth } from './util.js';
import { ball, cyl, loft, sweep } from './props.js';

const SKIN = 2, HAIR = 3, BEARD = 4, IRIS = 13, LID = 14, PI = Math.PI; // numery części jak w materials.js, a zarost od 3,51 (ledwo widoczny) do 4 (gęsty)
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
const CROWN = [[0, 0.006, 0.083, 0.077, 0.098], [0.045, 0.002, 0.085, 0.079, 0.1], [0.085, 0, 0.07, 0.066, 0.085]];
/**
 * Rysy. skull: na wysokości y środek czaszki i promień do przodu, na bok i do tyłu. nose: wysokość, szerokość, garbek grzbietu, zadarcie i ostrość.
 * mouth: pół szerokości, wargi górna i dolna, ich wypukłość, kolor, uśmiech i połysk. chin: jak szeroki podbródek i ile wystaje. cheek: kość policzkowa. ridge: łuk nad oczami.
 * eye: położenie, pół szerokości, otwarcie w górę i w dół, skos, ciemność rzęs i głębokość oczodołu. brow: wysokość, łuk i grubość brwi. ear: wielkość ucha. nape: dokąd sięgają włosy na karku, temple: kąt, pod którym zaczynają się na skroni.
 */
export const TRAITS = {
  m: {
    skull: curve([[-0.1245, 0.05, 0.02, 0.03, 0.024], [-0.115, 0.045, 0.0295, 0.0405, 0.035], [-0.098, 0.036, 0.0472, 0.0545, 0.063], [-0.072, 0.024, 0.0648, 0.0655, 0.085], [-0.04, 0.013, 0.0762, 0.0722, 0.092], ...CROWN]), base: -0.1245,
    nose: [1.06, 1.08, 0.0014, 0, 2.2], wing: [0.0098, 0.0132], mouth: { wide: 0.0252, top: 0.0062, low: 0.0084, out: [0.0034, 0.0046], color: [0.8, 0.54, 0.56], smile: 0.0038, gloss: 0.16 }, chin: [0.022, 0.0068, 0.0012], cheek: [0.0024, -0.024, 0.0016], ridge: [0.0042, 0.0262],
    eye: { y: 0.0062, z: 0.0318, w: 0.0138, up: 0.0044, low: 0.0039, tilt: 0.0008, lash: 0.6, deep: 0.0062 }, brow: { y: 0.0216, arch: 0.0032, fat: 0.0044, from: 0.0125, to: 0.0475 }, ear: 1, nape: -0.064, temple: 1.16,
  },
  k: {
    skull: curve([[-0.1185, 0.05, 0.0155, 0.017, 0.02], [-0.11, 0.0452, 0.0246, 0.0268, 0.031], [-0.096, 0.0365, 0.0438, 0.0424, 0.06], [-0.072, 0.0248, 0.0626, 0.0602, 0.083], [-0.04, 0.0134, 0.0765, 0.0714, 0.092], ...CROWN]), base: -0.1185,
    nose: [0.68, 0.8, -0.0012, 0.0034, 1.75], wing: [0.0046, 0.0098], mouth: { wide: 0.0236, top: 0.0077, low: 0.0098, out: [0.0034, 0.0046], color: [0.86, 0.43, 0.48], smile: 0.0052, gloss: 0.1 }, chin: [0.0128, 0.0062, 0], cheek: [0.0022, -0.024, -0.0026], ridge: [0.0002, 0.029],
    eye: { y: 0.0064, z: 0.0315, w: 0.0152, up: 0.0061, low: 0.0046, tilt: 0.0024, lash: 1, deep: 0.0048 }, brow: { y: 0.0222, arch: 0.005, fat: 0.0024, from: 0.0135, to: 0.0482 }, ear: 0.88, nape: -0.05, temple: 0.98,
  },
};
/** Grzbiet nosa: jak daleko wystaje i jak jest szeroki. */
const NOSE = curve([[-0.047, 0, 0.0115], [-0.0438, 0.0032, 0.0115], [-0.0405, 0.0128, 0.0108], [-0.0365, 0.0192, 0.0102], [-0.0315, 0.0214, 0.0094], [-0.025, 0.0188, 0.0082], [-0.012, 0.0128, 0.0072], [0, 0.0085, 0.0072], [0.014, 0.0035, 0.009], [0.03, 0, 0.012]]);
/** Usta na szerokości z: linia między wargami i ich brzegi. Kąciki idą lekko w górę. */
function lips(t, z) {
  const { wide, top, low } = t.mouth, u = Math.min(1, z / wide), line = -0.0678 + t.mouth.smile * u * u;
  return { u, line, top: line + top * (1 - u ** 2.2) ** 0.8 + 0.0011 * G(z - 0.0052, 0.0028) * (1 - u) - 0.0011 * G(z, 0.0022), low: line - low * (1 - u * u) ** 0.75 };
}
/** Ile powierzchnia wystaje do przodu ponad gładką czaszkę. z to odległość od środka twarzy. */
function relief(t, y, z) {
  const up = t.nose[3], [tall, wide] = NOSE(clamp(y - up * smooth(-0.02, -0.04, y), -0.047, 0.03)), m = lips(t, z), full = Math.sqrt(Math.max(0, 1 - m.u ** 2)), v = y - up, [wing, out] = t.wing, [broad, jut, cleft] = t.chin, foot = t.base + 0.0225;
  let d = (tall * t.nose[0] + t.nose[2] * G(y + 0.008, 0.011)) * Math.exp(-(Math.abs(z / (wide * t.nose[1])) ** t.nose[4])) + wing * G(z - out, 0.0054) * G(v + 0.037, 0.0058) - 0.0045 * G(z - out * 0.52, 0.0032) * G(v + 0.0425, 0.002); // grzbiet, skrzydełka i dziurki
  d += 0.0036 * G(z, 0.027) * G(y + 0.066, 0.019) + jut * G(z, broad) * G(y - foot, 0.0115) - 0.0026 * G(z, 0.02) * G(y + 0.0825, 0.0046) - cleft * G(z, 0.0032) * G(y - foot, 0.007); // okolica ust, podbródek i dołek nad nim
  d -= 0.0009 * G(z, 0.0028) * G(y + 0.0525, 0.005) + 0.0012 * G(z - (0.0195 + (-0.042 - y) * 0.36), 0.0032) * smooth(-0.038, -0.046, y) * smooth(-0.076, -0.064, y); // rynienka pod nosem i bruzda od nosa do ust
  d += t.ridge[0] * G(z - 0.024, 0.021) * G(y - t.ridge[1], 0.0078) - t.eye.deep * G(z - t.eye.z, 0.0165) * G(y - t.eye.y, 0.0112) - t.cheek[2] * G(z - 0.05, 0.014) * G(y + 0.054, 0.014); // łuk brwiowy, oczodół i zapadnięty policzek
  if (m.u < 1) {
    if (y >= m.line && y < m.top) d += t.mouth.out[0] * full * Math.cos((((y - m.line) / (m.top - m.line)) * PI) / 2);
    else if (y < m.line && y > m.low) d += t.mouth.out[1] * full * Math.sin(PI * (0.3 + (0.7 * (m.line - y)) / (m.line - m.low)));
  }
  return d - 0.0036 * G(y - m.line, 0.0011) * (1 - m.u ** 6) - 0.0012 * G(z - t.mouth.wide, 0.003) * G(y - m.line, 0.003);
}
/** Jak gęsty jest zarost, od 0 do 1: wąsy, bokobrody i broda poniżej linii policzka. a to kąt od przodu. Brzegi rzedną stopniowo. */
function beard(t, y, z, a) {
  const m = lips(t, z), { wide } = t.mouth, over = -0.0478 - 0.0075 * (z / 0.03) ** 2, cheek = a < 0.85 ? -0.0555 - (a - 0.45) * 0.014 : -0.0611 + smooth(0.85, 1.45, a) * 0.075;
  const line = lerp(lerp(over, cheek, smooth(0.024, 0.038, z)), -0.08, smooth(1.5, 1.72, a)), soft = lerp(0.0022, 0.009, smooth(0.5, 0.95, a)), k = smooth(line + soft, line - soft, y) * smooth(2.2, 1.95, a);
  if (z > wide + 0.003) return k;
  const free = y > m.line ? smooth(m.top + 0.0002, m.top + 0.0022, y) : Math.max(smooth(m.low - 0.0022, m.low - 0.006, y), smooth(0.0075, 0.0035, z) * smooth(m.low, m.low - 0.002, y));
  return k * lerp(free, 1, smooth(wide - 0.001, wide + 0.003, z));
}
const tint = (k, r = 1, g = 1, b = 1) => [k * r, k * g, k * b];

/** Dokleja do bryły siatkę punktów z własnym kolorem i numerem części w każdym rogu, więc granice są miękkie. */
function skin(b, grid, closed, flip) {
  const rows = grid.length, cols = grid[0].length, list = grid.flat(), idx = [], g = new THREE.BufferGeometry();
  for (let i = 0; i < rows - 1; i++) for (let j = 0; j < (closed ? cols : cols - 1); j++) { const p = i * cols + j, q = i * cols + ((j + 1) % cols), r = p + cols, s = q + cols; idx.push(...(flip ? [p, q, r, q, s, r] : [p, r, q, q, r, s])); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(list.flatMap(v => v.at), 3)); g.setIndex(idx); g.computeVertexNormals();
  const n = g.attributes.normal;
  for (const i of idx) { const v = list[i], own = [n.getX(i), n.getY(i), n.getZ(i)], k = v.blend ?? 1; b.p.push(...v.at); b.n.push(...(v.normal ? own.map((q, j) => lerp(q, v.normal[j], k)) : own)); b.c.push(...v.color); b.e.push(v.part, 0, v.move ?? 0, v.gloss ?? 0.06); b.s.push(0, 0, 0); }
}
const spread = (stops, k) => stops.slice(0, -1).flatMap(([y, count], i) => { const m = Math.max(1, Math.round(count * k)); return Array.from({ length: m }, (_, q) => y + ((stops[i + 1][0] - y) * q) / m); }).concat(stops.at(-1)[0]);
const cheekbone = (t, y, z, c) => t.cheek[0] * G(z - 0.046, 0.015) * G(y - t.cheek[1], 0.016) * smooth(0, 0.3, c);
/** Jak daleko do przodu sięga twarz w punkcie (y, z). */
function front(t, y, z) {
  const [cx, ahead, side] = t.skull(y), c = Math.sqrt(Math.max(0, 1 - (z / side) ** 2));
  return cx + c * (ahead + cheekbone(t, y, z, c)) + relief(t, y, z) * smooth(0.15, 0.55, c);
}
/** Kierunek, w który patrzy skóra w tym miejscu. */
function facing(t, y, z, side) {
  const q = 0.0009, u = (front(t, y + q, z) - front(t, y - q, z)) / (2 * q), v = (front(t, y, z + q) - front(t, y, z - q)) / (2 * q), L = Math.hypot(1, u, v);
  return [1 / L, -u / L, (-side * v) / L];
}
/** Brzeg oka pod kątem f: 0 to kącik zewnętrzny, w górę górna powieka. k: 0 szpara między powiekami, 1 skraj oczodołu. */
function rim({ w, up, low, tilt }, f, k) {
  const c = Math.cos(f), s = Math.sin(f), arc = (1 - Math.abs(c) ** 2.3) ** 0.85, in0 = [c * w, (s > 0 ? up : -low) * arc + (tilt * c)], out = [c * (w + 0.0062), s * (s > 0 ? up + 0.0082 : low + 0.0072) + tilt * c];
  return [lerp(in0[0], out[0], k), lerp(in0[1], out[1], k)];
}

/** Oko: gałka z tęczówką i źrenicą, powieki i rzęsy. side: 1 prawe, -1 lewe. */
function eye(b, t, side, fine) {
  const e = t.eye, R = 0.0166, X = front(t, e.y, e.z) + 0.0044 - R, n = fine ? 36 : 12, at = (u, v, r = R) => [X + Math.sqrt(Math.max(0, r * r - u * u - v * v)), e.y + v, side * (e.z + u)], ring = (r, k, part, gloss, tone = [1, 1, 1], lift = 0) => Array.from({ length: n }, (_, i) => {
    const f = (i / n) * 2 * PI, u = r * Math.cos(f), v = r * Math.sin(f), dark = part || r > 0.0025 ? 1 - 0.42 * smooth(e.up - 0.0036, e.up + 0.0006, v) : 1; // cień powieki
    return { at: at(u, v, R + lift), part, gloss, color: tint(k * dark, ...tone) };
  });
  const white = [0.88, 0.86, 0.83];
  skin(b, [ring(0.00001, 0.02, 0, 0.9), ring(0.0024, 0.02, 0, 0.9), ring(0.0025, 1.25, IRIS, 0.7), ...(fine ? [ring(0.0043, 0.95, IRIS, 0.7)] : []), ring(0.0058, 0.42, IRIS, 0.7), ring(0.0063, 0.8, 0, 0.5, white), ring(0.0105, 0.98, 0, 0.4, white), ring(0.0152, 0.74, 0, 0.3, [0.92, 0.76, 0.72])], true, side > 0);
  // Odblask światła w oku, zawsze z tej samej strony
  { const [x, y, z] = at(side * 0.0019, 0.002, R + 0.0003), m = fine ? 10 : 4, disc = r => Array.from({ length: m }, (_, i) => ({ at: [x, y + r * Math.sin((i / m) * 2 * PI), z + r * Math.cos((i / m) * 2 * PI)], part: 0, color: [1, 1, 1], normal: [1, 0, 0], move: 0.7 })); skin(b, [disc(0.00001), disc(0.0008)], true, true); }
  // Powieki: od szpary po skraj oczodołu, gdzie wchodzą pod skórę twarzy. Górna niesie w sobie drogę mrugnięcia.
  const steps = fine ? [0, 0.05, 0.12, 0.24, 0.36, 0.48, 0.6, 0.74, 0.88, 1, 1.16] : [0, 0.12, 0.48, 1, 1.2];
  skin(b, steps.map(k => Array.from({ length: n }, (_, i) => {
    const f = (i / n) * 2 * PI, s = Math.sin(f), [u, v] = rim(e, f, k), y = e.y + v, z = e.z + u, lid = at(u, v, R + 0.0013 * smooth(0, 0.1, k))[0], skinX = front(t, y, z) - (k > 1 ? 0.0035 : 0.0003), h = smooth(0.12, 0.86, k);
    const fold = s > 0 ? G(k - 0.5, 0.13) * s : 0, x = lerp(Math.max(lid, skinX - 0.012), skinX, h) - 0.0013 * fold, line = 1 - e.lash * (s > -0.1 ? 0.86 : 0.3) * smooth(0.1 + 0.08 * e.lash, 0.03, k), shade = (1 - 0.2 * fold) * (s > 0 ? 1 - 0.07 * smooth(1, 0.5, k) : 1 - 0.05 * G(k - 0.55, 0.2)), [, down] = rim(e, -f, 0);
    return { at: [x, y, side * z], normal: k > 0.5 ? facing(t, y, z, side) : undefined, blend: smooth(0.5, 0.95, k), part: LID, gloss: 0.08, color: tint((0.86 + clamp((y + 0.11) * 1.4, 0, 0.2)) * line * shade, 1, lerp(0.93, 1, h), lerp(0.93, 1, h)), move: s > 0.01 ? (v - down) * smooth(0.55, 0.12, k) * 0.96 : 0 };
  })), true, side > 0);
}
/** Brew: pasek włosków leżący na łuku brwiowym. */
function brow(b, t, side, fine) {
  const q = t.brow, n = fine ? 22 : 6;
  skin(b, [1, 0.35, -0.35, -1].map(r => Array.from({ length: n + 1 }, (_, i) => {
    const u = i / n, z = lerp(q.from, q.to, u), peak = q.arch * Math.sin(PI * (0.14 + 0.74 * u ** 1.15)) - 0.002 * smooth(0.72, 1, u), wide = q.fat * (0.72 + 0.4 * G(u - 0.3, 0.3)) * smooth(1.12, 0.62, u) * smooth(-0.16, 0.14, u), y = q.y + peak + r * wide;
    return { at: [front(t, y, z) + (Math.abs(r) < 0.5 ? 0.0016 : -0.0004), y, side * z], part: HAIR, gloss: 0.08, color: tint(fine ? 0.52 + 0.2 * ((i * 7) % 5) / 5 : 0.6) }; // brwi są ciemniejsze niż włosy
  })), false, side > 0);
}

/** Głowa od podbródka po czoło, z oczami i brwiami. fine: gęsta siatka do oglądania z bliska. */
export function face(b, t, fine) {
  // Wiersze i kolumny są gęste tam, gdzie są usta, nos i oczy, a rzadkie pod kaskiem i z tyłu.
  const { base, eye: e } = t, ys = spread([[base, 6], [base + 0.0145, 8], [-0.083, 17], [-0.058, 6], [-0.0475, 12], [-0.034, 9], [-0.014, 12], [0.032, 2], [0.085, 0]], fine ? 1 : 0.42), half = fine ? 38 : 13;
  const turn = Array.from({ length: half + 1 }, (_, i) => { const u = i / half; return 0.8 * u + (PI - 0.8) * u ** 4; }), angles = [...turn.slice(1).reverse().map(a => -a), ...turn.slice(0, -1)], up = t.nose[3];
  skin(b, ys.map(y => {
    const [cx, ahead, side, back] = t.skull(y), q = y < base + 0.0145 ? Math.sqrt(Math.max(0, 1 - ((base + 0.0145 - y) / 0.0145) ** 2)) : 1, k = 0.86 + clamp((y + 0.11) * 1.4, 0, 0.2);
    return angles.map(a => {
      const c = Math.cos(a), s = Math.sin(a), z0 = s * side * q, z = Math.abs(z0), w = smooth(0.15, 0.55, c), cheek = cheekbone(t, y, z, c), m = lips(t, z);
      // Pod gałką oczną i powiekami skóra chowa się w głąb.
      const du = z - e.z, dv = y - e.y - (e.tilt * du) / e.w, inside = w > 0.5 ? (du / (e.w + 0.0062)) ** 2 + (dv / (dv > 0 ? e.up + 0.0082 : e.low + 0.0072)) ** 2 : 9, sunk = 0.014 * smooth(1, 0.45, inside), normal = inside < 2.4 && t.skull(y)[2] > z + 0.004 ? facing(t, y, z, Math.sign(z0)) : undefined, blend = smooth(2.4, 1.6, inside);
      const at = [cx + c * ((c > 0 ? ahead : back) * q + cheek) + relief(t, y, z) * w - sunk, y - 0.0024 * G(z, 0.009) * G(y + 0.037, 0.005) * w, z0 + s * cheek];
      const mouth = w > 0.5 && m.u < 1 && y < m.top && y > m.low, hole = w > 0.5 && ((z - t.wing[1] * 0.52) / 0.0034) ** 2 + ((y - up + 0.0424) / 0.0019) ** 2 < 1;
      if (hole) return { at, part: SKIN, color: tint(0.3, 1, 0.8, 0.8) };
      if (mouth) { const deep = 1 - 0.68 * G(y - m.line, 0.0012), [r, g, h] = t.mouth.color; return { at, part: SKIN, color: tint(k * deep, r, g, h), gloss: t.mouth.gloss }; }
      // Lekkie przyciemnienie w załamaniach przy nosie i pod wargą oraz rumieniec na policzkach i nosie.
      const dim = 1 - w * (0.2 * G(z - 0.0186, 0.0028) * G(y + 0.039, 0.007) + 0.14 * G(z, 0.016) * G(y + 0.081, 0.0036) + 0.16 * G(z, 0.012) * G(y + 0.0468, 0.0026)), red = 0.06 * G(z - 0.044, 0.018) * G(y + 0.034, 0.017) + 0.07 * G(z, 0.009) * G(y + 0.033, 0.008);
      const hair = beard(t, y, z, Math.abs(a));
      return { at, normal, blend, part: hair > 0.03 ? BEARD - 0.49 + 0.49 * hair : SKIN, color: tint(k * dim, 1 + red * 0.3, 1 - red, 1 - red), gloss: 0.06 + 0.07 * G(z, 0.007) * G(y + 0.03, 0.01) };
    });
  }), true, false);
  for (const s of [1, -1]) { eye(b, t, s, fine); brow(b, t, s, fine); }
}
/** Punkt na boku głowy na wysokości y, x metrów od środka: tędy biegną paski kasku. */
export function onSide(t, y, x, out = 0.002) { const [cx, ahead, side, back] = t.skull(y), r = x > cx ? ahead : back; return [x, y, side * Math.sqrt(Math.max(0, 1 - ((x - cx) / r) ** 2)) + out]; }

/** Ucho: zawinięty brzeg, grobelka, wgłębienie, skrawek i płatek. side: 1 prawe, -1 lewe. */
export function ear(b, t, side, fine) {
  const around = fine ? 40 : 14, rings = fine ? [0.001, 0.12, 0.24, 0.36, 0.46, 0.55, 0.64, 0.72, 0.8, 0.87, 0.93, 0.98, 1] : [0.001, 0.3, 0.55, 0.72, 0.87, 1], tilt = 0.44, C = Math.cos(tilt), S = Math.sin(tilt), K = t.ear;
  const row = (r, lift) => Array.from({ length: around }, (_, i) => {
    const f = (i / around) * 2 * PI, c = Math.cos(f), s = Math.sin(f), v = r * s * (s > 0 ? 0.0315 : 0.0305), u = r * c * (c > 0 ? 0.0135 : 0.0205) * (1 - 0.34 * smooth(0, 1, -s * r)) - v * 0.2;
    // f: 0 przód, pół obrotu w górę i do tyłu. Zawinięty brzeg biegnie od przodu przez górę po płatek.
    const past = (f + 0.35) % (2 * PI), edge = smooth(0, 0.5, past) * smooth(4.75, 4.0, past), bow = smooth(1.5, 2.2, f) * smooth(4.35, 3.7, f), bowl = G(u - 0.001, 0.0085) * G(v + 0.004, 0.011);
    const h = lift ?? 0.0012 + 0.0052 * G(r - 0.87, 0.1) * edge + 0.0042 * G(r - 0.54, 0.12) * bow - 0.0062 * bowl + 0.0052 * G(u - 0.0112, 0.0034) * G(v + 0.0035, 0.0052) + 0.0028 * G(u + 0.001, 0.0045) * G(v + 0.0145, 0.004) + 0.003 * G(v + 0.0245, 0.0075) * (1 - r * r * 0.7) - 0.003 * smooth(0.93, 1, r);
    const groove = edge * G(r - 0.71, 0.065) * 0.24, k = lift === undefined ? 1.02 - 0.42 * bowl - groove : 0.8;
    return { at: [0.004 + (u * C + h * S) * K, -0.0125 + v * K, side * (0.0812 + (-u * S + h * C) * K)], part: SKIN, color: tint(k, 1, 0.93, 0.91), gloss: 0.08 };
  });
  skin(b, [...rings.map(r => row(r)), row(0.95, -0.0042), row(0.7, -0.011)], true, side < 0);
}

/** Włosy pod kaskiem: od skroni przez kark, z przerwą na uszy. Pasma różnią się odcieniem. */
export function scalp(b, t, fine) {
  const rows = fine ? 16 : 5, cols = fine ? 90 : 20;
  skin(b, Array.from({ length: rows + 1 }, (_, r) => {
    const v = r / rows;
    return Array.from({ length: cols + 1 }, (_, i) => {
      const off = Math.abs((i / cols) * 2 - 1), y = lerp(t.nape + 0.03 * smooth(0.42, 1, off), 0.056, v), [cx, ahead, side, back] = t.skull(y), edge = y < -0.016 ? lerp(2.1, 1.5, smooth(-0.05, -0.016, y)) : lerp(1.5, t.temple, smooth(-0.016, 0.03, y));
      const a = lerp(edge, 2 * PI - edge, i / cols), c = Math.cos(a), s = Math.sin(a), rimmed = Math.min(i, cols - i) / cols, x0 = cx + c * (c > 0 ? ahead : back), cut = G(x0 - 0.003, 0.024) * G(y + 0.012, 0.034), thick = lerp(0.0008 + 0.0088 * smooth(0, 0.1, rimmed) * smooth(0, 0.3, v), -0.004, smooth(0.35, 0.75, cut));
      const lock = Math.sin(a * 31 + y * 60) * 0.09 + Math.sin(a * 73 - y * 40) * (fine ? 0.09 : 0);
      return { at: [cx + c * ((c > 0 ? ahead : back) + thick), y, s * (side + thick)], part: HAIR, gloss: 0.16, color: tint(0.78 + 0.2 * v + lock) };
    });
  }), false, false);
}

/** Fryzury wystające spod kasku. Układ jest pochylony razem z karkiem, więc włosy leżą na plecach. */
const strand = (x, y, z) => 0.92 + 0.1 * Math.sin(z * 420 + y * 34) + 0.06 * Math.sin(z * 910 - y * 60);
const TIE = 0xd7263d;
export const STYLES = {
  tail(b, n, sub) { b.add(loft([[-0.105, -0.03, 0.02, 0.024, 0.02], [-0.135, -0.05, 0.028, 0.032, 0.026], [-0.157, -0.1, 0.028, 0.031, 0.024], [-0.166, -0.16, 0.02, 0.024, 0.018], [-0.164, -0.205, 0.011, 0.014, 0.01], [-0.158, -0.235, 0.003, 0.004, 0.003]].reverse(), n, { sub }), 0xffffff, { tint: 1, soft: 'gladko', gloss: 0.2, shade: strand }).add(cyl(0.022, 0.022, 0.014, 8), TIE, { at: [-0.112, -0.034, 0], rot: [0, 0, 1.1] }); },
  warkocz(b, n, sub) {
    const way = curve([[0, -0.106, -0.034], [0.2, -0.137, -0.064], [0.4, -0.161, -0.104], [0.7, -0.19, -0.172], [1, -0.219, -0.248]]), count = sub > 3 ? 13 : 8, long = 12 / (count - 1);
    if (sub < 4) { const u = [0, 0.25, 0.5, 0.75, 1]; sweep(b, u.map(v => [...way(v), 0]), u.map(v => [0.0165 - 0.006 * v]), 0xffffff, { sides: sub > 1 ? 6 : 4, sub: 1, ref: [0, 0, 1], tint: 1, gloss: 0.1, shade: () => 0.62 }); } // rdzeń: z daleka warkocz ma mniej splotów, a bez rdzenia byłyby między nimi szpary
    for (let i = 0; i < count; i++) { const u = i / (count - 1), [x, y] = way(u), k = 1.06 - u * 0.42, s = i % 2 ? 1 : -1; b.add(ball(0.0185 * k, sub > 3 ? 3 : sub > 1 ? 1 : 0), 0xffffff, { at: [x, y, s * 0.0085 * k], rot: [s * 0.72, 0, -lerp(0.75, 0.38, Math.min(1, u * 3))], scale: [0.8, 1.45 * long ** 0.6, 0.82], tint: 1, soft: true, gloss: 0.18, shade: [0.6, 1.1] }); }
    b.add(cyl(0.0125, 0.0125, 0.014, 8), TIE, { at: [-0.231, -0.277, 0], rot: [0, 0, -0.35] }).add(loft([[-0.25, -0.325, 0.004, 0.006, 0.004], [-0.242, -0.304, 0.0125, 0.015, 0.012], [-0.232, -0.281, 0.009, 0.01, 0.009]], n, { sub }), 0xffffff, { tint: 1, soft: 'gladko', gloss: 0.2, shade: strand });
  },
  kok(b, n, sub) {
    // Zwinięte pasmo: spirala coraz bliżej środka i coraz dalej od głowy
    const m = sub > 3 ? 44 : sub > 1 ? 18 : 9, pts = Array.from({ length: m + 1 }, (_, i) => { const u = i / m, a = u * PI * 4.6 + 0.8, r = lerp(0.0255, 0.003, u ** 0.85); return [-0.121 - 0.021 * u, -0.047 + r * Math.sin(a), r * 1.08 * Math.cos(a)]; });
    sweep(b, pts, pts.map((_, i) => [lerp(0.0138, 0.0115, i / m)]), 0xffffff, { sides: sub > 3 ? 14 : sub > 1 ? 7 : 4, ref: [1, 0, 0], tint: 1, gloss: 0.14, shade: x => 0.6 + clamp((-0.105 - x) * 13, 0, 0.45) });
    b.add(new THREE.TorusGeometry(0.026, 0.004, 4, sub > 1 ? 24 : 9), TIE, { at: [-0.108, -0.037, 0], rot: [0, PI / 2 - 0.1, 0], soft: 'gladko' });
  },
  luzne(b, n, sub) { b.add(loft([[-0.192, -0.246, 0.003, 0.046, 0.003], [-0.186, -0.226, 0.01, 0.068, 0.008], [-0.172, -0.186, 0.016, 0.084, 0.012], [-0.153, -0.142, 0.022, 0.09, 0.016], [-0.129, -0.099, 0.03, 0.09, 0.02], [-0.102, -0.058, 0.04, 0.085, 0.021], [-0.082, -0.02, 0.045, 0.081, 0.02], [-0.076, 0.012, 0.045, 0.078, 0.016]], n * 2, { sub, caps: [0.3, 0.3] }), 0xffffff, { tint: 1, soft: 'gladko', gloss: 0.18, shade: strand }); },
};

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
  const some = turn.filter((_, i) => i % (fine ? 2 : 1) === 0), edge = { sides: fine ? 8 : 4, gloss: 0.4 };
  sweep(b, some.map(f => at(f, top(f), 0.0004)), 0.0021, 0xf4f4f0, edge);
  if (fine) sweep(b, some.map(f => at(f, low(f), 0.0002)), 0.0009, 0x15181b, { ...edge, sides: 5 });
  for (const k of [1, -1]) sweep(b, [at(k * END, 0.022, 0.0006), [0.02, 0.018, k * 0.0885], [-0.012, 0.012, k * 0.0875]], [[0.0042, 0.0018], [0.0032, 0.0016], [0.0026, 0.0016]], 0xf4f4f0, { ...edge, sub: fine ? 3 : 1 });
}
