// Zapis gry Szprycha. Działa na Twoim darmowym koncie Cloudflare i trzyma tam osiągi wszystkich osób.
// Nic nie trzeba ustawiać: pierwsze urządzenie, które się połączy, zakłada kod dostępu, a kolejne muszą go podać.
// Serwer nie zagląda do danych. Zna tylko nazwę wpisu, jego wersję i krótki opis, na przykład liczbę jazd.

const GAME = 'https://knowakmd-cyber.github.io';
const PAGE = `${GAME}/schwinn-ic8/gra/`;
const MOST = 1_900_000; // najdłuższy wpis, w znakach
const KEY = /^(osoba\/[a-z0-9]{8,24}|(jazda|zdjecie)\/[a-z0-9]{8,24}\/\d{10,16})$/;
const HEADERS = {
  'Access-Control-Allow-Origin': GAME, 'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE', 'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-Opis',
  'Access-Control-Expose-Headers': 'X-Wersja', 'Access-Control-Max-Age': '86400', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', 'Referrer-Policy': 'no-referrer',
};

const send = (data, status = 200) => Response.json(data, { status, headers: HEADERS });
const plain = code => String(code ?? '').replace(/[^a-z0-9]/gi, '').toUpperCase();
async function digest(code) {
  const sum = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`szprycha:${plain(code)}`));
  return Array.from(new Uint8Array(sum), b => b.toString(16).padStart(2, '0')).join('');
}

/** Strona widoczna po otwarciu adresu serwera w przeglądarce. */
const page = (host, taken) => `<!doctype html><html lang="pl"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Zapis Szprychy</title>
<style>body{font:1.15rem/1.5 system-ui,sans-serif;color:#14211d;background:#eef2ef;display:grid;place-items:center;min-height:100vh;margin:0}main{background:#fff;border-radius:.5rem;padding:2rem;max-width:30rem;margin:1rem}h1{margin:0 0 .5rem;font-size:1.8rem;line-height:1.2}a{display:inline-block;background:#ffc400;color:#14211d;font-weight:700;text-decoration:none;padding:.9rem 1.5rem;border-radius:.4rem}</style>
<main><h1>Zapis Szprychy działa</h1><p>${taken ? 'Serwer jest już połączony z grą. Na kolejnym urządzeniu gra poprosi o kod. Znajdziesz go tam, gdzie zapis już działa: Ustawienia, Zapis na serwerze.' : 'Otwórz tę stronę na tablecie, na którym jeździsz, i dotknij przycisku. Dotychczasowe osiągi trafią na serwer.'}</p>
<p><a href="${PAGE}#zapis=${host}">Połącz z grą</a></p></main></html>`;

export default {
  fetch(request, env) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: HEADERS });
    return env.ZAPIS.get(env.ZAPIS.idFromName('dom')).fetch(request);
  },
};

/** Jedna mała baza dla całego domu. Zapytania wykonuje po kolei, więc dwa urządzenia nie nadpiszą sobie danych. */
export class Zapis {
  constructor(ctx) {
    this.sql = ctx.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS wpisy (klucz TEXT PRIMARY KEY, wersja INTEGER NOT NULL, czas INTEGER NOT NULL, opis TEXT, dane TEXT)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS kod (id INTEGER PRIMARY KEY, skrot TEXT NOT NULL)');
  }
  rows(query, ...args) { return this.sql.exec(query, ...args).toArray(); }
  /** Skrót kodu dostępu. Samego kodu serwer nie przechowuje. */
  get lock() { return (this.known ??= this.rows('SELECT skrot FROM kod WHERE id = 1')[0]?.skrot ?? null); }

  async fetch(request) {
    try { return await this.answer(request); } catch (e) { console.error(e); return send({ error: 'serwer' }, 500); }
  }
  async answer(request) {
    const { method } = request, url = new URL(request.url), path = url.pathname;
    if (path === '/' && method === 'GET') return new Response(page(url.host, Boolean(this.lock)), { headers: { ...HEADERS, 'Content-Type': 'text/html; charset=utf-8' } });

    const code = request.headers.get('Authorization')?.replace(/^Bearer /, '');
    if (plain(code).length < 12) return send({ error: 'kod' }, 401);
    const sum = await digest(code);
    if (path === '/polacz' && method === 'POST') {
      const fresh = !this.lock;
      if (fresh) { this.sql.exec('INSERT INTO kod (id, skrot) VALUES (1, ?)', sum); this.known = sum; }
      return this.lock === sum ? send({ app: 'szprycha', nowy: fresh }) : send({ error: 'kod' }, 401);
    }
    if (this.lock !== sum) return send({ error: 'kod' }, 401);

    if (path === '/lista' && method === 'GET') return send({ wpisy: this.rows('SELECT klucz, wersja, opis, dane IS NULL AS pusty FROM wpisy').map(r => [r.klucz, r.wersja, r.opis, r.pusty]) });
    const key = url.searchParams.get('k') ?? '';
    if (path !== '/wpis' || !KEY.test(key)) return send({ error: 'adres' }, 404);
    if (method === 'GET') {
      const row = this.rows('SELECT wersja, dane FROM wpisy WHERE klucz = ?', key)[0];
      return row?.dane ? new Response(row.dane, { headers: { ...HEADERS, 'Content-Type': 'text/plain', 'X-Wersja': String(row.wersja) } }) : send({ error: 'brak' }, 404);
    }
    if (method === 'PUT') {
      const data = await request.text(), based = Number(url.searchParams.get('v') ?? 0), note = request.headers.get('X-Opis');
      if (!data || data.length > MOST || note?.length > 2000) return send({ error: 'rozmiar' }, 413);
      // Zapis przechodzi tylko wtedy, gdy urządzenie widziało ostatnią wersję. Inaczej najpierw musi połączyć obie.
      const now = this.rows('SELECT wersja, dane IS NULL AS pusty FROM wpisy WHERE klucz = ?', key)[0];
      if ((now?.wersja ?? 0) !== based) return send({ error: 'wersja', v: now?.wersja ?? 0, pusty: now?.pusty ?? 0 }, 409);
      this.sql.exec('INSERT INTO wpisy (klucz, wersja, czas, opis, dane) VALUES (?, ?, ?, ?, ?) ON CONFLICT (klucz) DO UPDATE SET wersja = excluded.wersja, czas = excluded.czas, opis = excluded.opis, dane = excluded.dane', key, based + 1, Date.now(), note, data);
      return send({ v: based + 1 });
    }
    if (method === 'DELETE') {
      // Pusty wpis zostaje, żeby pozostałe urządzenia wiedziały o usunięciu. Razem z osobą znikają jej jazdy i zdjęcia.
      this.sql.exec('UPDATE wpisy SET wersja = wersja + 1, czas = ?, opis = NULL, dane = NULL WHERE klucz = ? AND dane IS NOT NULL', Date.now(), key);
      const [kind, who] = key.split('/');
      if (kind === 'osoba') for (const part of ['jazda', 'zdjecie']) this.sql.exec('DELETE FROM wpisy WHERE klucz > ? AND klucz < ?', `${part}/${who}/`, `${part}/${who}0`); // znak 0 stoi tuż za ukośnikiem
      return send({ ok: true });
    }
    return send({ error: 'adres' }, 405);
  }
}
