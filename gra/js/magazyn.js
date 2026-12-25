// Pamięć urządzenia widziana przez zapis na serwerze: osoby, szczegóły jazd, zdjęcia i samo połączenie.
// W aplikacji na Androida podmienia się ten plik, a chmura.js zostaje bez zmian.

import * as P from './profile.js';
import { photos } from './zdjecia.js';

const LINK = 'szprycha.chmura.v1'; // adres i kod serwera leżą poza profilem, żeby nie trafiły do kopii postępu
const asUrl = blob => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); r.readAsDataURL(blob); });

export const store = {
  people: P.people, load: P.load, fill: P.fill, put: P.put, add: P.add,
  async remove(id) { await photos.clear(id).catch(() => {}); await P.erase(id); },
  rows: ride => P.loadSamples(ride).catch(() => null),
  shots: id => photos.list(id),
  dropShot: q => photos.drop(q),
  /** Zdjęcie jako tekst. Null, gdy jeszcze się wywołuje. */
  async shotOut({ who, pic, ...rest }) { return pic instanceof Blob ? JSON.stringify({ ...rest, pic: await asUrl(pic) }) : null; },
  async shotIn(id, { pic, ...rest }) { await photos.add({ ...rest, who: id, pic: await (await fetch(pic)).blob() }); },
  link() { try { return JSON.parse(localStorage.getItem(LINK)); } catch { return null; } },
  setLink(link) { try { link ? localStorage.setItem(LINK, JSON.stringify(link)) : localStorage.removeItem(LINK); } catch (e) { console.error(e); } },
};
