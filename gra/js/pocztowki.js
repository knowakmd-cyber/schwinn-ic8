// Album pocztówek z miast. Obrazki rysuje ten sam silnik co trasę, z tych samych modeli zabytków.

import * as THREE from 'three';
import { count } from './util.js';
import { h, icon, popup } from './ui.js';
import { BIOMES } from './route.js';
import { bridge, structure } from './budowle.js';
import { model } from './props.js';
import { propMaterial, shared, treeMaterial } from './materials.js';
import { CITIES, CITY_LOOK, LANDMARKS, landmarksOf } from './miasta.js';
import { STORIES, heard } from './ciekawostki.js';
import { cardsOf } from './profile.js';

// ---------- ujęcia ----------
/** Obrót aparatu wokół budowli w stopniach (0 to front), wysokość oka względem budowli i pora. */
const SHOTS = {
  ratusz: [-34, 0.1], katedra: [-30, 0.08], hala: [-24, 0.35], skytower: [28, 0.05], grunwaldzki: [66, 0.3], krasnale: [20, 0.5],
  eiffel: [-30, 0.05, 'wieczor'], triumf: [62, 0.1], notredame: [-32, 0.12], sacre: [-20, 0.1], luwr: [-26, 0.35], moulin: [-24, 0.12, 'noc'],
  wolnosc: [26, 0.12], empire: [32, 0.05, 'wieczor'], chrysler: [-30, 0.06], brooklyn: [64, 0.25, 'wieczor'], flatiron: [36, 0.06], wtc: [-34, 0.05],
  tokyotower: [30, 0.06, 'noc'], skytree: [-28, 0.05, 'noc'], kaminarimon: [66, 0.1, 'noc'], pagoda: [-34, 0.08], hachiko: [30, 0.45], zamek: [-34, 0.12],
};
const MOODS = {
  dzien: { night: 0 },
  wieczor: { night: 0.8, sky: [0x2b3f7c, 0xf0906a, 0xffd39a], sun: [0xffb27a, 1.7], ambient: [0xb9b4e6, 0x8a6f70, 1.25] },
  noc: { night: 1, sky: [0x0d1236, 0x2b2a68, 0x8a4a86], sun: [0x9fb0ff, 0.7], ambient: [0x8d9ae6, 0x4a4468, 1.15] },
};
const straight = { at: (s, p = {}) => Object.assign(p, { x: s, y: 0, z: 0, heading: 0, grade: 0 }) };

let set = null;
function studio() {
  const scene = new THREE.Scene(), sun = new THREE.DirectionalLight(), ambient = new THREE.HemisphereLight(), stage = new THREE.Group();
  const ground = new THREE.Mesh(new THREE.CircleGeometry(4000, 48).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial());
  const c = document.createElement('canvas'); c.width = 4; c.height = 128;
  scene.fog = new THREE.Fog(0xffffff, 100, 900); scene.background = new THREE.CanvasTexture(c); scene.background.colorSpace = THREE.SRGBColorSpace;
  scene.add(sun, ambient, ground, stage);
  return { scene, sun, ambient, ground, stage, sky: c, camera: new THREE.PerspectiveCamera(30, 1.5, 0.3, 5000), flat: propMaterial(), tree: treeMaterial(), bridges: new Map() };
}
const css = c => `#${c.toString(16).padStart(6, '0')}`;
const one = (geo, mat, color = 0xffffff) => { const m = new THREE.InstancedMesh(geo, mat, 1); m.setMatrixAt(0, new THREE.Matrix4()); m.setColorAt(0, new THREE.Color(color)); m.frustumCulled = false; return m; };

/** Rysuje zabytek w rogu płótna gry i zwraca gotowy obrazek. Ekran z albumem zasłania wtedy scenę, więc nic nie miga. */
function draw({ renderer, canvas }, id) {
  const S = (set ??= studio()), { city, how } = LANDMARKS[id], look = CITY_LOOK[city], [turn, lift, when = 'dzien'] = SHOTS[id] ?? [30, 0.1], mood = MOODS[when];
  const [top, mid, low] = mood.sky ?? [look.sky.top, look.sky.mid, look.sky.low], [sunColor, power] = mood.sun ?? [look.sun.color, look.sun.power], [up, down, soft] = mood.ambient ?? [look.ambient.sky, look.ambient.ground, look.ambient.power];
  const g = S.sky.getContext('2d'), fill = g.createLinearGradient(0, 0, 0, 128);
  fill.addColorStop(0, css(top)); fill.addColorStop(0.55, css(mid)); fill.addColorStop(0.86, css(low)); g.fillStyle = fill; g.fillRect(0, 0, 4, 128); S.scene.background.needsUpdate = true;

  const span = how === 'most';
  if (span && !S.bridges.has(id)) S.bridges.set(id, bridge(straight, { s: 0, half: 13, span: 26, depth: 5, style: id }, city));
  const geo = span ? S.bridges.get(id) : structure(id, city), box = new THREE.Box3();
  geo.computeBoundingBox(); box.copy(geo.boundingBox); box.min.y = span ? -4 : 0;
  if (span) { box.min.x = -30; box.max.x = 30; }
  const size = box.getSize(new THREE.Vector3()), wide = Math.max(size.x, size.z), tall = size.y;
  S.stage.clear(); S.stage.add(one(geo, S.flat));
  S.ground.position.y = span ? -4.6 : -0.05; S.ground.material.color.set(span ? 0x5d93b0 : LAWN).multiplyScalar(mood.night ? 0.55 : 1);

  // Aparat cofa się, aż cała budowla mieści się w kadrze.
  const a = (turn * Math.PI) / 180, cam = S.camera, eye = Math.max(1.6, tall * lift), P = new THREE.Vector3(), aim = new THREE.Vector3((box.min.x + box.max.x) / 2, box.min.y + tall * 0.47, (box.min.z + box.max.z) / 2);
  const points = geo.attributes.position, every = Math.max(1, Math.floor(points.count / 900));
  cam.fov = tall > wide * 2.2 ? 42 : 32; cam.near = 0.3;
  for (let d = Math.max(wide, tall) * 0.6; d < 4000; d *= 1.04) {
    cam.position.set(aim.x + Math.sin(a) * d, eye, aim.z - Math.cos(a) * d); cam.lookAt(aim); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    let fits = true;
    for (let i = 0; i < points.count && fits; i += every) { P.fromBufferAttribute(points, i); if (P.y < box.min.y || Math.abs(P.x) > box.max.x + 1) continue; P.project(cam); fits = P.z < 1 && Math.abs(P.x) < 0.9 && Math.abs(P.y) < 0.86; }
    if (fits) { S.far = d; break; }
  }
  // Kilka drzew w tle i po bokach, żeby było widać skalę.
  if (!span) for (let i = 0; i < 9; i++) {
    const t = a + Math.PI + (i - 4) * 0.36 + Math.sin(i * 7.3) * 0.1, R = wide * 0.72 + 7 + (i % 3) * 5, m = one(model('roundTree'), S.tree, look.tint.roundTree[i % look.tint.roundTree.length]);
    m.position.set(aim.x + Math.sin(t) * R, 0, aim.z - Math.cos(t) * R); m.scale.setScalar(Math.min(1.25, 0.6 + wide / 60)); m.rotation.y = i * 2.1; S.stage.add(m);
  }
  S.scene.fog.color.set(low); S.scene.fog.near = S.far + wide; S.scene.fog.far = S.far * 5 + 500;
  S.sun.color.set(sunColor); S.sun.intensity = power; S.sun.position.set(Math.sin(a - 0.85), 0.85, -Math.cos(a - 0.85)); S.ambient.color.set(up); S.ambient.groundColor.set(down); S.ambient.intensity = soft;

  // Wartości wspólne ze światem gry wracają potem na swoje miejsce.
  const full = canvas.width, w = Math.min(600, full), hgt = Math.min(canvas.height, Math.round((w * 2) / 3)), k = renderer.getPixelRatio();
  const keep = ['uNight', 'uCloud', 'uRain', 'uDamp', 'uCold'].map(n => [n, shared[n].value]), copies = ['uSunDir', 'uSkyTint', 'uSunFog', 'uRes', 'uMist', 'uSnow'].map(n => [n, shared[n].value.clone()]);
  shared.uNight.value = mood.night; shared.uCloud.value = shared.uRain.value = shared.uDamp.value = shared.uCold.value = 0; shared.uMist.value.x = 0; shared.uSnow.value.set(0, 0);
  shared.uSunDir.value.copy(S.sun.position).normalize(); shared.uSkyTint.value.set(mid); shared.uSunFog.value.set(low).convertLinearToSRGB(); shared.uRes.value.set(w, hgt);
  cam.aspect = w / hgt; cam.updateProjectionMatrix();
  const out = document.createElement('canvas'); out.width = w; out.height = hgt;
  try {
    renderer.setViewport(0, 0, w / k, hgt / k); renderer.setScissor(0, 0, w / k, hgt / k); renderer.setScissorTest(true);
    renderer.render(S.scene, cam);
    out.getContext('2d').drawImage(canvas, 0, canvas.height - hgt, w, hgt, 0, 0, w, hgt);
  } finally {
    renderer.setScissorTest(false); renderer.setViewport(0, 0, innerWidth, innerHeight);
    for (const [n, v] of keep) shared[n].value = v;
    for (const [n, v] of copies) shared[n].value.copy(v);
  }
  return out.toDataURL('image/jpeg', 0.86);
}
const LAWN = 0x86ad58;

// ---------- kolejka ----------
const ready = new Map();
let line = Promise.resolve();
/** Jeden obrazek na raz, z oddechem między nimi. Gdy ekran zniknie, reszta się nie rysuje. */
function paint(app, id, img) {
  if (ready.has(id)) { img.src = ready.get(id); return; }
  line = line.then(() => new Promise(go => setTimeout(go, 16))).then(() => {
    if (!img.isConnected || app.ride) return;
    if (!ready.has(id)) ready.set(id, draw(app.stage, id));
    img.src = ready.get(id);
  }).catch(e => console.warn('Pocztówka się nie narysowała', id, e.message));
}
const picture = (app, id) => { const img = h('img', { alt: '' }); paint(app, id, img); return h('span.pic', img); };
const dated = day => { const [y, m, d] = day.split('-').map(Number); return `${d}.${String(m).padStart(2, '0')}.${y}`; };

// ---------- ekran ----------
/** Historie, które Halina opowiedziała przy tym zabytku. */
function stories(p, id) {
  const n = heard(p, id), all = STORIES[id].length; if (!n) return null;
  return h('div.historie', h('b', 'Halina opowiadała'), STORIES[id].slice(0, n).map(t => h('p', t)), n < all ? h('small', `Jeszcze ${count(all - n, 'historia czeka', 'historie czekają', 'historii czeka')} na następny przejazd.`) : null);
}
function bigger(app, id) {
  const q = LANDMARKS[id], box = h('div.dialog', { role: 'dialog', 'aria-modal': 'true', 'aria-label': q.name }), close = popup(box);
  box.append(h('div', h('h2', q.name), h('div.postcard', picture(app, id)), h('p', q.line), stories(app.p, id), h('div.actions', h('button.btn.main', { onclick: close }, 'Zamknij'))));
  document.body.append(box); box.querySelector('.btn').focus({ preventScroll: true });
}
const card = (app, id) => {
  const day = app.p.postcards[id], { name, city } = LANDMARKS[id];
  return day ? h('button.postcard', { onclick: () => bigger(app, id) }, picture(app, id), h('b', name), h('small', `${BIOMES[city].name}, ${dated(day)}`))
    : h('div.postcard.none', h('span.pic', icon('pocztowka')), h('b', name), h('small', 'Jeszcze do zdobycia'));
};
/** Pocztówki o podanych numerach obok siebie. */
export const postcards = (app, ids) => h('div.cardgrid', ids.map(id => card(app, id)));
/** Cały album, miasto po mieście, z przyciskiem do trasy. */
export function album(app) {
  const { p } = app, have = Object.keys(p.postcards).length, all = Object.keys(LANDMARKS).length;
  return h('div.album', h('p', have === all ? `Album jest pełny, masz wszystkie ${all} pocztówki.` : have ? `Masz ${count(have, 'pocztówkę', 'pocztówki', 'pocztówek')} z ${all}. Każdy zabytek miniony po raz pierwszy dokłada następną.` : 'Każdy zabytek miniony po raz pierwszy na trasie w mieście dokłada pocztówkę do albumu.'),
    CITIES.map(city => { const { have: n, all: of } = cardsOf(p, city); return h('div.sec', h('div.albumhead', h('h2', BIOMES[city].name), h('span', `${n} z ${of}`), h('button.btn', { onclick: () => app.cityRoute(city) }, 'Jedź do miasta')), postcards(app, landmarksOf(city).map(q => q.id))); }));
}
