// Skrytka na tablecie dla połączenia z Tempo: klucz dostępu, kolejka i potwierdzenia, w bazie osobnej od jazd i profili.
// Dzięki temu klucz nie trafia do kopii postępu ani na serwer zapisu. W aplikacji na Androida podmienia się ten plik, a tempo.js zostaje bez zmian.

import * as P from './profile.js';

const NAME = 'szprycha-tempo', LINKS = 'polaczenia', ITEMS = 'wpisy';
const open = () => new Promise((ok, no) => {
  const q = indexedDB.open(NAME, 1), late = setTimeout(() => no(new Error('skrytka nie odpowiada')), 8000);
  q.onupgradeneeded = () => { q.result.createObjectStore(LINKS); q.result.createObjectStore(ITEMS); };
  q.onsuccess = () => { clearTimeout(late); ok(q.result); }; q.onerror = () => { clearTimeout(late); no(q.error); };
});
/** Jedna transakcja na obu zbiorach. job(połączenia, wpisy, set) ustala wynik przez set, a obietnica spełnia się dopiero po trwałym zapisie. */
async function work(mode, job) {
  const d = await open();
  return new Promise((ok, no) => {
    const tx = d.transaction([LINKS, ITEMS], mode, { durability: 'strict' }); let out;
    tx.oncomplete = () => { d.close(); ok(out); }; tx.onabort = () => { d.close(); no(tx.error ?? new Error('skrytka: przerwany zapis')); };
    job(tx.objectStore(LINKS), tx.objectStore(ITEMS), v => { out = v; });
  });
}
const all = id => IDBKeyRange.bound(`${id}/`, `${id}/~`);

export const vault = {
  /** Identyfikator połączenia tej osoby. Leży obok profilu i znika razem z nim, więc nowa osoba z tym samym numerem nie dostanie cudzego połączenia. */
  mark: id => P.tempoId(id), setMark: (id, v) => P.setTempoId(v, id),
  /** Profil prosto z pamięci tabletu, a nie z gry: tylko to, co się zapisało. */
  person: id => P.load(id),
  /** Próbki jazdy. Null, gdy ich nie ma, a undefined, gdy dopiero się zapisują. */
  async rows(ride) { await P.samplesSaved(); const list = await P.loadSamples(ride); return list ?? (P.parked(ride) ? undefined : null); },

  link: id => work('readonly', (a, b, set) => { a.get(id).onsuccess = e => set(e.target.result ?? null); }),
  setLink: link => work('readwrite', a => { a.put(link, link.profileId); }),
  /** Zmienia połączenie, o ile jeszcze istnieje. Zwraca nowe albo null. */
  changeLink: (id, fn) => work('readwrite', (a, b, set) => { set(null); a.get(id).onsuccess = e => { const l = e.target.result; if (!l) return; const n = fn(l); a.put(n, id); set(n); }; }),
  entries: id => work('readonly', (a, b, set) => { b.getAll(all(id)).onsuccess = e => set(e.target.result); }),
  /** Dopisuje jazdę do kolejki, jeśli jej tam nie ma. Pakiet raz zapisany już się nie zmienia, także gdy dwie karty robią to naraz. */
  add: item => work('readwrite', (a, b, set) => {
    set(null); const key = `${item.profileId}/${item.rideId}`;
    a.get(item.profileId).onsuccess = e => { if (e.target.result) b.get(key).onsuccess = f => { if (!f.target.result) b.put(item, key); set(f.target.result ?? item); }; };
  }),
  change: (id, ride, fn) => work('readwrite', (a, b, set) => {
    set(null); const key = `${id}/${ride}`;
    a.get(id).onsuccess = e => { if (e.target.result) b.get(key).onsuccess = f => { const x = f.target.result; if (!x) return; fn(x); b.put(x, key); set(x); }; };
  }),
  drop: id => work('readwrite', (a, b) => { a.delete(id); b.delete(all(id)); }),
  /** Zostawia tylko połączenia, do których przyznaje się któraś osoba z tego urządzenia. */
  async clean() {
    if (indexedDB.databases && !(await indexedDB.databases()).some(d => d.name === NAME)) return; // kto nie używa Tempo, nie dostaje pustej bazy
    await work('readwrite', (a, b) => { a.getAllKeys().onsuccess = e => { const known = new Set(P.people().map(x => P.tempoId(x.id))); for (const id of e.target.result) if (!known.has(id)) { a.delete(id); b.delete(all(id)); } }; });
  },
};
