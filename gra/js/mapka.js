// Mapka prawdziwego miejsca do menu: te same dane, z których powstaje świat 3D, narysowane z góry w jednej skali, północ u góry.

import { Ink } from './miejsca.js';

const AREA = { 1: '#b9cf95', 2: '#93b272', 11: '#c3cf9a', 3: '#a5c97e', 4: '#c98f74', 5: '#a7bfae', 9: '#e6d8b0', 10: '#cbb18e', 8: '#7fb3cc', 12: '#7fb3cc', 13: '#7fb3cc', 6: '#c9cac8', 7: '#d9d3c6' };
const ROOF = ['#b8674a', '#9a5644', '#836250', '#7d8087', '#a3a29f', '#b9b7b0', '#7ba796'];
const last = new Map(); // dane rozkodowane raz na miejsce
function shapes(P) {
  if (last.has(P.id)) return last.get(P.id);
  const D = P.data, out = { areas: [], ways: [], tram: [], homes: [] }; let k = new Ink(D.areas);
  while (k.more) { const kind = k.num(); out.areas.push([kind, k.line()]); }
  k = new Ink(D.ways); while (k.more) { const code = k.num(); k.num(); const wide = k.num() / 10; out.ways.push([code, wide, k.line()]); }
  k = new Ink(D.tram); while (k.more) out.tram.push(k.line());
  k = new Ink(D.houses); while (k.more) { for (let i = 0; i < 3; i++) k.num(); const tone = k.num(); for (let i = 0; i < 3; i++) k.num(); const loops = []; let n = k.num(); while (n--) { const p = []; let m = k.num(); while (m--) { p.push(k.pt()); k.num(); } loops.push(p); } out.homes.push([tone, loops]); }
  const wet = q => +(AREA[q[0]] === AREA[8]); out.areas.sort((a, b) => wet(a) - wet(b)); last.set(P.id, out); return out;
}

/** Rysuje okolicę, pętlę i podpisy. small: mała mapka na karcie, bez podpisów. */
export function drawPlace(canvas, route, { width, height, small = false }) {
  const P = route.place, S = shapes(P), ratio = Math.min(devicePixelRatio || 1, 2), g = canvas.getContext('2d'), loop = Array.from({ length: Math.ceil(P.length / 8) }, (_, i) => P.on(i * 8));
  canvas.width = Math.max(1, Math.round(width * ratio)); canvas.height = Math.max(1, Math.round(height * ratio)); g.scale(ratio, ratio);
  const xs = loop.map(q => q[0]), zs = loop.map(q => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs), pad = small ? 14 : 26, k = Math.min((width - pad * 2) / (x1 - x0), (height - pad * 2) / (z1 - z0)), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const X = x => width / 2 + (x - cx) * k, Z = z => height / 2 + (z - cz) * k, trace = (line, shut) => { line.forEach(([x, z], i) => (i ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z)))); if (shut) g.closePath(); };
  g.fillStyle = '#d3dcb9'; g.fillRect(0, 0, width, height); g.lineJoin = g.lineCap = 'round';
  for (const [kind, line] of S.areas) { g.fillStyle = AREA[kind] ?? AREA[1]; g.beginPath(); trace(line, true); g.fill(); }
  for (const [codes, color, least] of [[[1, 2], '#efe9dc', small ? 0 : 0.7], [[0, 3], '#fff', small ? 0.8 : 1.6]]) { if (!least) continue; g.strokeStyle = color; for (const [code, wide, line] of S.ways) { if (!codes.includes(code)) continue; g.lineWidth = Math.max(least, wide * k); g.beginPath(); trace(line); g.stroke(); } }
  g.strokeStyle = '#7b7f86'; g.lineWidth = small ? 0.5 : 0.9; g.beginPath(); for (const line of S.tram) trace(line); g.stroke();
  for (const [tone, loops] of S.homes) { g.fillStyle = ROOF[tone] ?? ROOF[4]; g.beginPath(); for (const p of loops) trace(p, true); g.fill('evenodd'); }
  for (const [w, color] of small ? [[6, '#14211d'], [3.4, '#ffc400']] : [[8.5, '#14211d'], [5, '#ffc400']]) { g.lineWidth = w; g.strokeStyle = color; g.beginPath(); trace(loop, true); g.stroke(); }
  const [sx, sz] = loop[0], r = small ? 6 : 10; g.fillStyle = '#fff'; g.beginPath(); g.arc(X(sx), Z(sz), r, 0, 7); g.fill(); g.fillStyle = '#1f8a4c'; g.beginPath(); g.arc(X(sx), Z(sz), r * 0.72, 0, 7); g.fill();
  if (small) return;
  const px = Math.max(14, Math.min(24, width / 34)); g.font = `700 ${px}px ${getComputedStyle(document.documentElement).getPropertyValue('--head') || 'sans-serif'}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.strokeStyle = 'rgba(255,255,255,.92)'; g.lineWidth = px / 4.5; g.fillStyle = '#14211d';
  for (const [name, x, z] of P.labels) { const half = g.measureText(name).width / 2 + 6, a = Math.min(width - half, Math.max(half, X(x))), b = Math.min(height - px, Math.max(px, Z(z))); g.strokeText(name, a, b); g.fillText(name, a, b); }
}
