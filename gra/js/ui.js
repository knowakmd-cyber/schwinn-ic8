// Budowanie elementów, ikony, odznaki, profil trasy i wykresy.

import { clamp, clock, lerp, num } from './util.js';
import { LOOK } from './look.js';
import { drawPlace } from './mapka.js';

/** Krótkie słowa nie zostają na końcu wiersza, a liczba nie rozstaje się ze swoją jednostką. */
export const tidy = text => text.replace(/(^|[\s(„])([aiouwz]) (?=\S)/gi, '$1$2\u00a0').replace(/(\d) (?=(?:minut\p{L}?|km|m|W|min|s|h|kg|ms|obr|kcal|pkt)(?![\p{L}\d]))/gu, '$1\u00a0').replace(/\bok\. (?=\d)/g, 'ok.\u00a0').replace(/ × (?=\d)/g, '\u00a0×\u00a0');

/** h('button.btn.main', { onclick }, 'Jedź') */
export function h(spec, props, ...kids) {
  if (props === null || typeof props !== 'object' || props instanceof Node || Array.isArray(props)) { kids.unshift(props); props = {}; }
  const [tag, ...cls] = spec.split('.');
  const el = document.createElement(tag || 'div');
  if (cls.length) el.className = cls.join(' ');
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style') for (const [a, b] of Object.entries(v)) a.startsWith('--') ? el.style.setProperty(a, b) : (el.style[a] = b);
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v);
  }
  for (const kid of kids.flat(3)) if (kid !== null && kid !== undefined && kid !== false) el.append(typeof kid === 'string' ? tidy(kid) : kid);
  return el;
}

const PATHS = {
  fajerwerk: '<path d="M11 1.500h2v6h-2Zm0 15h2v6h-2ZM1.500 11h6v2h-6Zm15 0h6v2h-6ZM5.300 3.900l4.200 4.200-1.400 1.400-4.200-4.200Zm13.400 0 1.400 1.400-4.200 4.200-1.400-1.400ZM3.900 18.700l4.200-4.200 1.400 1.400-4.200 4.200Zm16.200 0-1.400 1.400-4.200-4.200 1.400-1.400ZM12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z"/>',
  bruk: '<path d="M2 5h8v4H2Zm10 0h10v4H12ZM2 10.500h4v4H2Zm6 0h8v4H8Zm10 0h4v4h-4ZM2 16h8v4H2Zm10 0h10v4H12Z"/>',
  radar: '<path d="M12 4A10 10 0 0 0 2 14c0 1.800.500 3.500 1.300 5h17.400c.800-1.500 1.300-3.200 1.300-5A10 10 0 0 0 12 4Zm5 4.500-3 6.300a2.100 2.100 0 1 1-2-1.300Z" fill-rule="evenodd"/>',
  droga: '<path d="M8 21 10.4 3h3.2L16 21h-3v-4h-2v4Zm3-7h2v-3h-2Zm.3-6h1.4V5.500h-1.400Z" fill-rule="evenodd"/>',
  kalendarz: '<path d="M6 2h2.600v2h6.800V2H18v2h3v18H3V4h3Zm-.500 8v9.500h13V10Zm2 2h3v2.600h-3Zm5 0h3v2.600h-3Zm-5 4h3v2.200h-3Z" fill-rule="evenodd"/>',
  gora: '<path d="m2 19 6.500-12 4 6.500 2.500-3.500 7 9Z"/>',
  szczyt: '<path d="M2 20 11 7v0h1v0l10 13Zm9-13V2l6 2-5 2v1Z"/>',
  klucz: '<path d="M21.500 6.200 18 9.700l-3.700-.200-.100-3.600 3.500-3.500a6.200 6.200 0 0 0-7.900 7.800l-7.200 7.200a2.850 2.850 0 0 0 4 4l7.200-7.200a6.200 6.200 0 0 0 7.700-8Z"/>',
  kolo: '<path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 3a7 7 0 1 1 0 14 7 7 0 0 1 0-14Zm-1 1v4.800L7 8.500l-1 1.700 4 1.800-4 1.800 1 1.700 4-2.300V18h2v-4.800l4 2.300 1-1.700-4-1.800 4-1.800-1-1.700-4 2.300V6Z" fill-rule="evenodd"/>',
  plomien: '<path d="M12.500 2c1 4-4.500 6-4.500 11 0 0-1.500-.800-1.500-3C4.800 11.600 4 13.600 4 15.500 4 19.500 7.500 22 12 22s8-2.700 8-7c0-5-5-7-7.500-13Zm-.300 11c.800 2 2.800 2.800 2.800 4.800a3 3 0 0 1-6 0c0-2 2.400-2.600 3.200-4.800Z" fill-rule="evenodd"/>',
  grupa: '<path d="M12 4a3 3 0 1 1 0 6 3 3 0 0 1 0-6ZM5.500 6.500a2.300 2.300 0 1 1 0 4.600 2.300 2.300 0 0 1 0-4.600Zm13 0a2.300 2.300 0 1 1 0 4.600 2.300 2.300 0 0 1 0-4.600ZM12 11.500c3.300 0 5.500 2 5.500 5V20h-11v-3.500c0-3 2.200-5 5.500-5ZM5 12.500c.500 0 1 .100 1.400.200C5.500 13.700 5 15 5 16.500V19H1.500v-3c0-2.200 1.400-3.500 3.500-3.500Zm14 0c2.100 0 3.500 1.300 3.500 3.500v3H19v-2.500c0-1.500-.500-2.800-1.400-3.800.400-.100.900-.200 1.400-.200Z"/>',
  duch: '<path d="M12 2.500a7.500 7.500 0 0 1 7.500 7.500v11.500l-2.500-2-2.500 2-2.500-2-2.500 2-2.500-2-2.500 2V10A7.500 7.500 0 0 1 12 2.500ZM9.300 8.500a1.500 1.700 0 1 0 0 3.400 1.500 1.700 0 0 0 0-3.400Zm5.400 0a1.500 1.700 0 1 0 0 3.400 1.500 1.700 0 0 0 0-3.400Z" fill-rule="evenodd"/>',
  kawa: '<path d="M4 8h13v2h1.500a3.500 3.500 0 0 1 0 7h-1.900A5 5 0 0 1 12 20H9a5 5 0 0 1-5-5Zm13 4v3h1.500a1.500 1.500 0 0 0 0-3ZM7 2h1.800c-1 1.500.700 2.500-.300 4.500H6.700c1-2-.700-3 .300-4.500Zm4.500 0h1.800c-1 1.500.700 2.500-.300 4.500h-1.800c1-2-.700-3 .300-4.500Z" fill-rule="evenodd"/>',
  serce: '<path d="M12 21.500 3.300 12.700A5.700 5.700 0 0 1 11.300 4.600L12 5.300l.700-.700a5.700 5.700 0 0 1 8 8.100Z"/>',
  zegar: '<path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm-1.200 4.500h2.400v5l3.600 2.200-1.200 2-4.800-2.900Z" fill-rule="evenodd"/>',
  mapa: '<path d="m2 5 6-2 8 2.500L22 3v16l-6 2.500L8 19l-6 2Zm6.800.500v11.300l6.400 2V7.500Z" fill-rule="evenodd"/>',
  kompas: '<path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm5 5-3 7-7 3 3-7Z" fill-rule="evenodd"/>',
  blyskawica: '<path d="M14 1 4 14h6l-1 9 11-14h-7Z"/>',
  zajac: '<path d="M8.500 1.500c2 1 3.200 4 3.500 6.500.300-2.500 1.500-5.500 3.500-6.500 1 2.500.300 6-1 8.300 2 1 3.300 2.900 3.300 5.200 0 3.700-2.600 7-5.800 7s-5.800-3.300-5.800-7c0-2.300 1.300-4.200 3.300-5.200-1.300-2.300-2-5.800-1-8.300ZM9.800 13.500a1.100 1.100 0 1 0 0 2.200 1.100 1.100 0 0 0 0-2.200Zm4.400 0a1.100 1.100 0 1 0 0 2.200 1.100 1.100 0 0 0 0-2.200Z" fill-rule="evenodd"/>',
  obrot: '<path d="M12 3a9 9 0 0 1 8.500 6h-3.300A6 6 0 0 0 6.200 10.500L9 12 2.500 15 2 7.500l1.800 1A9 9 0 0 1 12 3Zm0 18a9 9 0 0 1-8.500-6h3.300a6 6 0 0 0 11-1.500L15 12l6.500-3 .500 7.500-1.800-1A9 9 0 0 1 12 21Z"/>',
  fala: '<path d="M1 12h4l2.500-8 4 16 3.500-12 2 4h6v2.600h-7.600l-.700-1.400L11.500 24 7.400 9.500l-.700 5.100H1Z"/>',
  flaga: '<path d="M4 2h2.500v1.500H20l-3 5 3 5H6.500V22H4Z"/>',
  podium: '<path d="M9 6h6v15H9ZM2 11h6v10H2Zm14 3h6v7h-6ZM12 1l1 2h2l-1.500 1.300.500 2L12 5.200 10 6.300l.500-2L9 3h2Z"/>',
  puchar: '<path d="M7 2h10v2h4c0 5-1.500 7.500-5 8-.700 1.400-1.600 2.200-3 2.600V18h4v3H7v-3h4v-3.400c-1.400-.400-2.300-1.200-3-2.600-3.500-.500-5-3-5-8h4Zm0 4H5.100c.200 2 .800 3.200 2.100 3.700A17 17 0 0 1 7 6Zm10 0c0 1.500-.100 2.700-.200 3.700 1.300-.500 1.900-1.700 2.100-3.700Z" fill-rule="evenodd"/>',
  schody: '<path d="M2 17h5v-4h5V9h5V5h5v16H2Z"/>',
  strzalka: '<path d="m12 2 8 8h-5v5H9v-5H4Zm-3 15h6v2H9Zm0 3h6v2H9Z"/>',
  tarcza: '<path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 3a7 7 0 1 1 0 14 7 7 0 0 1 0-14Zm0 3.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7Z" fill-rule="evenodd"/>',
  moneta: '<path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 5 1.500 3.300 3.500.400-2.600 2.400.700 3.500-3.100-1.800-3.100 1.800.700-3.500L7 10.700l3.500-.400Z" fill="#ffc400" fill-rule="evenodd"/>',
  pauza: '<path d="M6 4h4.500v16H6Zm7.500 0H18v16h-4.500Z"/>',
  rozjazd: '<path d="M10.700 22v-7.200L5 9.100V12H3V5h7v2H6.900l5.100 5.100L17.100 7H14V5h7v7h-2V9.100l-5.700 5.700V22Z"/>',
  stozek: '<path d="M10.300 2h3.400l1.500 5H8.800ZM8.200 9h7.600l1.500 5H6.700ZM6.100 16h11.800l.900 3H22v3H2v-3h3.200Z"/>',
  aparat: '<path d="M8.500 3h7l1.500 3H22v15H2V6h5Zm3.500 5a5.500 5.500 0 1 0 0 11 5.500 5.500 0 0 0 0-11Zm0 2.400a3.100 3.100 0 1 1 0 6.200 3.100 3.100 0 0 1 0-6.200Z" fill-rule="evenodd"/>',
  kamera: '<path d="M2 6h12v4l7-4v12l-7-4v4H2Z"/>',
  ustawienia: '<path d="M4 5h16v2.400H4Zm0 5.800h16v2.400H4Zm0 5.800h16V19H4ZM7 4h3v4.400H7Zm7 5.800h3v4.400h-3ZM9 15.600h3V20H9Z"/>',
  wstecz: '<path d="M14.500 4 6 12l8.500 8 2-2.100L10.200 12l6.300-5.900Z"/>',
  bluetooth: '<path d="M11 1.500 18 7l-5 5 5 5-7 5.500V14l-4.300 4L5 16.300 9.500 12 5 7.700 6.700 6 11 10Zm2 4.200V10l2.200-2.600Zm0 8.300v4.300l2.200-1.700Z" fill-rule="evenodd"/>',
  pelny: '<path d="M3 3h7v2.500H5.500V10H3Zm11 0h7v7h-2.500V5.500H14ZM3 14h2.500v4.500H10V21H3Zm15.500 0H21v7h-7v-2.500h4.500Z"/>',
  wiatr: '<path d="M2 8h11a2 2 0 1 0-2-2H8.500A4.500 4.500 0 1 1 13 10.500H2Zm0 4.500h15a4 4 0 1 1-4 4h2.500a1.500 1.500 0 1 0 1.500-1.500H2ZM2 17h8v2.500H2Z"/>',
  piorko: '<path d="M21 2C12 2 5 7 5 15l-3 6 1.500 1 3-5c8 1 14-4 14.500-15Zm-5 5-8 8-.200-2C8.300 9.500 11.500 7.500 16 7Z" fill-rule="evenodd"/>',
  gwiazda: '<path d="m12 1.500 3.200 6.800 7.300 1-5.300 5.200 1.300 7.400L12 18.300l-6.500 3.600 1.300-7.400L1.500 9.300l7.300-1Z"/>',
  pocztowka: '<path d="M1.500 4h21v16h-21Zm2.200 2.200v11.600h16.600V6.200Zm10.600 1.600h4.400v4.600h-4.400ZM5.300 8h7v1.900h-7Zm0 3.600h7v1.900h-7Zm0 3.600h10v1.500h-10Z" fill-rule="evenodd"/>',
  zel: '<path d="M8 2h8v3l2 3v14H6V8l2-3Zm4 8-3 5h2.500v4l3.500-5.500h-2.500Z" fill-rule="evenodd"/>',
};
export function icon(name, color = 'currentColor') {
  const box = document.createElement('div');
  box.innerHTML = `<svg viewBox="0 0 24 24" fill="${color}" aria-hidden="true">${PATHS[name] ?? ''}</svg>`;
  return box.firstChild;
}

const TIER = ['#aab4b0', '#b0703c', '#8d9aa3', '#dba000', '#1f8a4c', '#1f6fd1', '#d7263d'];
/** Emaliowana przypinka: kolor mówi, który to stopień. */
export function pin(name, tier) {
  const c = TIER[Math.min(tier, 6)], box = document.createElement('div'), on = tier > 0;
  box.innerHTML = `<svg class="pin" viewBox="0 0 48 48" aria-hidden="true"><path d="M24 1.500 42.500 10v17C42.500 37 34 43.500 24 46.500 14 43.500 5.500 37 5.500 27V10Z" fill="${on ? c : '#e3e9e6'}"/><path d="M24 5.200 39.200 12.200v14.600C39.200 34.900 32.300 40.300 24 43 15.700 40.300 8.800 34.900 8.800 26.800V12.200Z" fill="none" stroke="${on ? '#fff' : '#c3ccc8'}" stroke-width="1.300" opacity="${on ? 0.85 : 1}"/><g transform="translate(12.500 11.500) scale(.96)" fill="${on ? '#fff' : '#a3afaa'}">${PATHS[name] ?? ''}</g></svg>`;
  return box.firstChild;
}
const MEDAL = ['#c6cfcb', '#b0703c', '#98a5ad', '#e0a100'];
export function medal(level) {
  const box = document.createElement('div'), c = MEDAL[level];
  box.innerHTML = `<svg class="medal" viewBox="0 0 48 48" aria-hidden="true"><path d="M13 1h9l5 15-8 4Zm22 0h-9l-5 15 8 4Z" fill="#d7263d"/><circle cx="24" cy="31" r="15.500" fill="${c}"/><circle cx="24" cy="31" r="11.800" fill="none" stroke="#fff" stroke-width="1.500" opacity=".75"/>${level ? `<text x="24" y="37" text-anchor="middle" font-family="Barlow Condensed,sans-serif" font-weight="700" font-size="17" fill="#fff">${4 - level}</text>` : ''}</svg>`;
  return box.firstChild;
}

// ---------- portret ----------
const mix = (a, b, t) => [16, 8, 0].reduce((v, s) => v + (Math.round(lerp((a >> s) & 255, (b >> s) & 255, t)) << s), 0), tone = c => `#${c.toString(16).padStart(6, '0')}`;
/** Mały portret osoby: ten sam kask, koszulka, twarz i fryzura, co na rowerze. Upięte włosy mają pasma i czerwoną gumkę, żeby nikt nie wziął ich za kropkę. */
export function portrait({ color, helmet, body: { sex, skin, hair, tail, beard = 0, glasses = true, accent = 0xffffff } }, eyes = 0x6b4529) {
  const style = tail === true ? 'kucyk' : tail || 'krotka', woman = sex === 'k', H = tone(hair), S = tone(skin), low = tone(mix(skin, 0x3a1a10, 0.24)), light = ((hair >> 16) + ((hair >> 8) & 255) + (hair & 255)) / 3, line = tone(light < 120 ? mix(hair, 0xffd9b0, 0.32) : mix(hair, 0x3a2412, 0.38));
  const thin = `fill="none" stroke="${line}" stroke-width="1.700" stroke-linecap="round"`, TIE = '#d7263d', both = d => `${d}<g transform="matrix(-1 0 0 1 100 0)">${d}</g>`;
  const back = { luzne: `<path d="M30 38C20 54 21 74 23 91H77C79 74 80 54 70 38Z" fill="${H}"/>${both(`<path d="M28 52C25 64 25.500 78 27 89M32.500 60C31 70 31 80 32 88" ${thin}/>`)}`,
    kok: `<path d="M60 40C70 42 75 45 77 49L70 68 60 62Z" fill="${H}"/><path d="M69 49C76 44 86 48 87.500 57 88.500 66 80 71.500 72 68.500 68 64 67 54 69 49Z" fill="${H}"/><path d="M71.500 52C78 48 85 53 84.500 60M71 57.500C76 53.500 81.500 57.500 80.500 63.500M71.500 63C74.500 60.500 77.500 62.500 76.500 66.500" ${thin}/>` }[style] ?? '';
  const front = { kucyk: `<path d="M65 50C78 44 89 52 90 66 91 78 86 87 78 94 80 83 79 74 74 67 71 63 68 61 65 60Z" fill="${H}"/><path d="M73 53C82 56 86 66 83.500 82M72 58C78 62 82 70 81.500 80" ${thin}/><path d="M70.500 48.500 69.500 61.500" stroke="${TIE}" stroke-width="4" stroke-linecap="round"/>`,
    warkocz: `${[0, 1, 2, 3, 4].map(i => { const x = 69 + i * 1.6, y = 58 + i * 6.6, r = 6.6 - i * 0.55, s = i % 2 ? 1 : -1; return `<ellipse cx="${(x + s * 1.6).toFixed(1)}" cy="${y.toFixed(1)}" rx="${r.toFixed(1)}" ry="4.900" transform="rotate(${s * -32} ${x.toFixed(1)} ${y.toFixed(1)})" fill="${H}" stroke="${line}" stroke-width="1.300"/>`; }).join('')}<path d="M73 91.500 77.500 90.300" stroke="${TIE}" stroke-width="4" stroke-linecap="round"/><path d="M73.500 93.500 78.500 92.200 79 101H75Z" fill="${H}"/>`,
    kok: `<path d="M68.500 48.500C72 53 72 60 68.500 65.500" fill="none" stroke="${TIE}" stroke-width="3" stroke-linecap="round"/>` }[style] ?? '';
  const side = style === 'krotka' ? `<path d="M32 38V53L35.300 48.500 37 38Z" fill="${H}"/>` : `<path d="M31 38C28.500 47 29 57 32.500 63 34.500 55 36.500 47 41 40Z" fill="${H}"/>`;
  const look = glasses ? `<path d="M32 45.500Q50 42 68 45.500C68 55 59 56.500 53.500 55.500 51.500 51.500 48.500 51.500 46.500 55.500 41 56.500 32 55 32 45.500Z" fill="#17384a"/><path d="M37 47.300 43.500 46.600 40 53.200Z" fill="#7fd0dc" opacity=".55"/>`
    : both(`<path d="M38 45.500Q42 43.500 46 45.500" fill="none" stroke="${tone(mix(hair, 0x201510, 0.3))}" stroke-width="1.600" stroke-linecap="round"/><ellipse cx="42.300" cy="50.500" rx="3.200" ry="2.400" fill="#fff"/><circle cx="42.300" cy="50.500" r="2" fill="${tone(eyes)}"/>`);
  const box = document.createElement('div');
  box.innerHTML = `<svg viewBox="0 0 100 100" aria-hidden="true">${back}<path d="M8 102C9 85 22 79 41 76H59C78 79 91 85 92 102Z" fill="${tone(color)}"/><path d="M42 62V78Q50 87 58 78V62Z" fill="${low}"/><path d="M40.500 75Q50 88 59.500 75L62.500 78Q50 94 37.500 78Z" fill="${tone(accent)}" stroke="rgba(20,33,29,.18)" stroke-width=".8"/>`
    + `${both(`<ellipse cx="32.500" cy="51" rx="3" ry="4.800" fill="${low}"/>`)}<path d="M33 38C32 ${woman ? '58 40 72.500 50 72.500 60 72.500 68 58' : '60 38 73.500 50 73.500 62 73.500 68 60'} 67 38Z" fill="${S}"/>${both(`<path d="M33.500 46 41.500 70.500" stroke="#1c1f22" stroke-width="1.300" opacity=".75"/>${side}`)}`
    + `${beard > 0 && !woman ? `<path d="M33.300 52C34.500 67 40.500 74.500 50 74.500 59.500 74.500 65.500 67 66.700 52 63.500 60 57.500 60.500 50 60.500 42.500 60.500 36.500 60 33.300 52Z" fill="${H}" opacity="${(0.35 + 0.6 * beard).toFixed(2)}"/>` : ''}<path d="M48.300 58.300Q50 59.600 51.700 58.300" fill="none" stroke="${low}" stroke-width="1.500" stroke-linecap="round"/>`
    + `${woman ? `<path d="M45 64.300Q47.500 62.700 50 63.700 52.500 62.700 55 64.300 50 68.800 45 64.300Z" fill="${tone(mix(skin, 0xb5283c, 0.62))}"/>` : `<path d="M45.800 65Q50 67.200 54.200 65" fill="none" stroke="${tone(mix(skin, 0x6a2a22, 0.6))}" stroke-width="1.800" stroke-linecap="round"/>`}`
    + `${look}<path d="M27 43C25 22 36 11 50 11S75 22 73 43C66 38.800 58 37 50 37S34 38.800 27 43Z" fill="${tone(helmet)}" stroke="rgba(20,33,29,.32)" stroke-width="1.200"/><path d="M47.700 14.500h4.600l-.500 17h-3.600Z" fill="#25302d"/>${both('<path d="M39 17.500 43.500 15.400 43.800 31.800 37.400 33.200C36.300 27 37 21.500 39 17.500Z" fill="#25302d"/>')}${front}</svg>`;
  return box.firstChild;
}

// ---------- trasa ----------
/** Stromość jednym kolorem, od jasnego do ciemnego. Zjazdy i płaskie są neutralne. */
const GRADES = [[0.015, '#8fa39b'], [0.03, '#ffc9a3'], [0.045, '#ff9f66'], [0.06, '#f2703a'], [0.08, '#cf4720'], [0.1, '#96270f'], [0.13, '#6d1736'], [1, '#3f1038']];
export const gradeColor = g => GRADES.find(([max]) => g <= max)[1];

// ---------- liczba z przyciskami − i + ----------
/** Przytrzymany przycisk powtarza krok coraz szybciej, więc zmiana o dwadzieścia nie wymaga dwudziestu dotknięć. */
function stepButton(sign, label, step, disabled) {
  let timer = 0, held = false;
  const stop = () => clearTimeout(timer);
  const repeat = wait => { timer = setTimeout(() => { if (!b.isConnected || b.disabled) return; held = true; step(); repeat(Math.max(50, wait * 0.88)); }, wait); };
  const b = h('button.btn', {
    'aria-label': label, disabled, onpointerdown: () => { held = false; stop(); timer = setTimeout(() => repeat(130), 320); },
    onpointerup: stop, onpointerleave: stop, onpointercancel: stop, oncontextmenu: e => e.preventDefault(),
    onclick: () => { stop(); if (!held) step(); held = false; },
  }, sign);
  return b;
}
export const stepper = (value, change, { big = false, less = 'Mniej', more = 'Więcej', disabled = false } = {}) =>
  h(`div.stepper${big ? '.big' : ''}`, stepButton('−', less, () => change(-1), disabled), value, stepButton('+', more, () => change(1), disabled));

// ---------- okna nad ekranem ----------
const windows = [];
let onWindows = null;
/** Kto chce wiedzieć, że okno się otworzyło albo zamknęło. */
export const watchWindows = fn => { onWindows = fn; };
export const topWindow = () => windows.at(-1) ?? null;
/** Pokazuje okno. Zwraca funkcję, która je zamyka. cancel: co zrobić, gdy zamknie je przycisk wstecz albo Escape. */
export function popup(box, cancel = null) {
  const w = { cancel: () => { close(); cancel?.(); } };
  const close = () => { const i = windows.indexOf(w); if (i < 0) return; windows.splice(i, 1); box.remove(); onWindows?.(); };
  windows.push(w); document.body.append(box); onWindows?.();
  return close;
}

export function drawProfile(canvas, route, { height, width } = {}) {
  const ratio = Math.min(devicePixelRatio || 1, 2), w = width ?? canvas.clientWidth, hgt = height ?? canvas.clientHeight;
  canvas.width = Math.max(1, Math.round(w * ratio)); canvas.height = Math.max(1, Math.round(hgt * ratio));
  const g = canvas.getContext('2d');
  g.scale(ratio, ratio);
  let lo = Infinity, hi = -Infinity;
  for (let s = 0; s <= route.length; s += 20) { const y = route.heightAt(s); lo = Math.min(lo, y); hi = Math.max(hi, y); }
  const span = Math.max(hi - lo, 28), Y = y => hgt - 5 - ((y - lo) / span) * (hgt - 14), step = 3;
  for (let x = 0; x < w; x += step) {
    const a = (x / w) * route.length, b = (Math.min(x + step, w) / w) * route.length;
    g.fillStyle = gradeColor(route.gradeAt((a + b) / 2));
    g.beginPath(); g.moveTo(x, hgt); g.lineTo(x, Y(route.heightAt(a))); g.lineTo(x + step + 0.4, Y(route.heightAt(b))); g.lineTo(x + step + 0.4, hgt); g.fill();
  }
  for (const p of [...route.sprints, ...route.sectors]) {
    g.fillStyle = p.type === 'bruk' ? '#7a5a3c' : '#1f6fd1';
    g.fillRect((p.s0 / route.length) * w, hgt - 5, Math.max(4, ((p.s1 - p.s0) / route.length) * w), 5);
  }
  for (const f of route.forks) { const x = (f.s / route.length) * w, y = Y(route.heightAt(f.s)); g.fillStyle = '#ffc400'; g.fillRect(x - 1, y - 9, 2, hgt); g.beginPath(); g.moveTo(x, y - 17); g.lineTo(x + 6, y - 11); g.lineTo(x, y - 5); g.lineTo(x - 6, y - 11); g.fill(); }
}

/** Plan trasy z lotu ptaka na tle w kolorach krainy. */
export function drawMap(canvas, route, { width, height, small = false }) {
  if (route.place) return drawPlace(canvas, route, { width, height, small });
  const ratio = Math.min(devicePixelRatio || 1, 2), look = LOOK[route.biome], css = v => `#${v.toString(16).padStart(6, '0')}`;
  canvas.width = width * ratio; canvas.height = height * ratio;
  const g = canvas.getContext('2d');
  g.scale(ratio, ratio);
  g.fillStyle = css(look.ground.a); g.fillRect(0, 0, width, height);
  const seed = route.seed % 997;
  for (let i = 0; i < 26; i++) {
    const a = Math.sin(seed + i * 12.9) * 43758.5, b = Math.sin(seed + i * 78.2) * 12543.1, fx = a - Math.floor(a), fy = b - Math.floor(b);
    g.fillStyle = css(i % 3 ? look.ground.b : look.ground.field); g.globalAlpha = 0.55;
    g.beginPath(); g.ellipse(fx * width, fy * height, 30 + fy * 90, 14 + fx * 40, fx * 3, 0, 7); g.fill();
  }
  g.globalAlpha = 1;
  if (look.sea) { g.fillStyle = css(look.sea.deep); g.beginPath(); g.moveTo(0, 0); g.lineTo(width, 0); for (let x = width; x >= 0; x -= 12) g.lineTo(x, height * 0.2 + Math.sin(x / 40 + seed) * 9); g.fill(); }
  const pts = [], p = {};
  for (let s = 0; s <= route.length; s += Math.max(10, route.length / 700)) { route.at(s, p); pts.push([p.x, p.z]); }
  const x0 = pts[0][0], x1 = pts.at(-1)[0], zs = pts.map(q => q[1]), z0 = Math.min(...zs), z1 = Math.max(...zs);
  // Skala w poprzek jest większa, żeby zakręty było widać.
  const pad = 30, kx = (width - pad * 2) / (x1 - x0), top = look.sea ? height * 0.36 : 30, kz = Math.min((height - top - 26) / Math.max(z1 - z0, 1), kx * 3);
  const X = q => pad + (q[0] - x0) * kx, Z = q => top + (height - top - 26) / 2 + (q[1] - (z0 + z1) / 2) * kz;
  g.lineJoin = g.lineCap = 'round';
  g.strokeStyle = look.night ? '#3f4fae' : '#5aa7c4'; g.lineWidth = 7;
  for (const q of route.rivers) { g.beginPath(); for (let v = -900; v <= 900; v += 60) g.lineTo(X([q.x - q.sin * v + 60 * Math.sin(v / 210 + q.phase)]), Z([0, q.z + q.cos * v])); g.stroke(); }
  for (const [lw, color] of [[9, '#14211d'], [5, '#fff']]) { g.lineWidth = lw; g.strokeStyle = color; g.beginPath(); pts.forEach((q, i) => (i ? g.lineTo(X(q), Z(q)) : g.moveTo(X(q), Z(q)))); g.stroke(); }
  for (const [q, c] of [[pts[0], '#1f8a4c'], [pts.at(-1), '#14211d']]) { g.fillStyle = '#fff'; g.beginPath(); g.arc(X(q), Z(q), 11, 0, 7); g.fill(); g.fillStyle = c; g.beginPath(); g.arc(X(q), Z(q), 8, 0, 7); g.fill(); }
}

// ---------- wykresy ----------
const NS = 'http://www.w3.org/2000/svg';
const s = (tag, attrs, text) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); if (text !== undefined) e.textContent = text; return e; };
const niceStep = range => { const p = 10 ** Math.floor(Math.log10(range || 1)); return [0.2, 0.5, 1, 2].map(k => k * p).find(k => range / k <= 5) ?? p * 5; };

function frame(W, H, lo, hi, pad, unit) {
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img' }), Y = v => H - pad.b - ((v - lo) / (hi - lo || 1)) * (H - pad.t - pad.b);
  const st = niceStep(hi - lo);
  for (let v = Math.ceil(lo / st) * st; v <= hi + 1e-6; v += st) {
    svg.append(s('line', { x1: pad.l, x2: W - pad.r, y1: Y(v), y2: Y(v), stroke: '#d5dcd8', 'stroke-width': 1 }), s('text', { x: pad.l - 8, y: Y(v) + 4, 'text-anchor': 'end' }, num(v, st % 1 ? 1 : 0)));
  }
  if (unit) svg.append(s('text', { x: pad.l - 8, y: 12, 'text-anchor': 'end' }, unit));
  return { svg, Y };
}
function withTip(box, svg, W, points, show) {
  const tip = h('div.tip', { hidden: true }), line = s('line', { y1: 18, stroke: '#14211d', 'stroke-width': 1, opacity: 0 });
  svg.append(line); box.append(svg, tip);
  const move = e => {
    const r = svg.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * W;
    const p = points.reduce((a, b) => (Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a));
    line.setAttribute('x1', p.x); line.setAttribute('x2', p.x); line.setAttribute('y2', p.base); line.setAttribute('opacity', 0.35);
    tip.textContent = show(p); tip.hidden = false;
    tip.style.left = `${clamp((p.x / W) * 100, 14, 86)}%`; tip.style.top = `${(p.y / svg.viewBox.baseVal.height) * r.height}px`;
  };
  svg.addEventListener('pointermove', move); svg.addEventListener('pointerdown', move);
  svg.addEventListener('pointerleave', () => { tip.hidden = true; line.setAttribute('opacity', 0); });
  return box;
}
const table = (head, rows) => h('details', h('summary', 'Pokaż liczby'), h('table', h('thead', h('tr', head.map((t, i) => h(i ? 'th.r' : 'th', t)))), h('tbody', rows.map(r => h('tr', r.map((t, i) => h(i ? 'td.r' : 'td', t)))))));

/** Linia w czasie: points [{ label, value, goal }]. goal jest nieobowiązkowy i daje drugą, przerywaną linię.
 *  Gdy oś nie jest czasem, punkt ma też x, tick (czy go podpisać), dot (czy zaznaczyć) i guess (wartość szacowana, linia przerywana). */
export function lineChart(points, { unit, digits = 0, label, head = 'Data', ticks = 0 }) {
  const W = 640, H = 250, pad = { l: 46, r: 58, t: 22, b: 30 };
  const aim = points.some(p => p.goal !== undefined), vs = points.flatMap(p => (p.goal === undefined ? [p.value] : [p.value, p.goal])), min = Math.min(...vs), max = Math.max(...vs), room = Math.max((max - min) * 0.25, max * 0.06);
  const { svg, Y } = frame(W, H, Math.max(0, min - room), max + room, pad, unit);
  svg.setAttribute('aria-label', label);
  const x0 = points[0].x, share = i => (x0 === undefined ? i / (points.length - 1) : (points[i].x - x0) / (points.at(-1).x - x0)), guess = points.some(p => p.guess), show = p => `${p.guess ? 'ok. ' : ''}${num(p.value, digits)}`;
  const X = i => (points.length === 1 ? (pad.l + W - pad.r) / 2 : pad.l + 12 + share(i) * (W - pad.l - pad.r - 12));
  const at = points.map((p, i) => ({ ...p, x: X(i), y: Y(p.value), base: H - pad.b }));
  if (aim) svg.append(s('path', { d: at.filter(p => p.goal !== undefined).map((p, i) => `${i ? 'L' : 'M'}${p.x} ${Y(p.goal)}`).join(''), fill: 'none', stroke: 'var(--ink-2)', 'stroke-width': 2, 'stroke-dasharray': '5 4', 'stroke-linejoin': 'round' }));
  const line = (from, more = {}) => svg.append(s('path', { d: from.map((p, i) => `${i ? 'L' : 'M'}${p.x} ${p.y}`).join(''), fill: 'none', stroke: 'var(--series-1)', 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', ...more }));
  if (guess) { const a = at.findIndex(p => !p.guess), b = at.findLastIndex(p => !p.guess); for (const part of [at.slice(0, a + 1), at.slice(b)]) if (part.length > 1) line(part, { 'stroke-dasharray': '5 6' }); line(at.slice(a, b + 1)); } else line(at);
  at.forEach((p, i) => { if (p.dot ?? (at.length <= 14 || i === at.length - 1)) svg.append(s('circle', { cx: p.x, cy: p.y, r: 4.5, fill: 'var(--series-1)', stroke: '#fff', 'stroke-width': 2 })); });
  // ticks: co który punkt podpisać, licząc od początku. Bez tego podpisy liczą się od ostatniego punktu.
  const every = ticks || Math.ceil(at.length / 6);
  at.forEach((p, i) => { if (p.tick ?? (ticks ? i : at.length - 1 - i) % every === 0) svg.append(s('text', { x: p.x, y: H - 9, 'text-anchor': 'middle' }, p.label)); });
  const last = at.at(-1);
  svg.append(s('text', { x: last.x + 10, y: last.y + 5, class: 'val' }, num(last.value, digits)));
  return h('div', guess ? h('div.legend', h('span', h('i', { style: { '--c': 'var(--series-1)' } }), 'Zmierzone'), h('span', h('i.plan', { style: { '--c': 'var(--series-1)' } }), 'Szacunek')) : aim ? h('div.legend', h('span', h('i', { style: { '--c': 'var(--series-1)' } }), 'Twoja moc'), h('span', h('i.plan'), 'Cel')) : null,
    withTip(h('div.chart'), svg, W, at, p => `${head === 'Data' ? '' : `${head} `}${p.label}: ${show(p)} ${unit}${p.goal === undefined ? '' : `, cel ${num(p.goal, digits)} ${unit}`}`),
    table(aim ? [head, `Moc (${unit})`, `Cel (${unit})`] : [head, unit], points.map(p => [p.label, show(p), ...(aim ? [p.goal === undefined ? '' : num(p.goal, digits)] : [])])));
}

/** Mała linia bez osi, do karty. Te same liczby stoją obok niej w tekście, więc czytnik ekranu ją pomija. */
export function sparkline(values) {
  const W = 240, H = 56, min = Math.min(...values), max = Math.max(...values), room = Math.max((max - min) * 0.25, max * 0.06, 0.1), lo = Math.max(0, min - room), hi = max + room;
  const at = values.map((v, i) => [2 + (i / Math.max(1, values.length - 1)) * (W - 9), H - 2 - ((v - lo) / (hi - lo)) * (H - 8)]), [x, y] = at.at(-1), svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'iskra', 'aria-hidden': 'true' });
  svg.append(s('line', { x1: 0, x2: W, y1: H - 1, y2: H - 1, stroke: '#d5dcd8', 'stroke-width': 1 }), s('path', { d: at.map(([a, b], i) => `${i ? 'L' : 'M'}${a.toFixed(1)} ${b.toFixed(1)}`).join(''), fill: 'none', stroke: 'var(--series-1)', 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }), s('circle', { cx: x.toFixed(1), cy: y.toFixed(1), r: 4.5, fill: 'var(--series-1)', stroke: '#fff', 'stroke-width': 2 }));
  return svg;
}

/** Słupki tygodni; ptaszek nad słupkiem oznacza osiągnięty cel. */
export function barChart(points, { unit, label }) {
  const W = 640, H = 250, pad = { l: 46, r: 12, t: 22, b: 30 };
  const { svg, Y } = frame(W, H, 0, Math.max(...points.map(p => p.value * 1.15), 10), pad, unit);
  svg.setAttribute('aria-label', label);
  const slot = (W - pad.l - pad.r) / points.length, bw = Math.min(24, slot - 6), base = H - pad.b;
  const at = points.map((p, i) => ({ ...p, x: pad.l + slot * (i + 0.5), y: Y(p.value), base }));
  at.forEach((p, i) => {
    const hgt = base - p.y, r = Math.min(4, hgt);
    if (hgt > 0.5) svg.append(s('path', { d: `M${p.x - bw / 2} ${base}V${p.y + r}q0-${r} ${r}-${r}h${bw - 2 * r}q${r} 0 ${r} ${r}V${base}Z`, fill: 'var(--series-1)' }));
    if (p.done) svg.append(s('text', { x: p.x, y: p.y - 6, 'text-anchor': 'middle', class: 'val' }, '✓'));
    if ((at.length - 1 - i) % 2 === 0) svg.append(s('text', { x: p.x, y: H - 9, 'text-anchor': 'middle' }, p.label));
  });
  return h('div', withTip(h('div.chart'), svg, W, at, p => `Tydzień od ${p.label}: ${num(p.value)} ${unit}`), table(['Tydzień od', unit], points.map(p => [p.label, num(p.value)])));
}

/** Dwie serie obok siebie, np. rekord wszech czasów i ostatni miesiąc. */
export function pairChart(labels, a, b, { unit, names, label }) {
  const W = 640, H = 260, pad = { l: 46, r: 12, t: 26, b: 30 }, base = H - pad.b, bw = 24;
  const { svg, Y } = frame(W, H, 0, Math.max(...a, ...b, 10) * 1.1, pad, unit);
  svg.setAttribute('aria-label', label);
  const slot = (W - pad.l - pad.r) / labels.length, X = i => pad.l + slot * (i + 0.5);
  const bar = (x, v, color) => { if (v > 0) svg.append(s('path', { d: `M${x} ${base}V${Y(v) + 4}q0-4 4-4h${bw - 8}q4 0 4 4V${base}Z`, fill: color }), s('text', { x: x + bw / 2, y: Y(v) - 6, 'text-anchor': 'middle', class: 'val' }, num(v))); };
  labels.forEach((t, i) => { bar(X(i) - bw - 1, a[i], 'var(--series-1)'); bar(X(i) + 1, b[i], 'var(--series-2)'); svg.append(s('text', { x: X(i), y: H - 9, 'text-anchor': 'middle' }, t)); });
  const at = labels.map((t, i) => ({ x: X(i), y: Y(Math.max(a[i], b[i])) - 14, base, i }));
  return h('div', h('div.legend', h('span', h('i', { style: { '--c': 'var(--series-1)' } }), names[0]), h('span', h('i', { style: { '--c': 'var(--series-2)' } }), names[1])),
    withTip(h('div.chart'), svg, W, at, p => `${labels[p.i]}: ${num(a[p.i])} W, ostatnio ${num(b[p.i])} W`), table(['Czas', ...names], labels.map((t, i) => [t, num(a[i]), num(b[i])])));
}

export const blaze = route => h(`span.blaze.${route.blaze.id}`, { title: route.blaze.name });
export const meter = (share, cls = '') => h(`div.meter${cls ? `.${cls}` : ''}`, h('i', { style: { transform: `scaleX(${clamp(share, 0, 1)})` } }));
export { clock, lerp };
