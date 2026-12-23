// Pośrednik między Garmin Connect a grą Szprycha. Działa na Twoim koncie Cloudflare i niczego nie zapisuje.
// Garmin nie wpuszcza stron internetowych prosto do danych, dlatego gra pyta ten kod, a on pyta Garmina.
// Potrzebuje dwóch sekretów. Pyta o nie strona zakładania, a później są w Settings, Variables and Secrets:
//   GARMIN  klucz z Garmin Connect,
//   KOD     kod dostępu pokazany w grze.

const GAME = 'https://knowakmd-cyber.github.io';
const API = 'https://personal.connectapi.garmin.com';
let pass = null, until = 0;

const plain = text => String(text ?? '').replace(/[^a-z0-9]/gi, '').toUpperCase();
const failed = status => new Error(status === 401 || status === 403 ? 'klucz' : status === 429 ? 'limit' : 'garmin');

/** Klucz zamienia się na przepustkę ważną dobę. Trzymamy ją krócej, tylko w pamięci. */
async function token(env) {
  if (pass && Date.now() < until) return pass;
  const r = await fetch(`${API}/personalapitoken-service/personal-api/personal-api-key/token`, { method: 'POST', headers: { Authorization: `ApiKey ${env.GARMIN.trim()}` } });
  if (!r.ok) throw failed(r.status);
  const text = (await r.text()).trim();
  let data = text;
  try { data = JSON.parse(text); } catch { /* sama przepustka, bez JSON-a */ }
  if (data && typeof data === 'object') data = data.access_token ?? data.accessToken ?? data.token ?? Object.values(data).find(v => typeof v === 'string' && v.length > 40);
  if (!data) throw new Error('garmin');
  until = Date.now() + 6 * 3600e3;
  return (pass = data);
}

async function get(path, env, again = true) {
  const r = await fetch(API + path, { headers: { Authorization: `Bearer ${await token(env)}`, Accept: 'application/json' } });
  if (r.status === 401 && again) { pass = null; return get(path, env, false); }
  if (r.status === 204 || r.status === 404) return null;
  if (!r.ok) throw failed(r.status);
  return r.json();
}

/** Z tego, co wie Garmin, bierzemy tylko kilka liczb potrzebnych do dobrania treningu. */
async function read(day, env) {
  const [sum, hrv, sleep] = await Promise.all([
    get(`/usersummary-service/usersummary/daily?calendarDate=${day}`, env),
    get(`/hrv-service/hrv/daily/${day}/${day}`, env),
    get(`/sleep-service/sleep/dailySleepSummariesByDate?startDate=${day}&endDate=${day}`, env),
  ]);
  const h = hrv?.hrvSummaries?.find(x => x.calendarDate === day), s = Array.isArray(sleep) ? sleep.find(x => x.calendarDate === day) : null;
  return {
    battery: sum?.bodyBatteryMostRecentValue ?? null, wake: sum?.bodyBatteryAtWakeTime ?? null,
    rest: sum?.restingHeartRate ?? null, usual: sum?.lastSevenDaysAvgRestingHeartRate ?? null, sync: sum?.lastSyncTimestampGMT ?? null,
    hrv: h ? { status: h.status ?? null, night: h.lastNightAvg ?? null, week: h.weeklyAvg ?? null, low: h.baseline?.balancedLow ?? null, high: h.baseline?.balancedUpper ?? null } : null,
    sleep: s ? { sec: s.sleepTimeSeconds ?? null, score: s.sleepScores?.overall?.value ?? null } : null,
  };
}

export default {
  async fetch(request, env) {
    const headers = { 'Access-Control-Allow-Origin': GAME, 'Access-Control-Allow-Headers': 'Authorization', 'Access-Control-Max-Age': '86400', 'Cache-Control': 'no-store' };
    const send = (data, status = 200) => Response.json(data, { status, headers });
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    if (!env.GARMIN || plain(env.KOD).length < 12) return send({ error: 'sekrety' }, 500);
    if (plain(request.headers.get('Authorization')?.replace(/^Bearer /, '')) !== plain(env.KOD)) return send({ error: 'kod' }, 401);
    const day = new URL(request.url).searchParams.get('day') ?? '';
    if (!/^\d{4}-\d\d-\d\d$/.test(day)) return send({ error: 'data' }, 400);
    try { return send(await read(day, env)); } catch (e) { return send({ error: ['klucz', 'limit'].includes(e.message) ? e.message : 'garmin' }, 502); }
  },
};
