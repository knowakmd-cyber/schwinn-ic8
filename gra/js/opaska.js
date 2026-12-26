// Opaska tętna połączona wprost z tabletem: Wahoo TICKR, TICKR FIT, TRACKR albo inna z Bluetooth.
// Zna tylko Bluetooth i liczby, nie zna ekranów. W aplikacji na Androida wystarczy podmienić ten plik.

import { parseHeartRate } from '../../bike.js';

const HEART_RATE = 0x180d, MEASUREMENT = 0x2a37, BATTERY = 0x180f, BATTERY_LEVEL = 0x2a19;
const PAUSES = [1, 2, 4, 8, 15, 30]; // sekundy między próbami powrotu, ostatnia przerwa się powtarza
const PATIENCE = 20 * 60, SILENCE = 6; // po tylu sekundach: koniec prób, znikająca liczba

/** Powód nieudanego połączenia po polsku. Własne komunikaty gry zostają, a przeglądarka opisuje swoje po angielsku. */
export function radioTrouble(e) {
  if (e?.constructor === Error) return e.message;
  if (e?.name === 'SecurityError' || e?.name === 'NotAllowedError') return 'Chrome nie ma zgody na Bluetooth.';
  return 'Urządzenie jest na liście, ale nie odpowiedziało. Często pomaga druga próba.';
}

/** Zdarzenia: 'change' (stan albo bateria) i 'rate' (nowe tętno). */
export class Strap extends EventTarget {
  static get supported() { return Boolean(globalThis.navigator?.bluetooth); }

  state = 'off'; // off, busy, on
  name = ''; rate = null; battery = null;
  #radio; #sec; #device = null; #known = new WeakSet(); #wanted = false; #trying = false; #timer = 0;

  /** sec: ile milisekund ma sekunda, żeby testy nie czekały naprawdę. */
  constructor(radio = globalThis.navigator?.bluetooth, sec = 1000) { super(); this.#radio = radio; this.#sec = sec; }

  /** Tylko z dotknięcia, bo przeglądarka pokazuje wtedy listę urządzeń. */
  async connect() {
    const device = await this.#radio.requestDevice({ filters: [{ services: [HEART_RATE] }, { namePrefix: 'TICKR' }, { namePrefix: 'TRACKR' }, { namePrefix: 'Wahoo' }], optionalServices: [HEART_RATE, BATTERY] });
    if (this.#device && this.#device !== device) this.disconnect();
    if (!this.#known.has(device)) { this.#known.add(device); device.addEventListener('gattserverdisconnected', () => this.#dropped(device)); }
    this.#device = device; this.#wanted = this.#trying = true; this.name = device.name || 'opaska tętna'; this.#set('busy');
    // Pierwsze połączenie na Androidzie potrafi się nie udać, a drugie już tak.
    let error = null;
    for (let i = 0; i < 3 && this.#mine(device); i++) {
      try { await this.#open(device); error = null; break; } catch (e) { error = e; await this.#wait(PAUSES[i]); }
    }
    this.#trying = false;
    if (error) { this.disconnect(); throw error; }
  }
  disconnect() {
    this.#wanted = false; clearTimeout(this.#timer);
    try { this.#device?.gatt.disconnect(); } catch { /* i tak już go nie ma */ }
    this.battery = null; this.#beat(null); this.#set('off');
  }

  #mine(device) { return this.#wanted && device === this.#device; }
  #wait(sec) { return new Promise(r => setTimeout(r, sec * this.#sec)); }
  #set(state) { this.state = state; this.dispatchEvent(new Event('change')); }
  #beat(rate) { this.rate = rate; this.dispatchEvent(new Event('rate')); }
  async #open(device) {
    const server = await device.gatt.connect(), service = await server.getPrimaryService(HEART_RATE), char = await service.getCharacteristic(MEASUREMENT);
    char.addEventListener('characteristicvaluechanged', this.#onRate); // ta sama funkcja nie doda się drugi raz
    await char.startNotifications();
    if (!this.#mine(device)) return device.gatt.disconnect();
    if (!device.gatt.connected) throw new Error('Opaska rozłączyła się w trakcie łączenia.');
    this.#set('on');
    this.#charge(server);
  }
  /** Stan baterii jest dodatkiem, nie każda opaska go podaje. */
  async #charge(server) {
    try { const level = await (await (await server.getPrimaryService(BATTERY)).getCharacteristic(BATTERY_LEVEL)).readValue(); this.battery = level.getUint8(0); if (this.state === 'on') this.#set('on'); } catch { /* bez baterii też gra */ }
  }
  #onRate = event => {
    if (!this.#wanted) return;
    // Opaska zdjęta z ciała milknie albo wysyła zero, a stara liczba nie może zostać na ekranie.
    clearTimeout(this.#timer); this.#timer = setTimeout(() => this.#beat(null), SILENCE * this.#sec);
    this.#beat(parseHeartRate(event.target.value));
  };
  async #dropped(device) {
    if (this.#trying || !this.#mine(device)) return;
    this.#trying = true; clearTimeout(this.#timer); this.#beat(null); this.#set('busy');
    for (let i = 0, spent = 0; spent < PATIENCE; i++) {
      const sec = PAUSES[Math.min(i, PAUSES.length - 1)]; spent += sec;
      await this.#wait(sec);
      if (!this.#mine(device)) break;
      try { await this.#open(device); break; } catch { /* następna próba po dłuższej przerwie */ }
    }
    this.#trying = false;
    if (this.#mine(device) && this.state !== 'on') this.disconnect();
  }
}
