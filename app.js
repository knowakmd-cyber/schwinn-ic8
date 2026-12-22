import { Bike, SimulatedBike, Ride } from './bike.js';

const $ = id => document.getElementById(id);
const fmt = (n, digits = 0) => n.toLocaleString('pl-PL', { minimumFractionDigits: digits, maximumFractionDigits: digits });

const bike = new Bike();
const demo = new SimulatedBike();
const ride = new Ride();
let source = null;
let wakeLock = null;

const lines = [];
function log(text) {
  lines.push(`${new Date().toLocaleTimeString('pl-PL')}  ${text}`);
  if (lines.length > 200) lines.shift();
  $('log').textContent = lines.join('\n');
}

function notice(text) {
  $('notice').textContent = text;
  $('notice').hidden = !text;
}

function drawRide() {
  const s = Math.floor(ride.seconds);
  $('time').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  $('km').textContent = fmt(ride.km, 2);
  $('kcal').textContent = fmt(ride.kcal);
  $('avg').textContent = fmt(ride.averagePower);
  $('max').textContent = fmt(ride.maxPower);
}

function draw(d) {
  $('power').textContent = fmt(d.power);
  $('cadence').textContent = fmt(d.cadence);
  $('speed').textContent = fmt(d.speed, 1);
  $('heartRate').textContent = d.heartRate ?? '–';
  $('resistance').textContent = d.resistance ?? d.estimatedResistance ?? '–';
  $('resistanceNote').textContent = d.resistance === null ? 'szacowany, skala 0-100' : 'z roweru';
}

async function keepScreenOn() {
  if (!source || document.visibilityState !== 'visible' || !navigator.wakeLock) return;
  try { wakeLock = await navigator.wakeLock.request('screen'); } catch (e) { log(`Ekran może gasnąć: ${e.message}`); }
}
document.addEventListener('visibilitychange', keepScreenOn);

for (const s of [bike, demo]) {
  s.addEventListener('data', e => { draw(e.detail); if (s === source) { ride.add(e.detail); drawRide(); } });
  s.addEventListener('log', e => log(e.detail));
  s.addEventListener('raw', e => { $('raw').textContent = e.detail; });
  s.addEventListener('status', e => {
    const { state, text } = e.detail;
    $('status').textContent = text;
    log(text);
    const idle = state === 'off';
    for (const id of ['connect', 'all', 'demo']) $(id).hidden = !idle;
    $('disconnect').hidden = idle;
    if (idle) { source = null; wakeLock?.release(); wakeLock = null; }
  });
}

async function start(next, options) {
  notice('');
  // Dane demo i prawdziwe nie mogą trafić do jednego przejazdu.
  if (next !== start.previous) { ride.reset(); drawRide(); }
  start.previous = next;
  source = next;
  try {
    await next.connect(options);
    keepScreenOn();
  } catch (e) {
    source = null;
    log(`${e.name}: ${e.message}`);
    if (e.name === 'NotFoundError') notice('Nie wybrano roweru. Zakręć pedałami, żeby konsola się włączyła, i zamknij inne aplikacje połączone z rowerem (np. Zwift).');
    else notice(`Nie udało się połączyć: ${e.message}`);
  }
}

$('connect').onclick = () => start(bike);
$('all').onclick = () => start(bike, { showAll: true });
$('demo').onclick = () => start(demo);
$('disconnect').onclick = () => source?.disconnect();
$('reset').onclick = () => { ride.reset(); drawRide(); };
$('full').onclick = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen());
$('strap').onclick = async () => {
  notice('');
  try { await bike.connectHeartRate(); } catch (e) { log(`${e.name}: ${e.message}`); notice(`Pas tętna: ${e.message}`); }
};
$('save').onclick = () => {
  if (!ride.samples.length) return notice('Nie ma jeszcze czego zapisać. Najpierw trochę pojedź.');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([ride.toCSV()], { type: 'text/csv' }));
  a.download = `przejazd-${new Date().toLocaleString('sv-SE').replace(/[: ]/g, '-')}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
};
$('copy').onclick = async () => {
  const text = `${navigator.userAgent}\nOstatni pakiet: ${$('raw').textContent}\n${lines.join('\n')}`;
  try { await navigator.clipboard.writeText(text); $('copy').textContent = 'Skopiowano'; } catch { notice('Nie udało się skopiować. Zaznacz tekst ręcznie.'); }
};

if (!Bike.supported) {
  $('connect').disabled = $('all').disabled = $('strap').disabled = true;
  notice(window.isSecureContext
    ? 'Ta przeglądarka nie obsługuje Bluetooth. Otwórz stronę w Google Chrome na tablecie.'
    : 'Bluetooth wymaga adresu https. Otwórz stronę pod bezpiecznym adresem w Google Chrome.');
}
