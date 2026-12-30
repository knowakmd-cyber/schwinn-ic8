// Zdjęcia profilowe: portret tej samej postaci, którą widać na rowerze, zrobiony w studiu za kulisami.
// Rysuje je to samo płótno co jazdę, w jednej klatce i poza oczami gracza, a gotowe zdjęcie leży w pamięci urządzenia.

import * as THREE from 'three';
import { Peloton } from './cyclists.js';
import { propMaterial } from './materials.js';
import { studio } from './salon.js';
import { h, portrait } from './ui.js';
import { rng } from './util.js';

const SIDE = 400, KEEP = 40, LOOK = 1; // bok zdjęcia w pikselach, ile zdjęć pamięta urządzenie i numer wyglądu: nowy numer robi wszystkie zdjęcia od nowa
const at = (x, y, z, rx, ry, rz) => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')).setPosition(x, y, z);
/** Poza do zdjęcia: prosto, z rękami w dole. Upięte włosy są przełożone na bok, bo z przodu chowałyby się za głową. */
const POSE = {
  tilt: 0.1, neck: [0.036, 0.187, 0.02], hands: [0.05, 0.62], tuck: 0.02,
  hair: { tail: at(0, 0.004, 0, -0.16, 1.1, 0.24), warkocz: at(0, 0.004, 0, -0.42, 1.2, 0.42), kok: at(0, 0.03, 0, 0, 0.95, 0), luzne: at(0.012, 0, 0, 0, 0, 0.42) },
};

// ---------- pamięć ----------
const db = () => new Promise((ok, no) => { const q = indexedDB.open('szprycha-portrety', 1); q.onupgradeneeded = () => q.result.createObjectStore('portrety', { keyPath: 'key' }); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
async function run(mode, fn) {
  const d = await db();
  return new Promise((ok, no) => { const tx = d.transaction('portrety', mode), q = fn(tx.objectStore('portrety')); tx.oncomplete = () => { d.close(); ok(q?.result); }; tx.onabort = tx.onerror = () => { d.close(); no(tx.error); }; });
}
const memory = {
  async read(key) { return (await run('readonly', s => s.get(key)))?.pic; },
  async write(key, pic) {
    await run('readwrite', s => s.put({ key, pic, at: Date.now() }));
    const all = await run('readonly', s => s.getAll()); if (all.length <= KEEP) return;
    all.sort((a, b) => a.at - b.at); await run('readwrite', s => { for (const q of all.slice(0, all.length - KEEP)) s.delete(q.key); });
  },
};

// ---------- studio ----------
/** Tło jak na zdjęciu z długiego obiektywu: niebo, rozmyte drzewa i plamy słońca między liśćmi. */
function backdrop() {
  const c = document.createElement('canvas'), n = c.width = c.height = 256, g = c.getContext('2d'), r = rng(21), sky = g.createLinearGradient(0, 0, 0, n);
  for (const [k, q] of [[0, '#a9cfe6'], [0.42, '#d6e8ea'], [0.62, '#b9cfa6'], [1, '#6f9562']]) sky.addColorStop(k, q);
  g.fillStyle = sky; g.fillRect(0, 0, n, n);
  const spot = (x, y, s, q, a) => { const f = g.createRadialGradient(x, y, 0, x, y, s); f.addColorStop(0, `rgba(${q},${a})`); f.addColorStop(0.72, `rgba(${q},${a * 0.8})`); f.addColorStop(1, `rgba(${q},0)`); g.fillStyle = f; g.fillRect(x - s, y - s, s * 2, s * 2); };
  for (let i = 0; i < 46; i++) spot(r.range(-20, n + 20), r.range(96, 250), r.range(24, 58), r.pick(['86,130,78', '112,152,88', '66,108,70', '140,170,98']), 0.34);
  for (let i = 0; i < 26; i++) spot(r.range(0, n), r.range(40, 190), r.range(5, 15), r.pick(['255,246,214', '236,246,210', '255,255,255']), r.range(0.16, 0.4));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
class Studio {
  constructor(stage) {
    this.stage = stage;
    const scene = (this.scene = new THREE.Scene()); scene.background = backdrop();
    this.camera = new THREE.PerspectiveCamera(11.6, 1, 0.5, 6);
    this.riders = new Peloton(scene, propMaterial({}, 'kolarz'), { max: 1, blobs: false, fine: true }); this.riders.only = 'postac';
    scene.traverse(o => { if (o.isInstancedMesh) o.castShadow = o.receiveShadow = true; });
    const key = new THREE.DirectionalLight(0xfff0dc, 2.7), rim = new THREE.DirectionalLight(0xdcecff, 3), s = key.shadow; key.position.set(2.9, 3.4, -1.5); rim.position.set(-1.8, 2.9, 2.8); key.target.position.set(0, 1.6, 0);
    key.castShadow = true; s.mapSize.set(1024, 1024); s.bias = -0.0004; s.normalBias = 0.006; s.radius = 3; Object.assign(s.camera, { left: -0.45, right: 0.45, top: 0.45, bottom: -0.45, near: 1, far: 8 });
    scene.add(key, key.target, rim, new THREE.HemisphereLight(0xfaf4f2, 0xb0a090, 1.4));
    this.rider = { x: 0, y: 0, z: 0, heading: 0, pitch: 0, lean: 0, crank: 0, wheel: 0, stand: 0, look: 0, pose: POSE };
  }
  /** Ustawia postać i aparat. Aparat stoi trochę z boku, a oczy patrzą w obiektyw. */
  #place(kit) {
    const { camera: c, rider } = this, turn = 0.5, far = 2.05, eye = [-0.03, 1.728, 0];
    Object.assign(rider, kit, { gear: null, look: turn * 0.7 }); this.riders.update([rider]);
    c.position.set(eye[0] + Math.cos(turn) * far, eye[1] + 0.03, eye[2] + Math.sin(turn) * far); c.lookAt(...eye);
  }
  ready(kit) { this.#place(kit); return studio(this.stage.renderer, () => this.stage.renderer.compileAsync(this.scene, this.camera)); }
  shoot(kit) {
    const { renderer } = this.stage, { width, height } = renderer.domElement, k = renderer.getPixelRatio(), px = Math.min(width, height, SIDE * 2), n = px / k;
    this.#place(kit);
    renderer.setViewport(0, height / k - n, n, n); renderer.setScissor(0, height / k - n, n, n); renderer.setScissorTest(true);
    studio(renderer, () => renderer.render(this.scene, this.camera));
    const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = SIDE; g.imageSmoothingQuality = 'high'; g.drawImage(renderer.domElement, 0, 0, px, px, 0, 0, SIDE, SIDE);
    renderer.setScissorTest(false); renderer.setViewport(0, 0, width / k, height / k);
    // W rogu ma być niebo. Gdy go nie ma, karta graficzna zgubiła obraz i takiego zdjęcia nie wolno zapamiętać.
    return g.getImageData(3, 3, 1, 1).data[2] > 120 ? new Promise(ok => c.toBlob(ok, 'image/webp', 0.92)) : Promise.resolve(null);
  }
}

// ---------- zamówienia ----------
let stage = null, room = null, busy = false;
const done = new Map(), jobs = new Map(); // gotowe adresy zdjęć i zamówienia w toku
const keyOf = ({ color, helmet, body }) => [LOOK, color, helmet, ...Object.keys(body).sort().map(k => body[k])].join('|');
export const attach = s => { stage = s; room = null; busy = false; };
/** Zdjęcie osoby w tym stroju: od razu, gdy jest gotowe, a inaczej obietnica. */
function order(kit) {
  const key = keyOf(kit); if (done.has(key)) return done.get(key);
  if (!jobs.has(key)) { const job = { kit, key }; job.promise = new Promise(ok => { job.ok = ok; }); jobs.set(key, job); memory.read(key).catch(() => null).then(pic => { if (pic) finish(job, pic); else job.shoot = true; }); }
  return jobs.get(key).promise;
}
function finish(job, pic) { const url = URL.createObjectURL(pic); done.set(job.key, url); jobs.delete(job.key); job.ok(url); }
/** Wołane w pętli obrazu tuż przed rysowaniem ekranu, poza jazdą. Naraz powstaje jedno zdjęcie. */
export function develop() {
  if (busy || !stage) return;
  const job = [...jobs.values()].find(j => j.shoot); if (!job) return;
  const go = () => { job.lit = true; busy = false; };
  try {
    if (job.lit) { jobs.delete(job.key); room.shoot(job.kit).then(pic => { if (!pic) return; finish(job, pic); memory.write(job.key, pic).catch(() => {}); }); } else { busy = true; (room ??= new Studio(stage)).ready(job.kit).then(go, go); }
  } catch (e) { console.error(e); stage = null; } // bez zdjęcia zostaje rysunek
}
/** Kółko ze zdjęciem. Zanim zdjęcie powstanie, stoi w nim rysunek tej samej osoby. */
export function face(kit, eyes) {
  const pic = order(kit), img = url => h('img', { src: url, alt: '', draggable: 'false' }), el = h('span.face', { 'aria-hidden': 'true' }, typeof pic === 'string' ? img(pic) : portrait(kit, eyes));
  if (typeof pic !== 'string') pic.then(url => { const i = img(url); i.decode().catch(() => {}).then(() => el.replaceChildren(i)); });
  return el;
}
