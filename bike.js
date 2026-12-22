// Warstwa roweru: łączność Bluetooth, dekodowanie danych i symulator.
// Nie zna interfejsu, więc przyszła gra może jej użyć bez zmian:
//
//   const bike = new Bike();            // albo new SimulatedBike()
//   bike.addEventListener('data', e => gra.setPower(e.detail.power));
//   await bike.connect();               // tylko z kliknięcia użytkownika

const FTMS = 0x1826;
const INDOOR_BIKE_DATA = 0x2ad2;
const HEART_RATE = 0x180d;
const HEART_RATE_MEASUREMENT = 0x2a37;

// Przeglądarka pokaże tylko te usługi, które tu wymienimy.
const KNOWN_SERVICES = {
  0x1826: 'Fitness Machine (FTMS)',
  0x1816: 'Prędkość i kadencja (CSC)',
  0x1818: 'Moc (Cycling Power)',
  0x180d: 'Tętno',
  0x180a: 'Informacje o urządzeniu',
  0x180f: 'Bateria',
};

const EMPTY = { speed: 0, cadence: 0, power: 0, heartRate: null, resistance: null };

/** Dekoduje Indoor Bike Data (0x2AD2). Zwraca tylko pola obecne w pakiecie. */
export function parseIndoorBikeData(view) {
  const flags = view.getUint16(0, true);
  const out = {};
  let i = 2;
  const u8 = () => view.getUint8(i++);
  const u16 = () => { i += 2; return view.getUint16(i - 2, true); };
  const s16 = () => { i += 2; return view.getInt16(i - 2, true); };
  const has = bit => (flags & (1 << bit)) !== 0;

  if (!has(0)) out.speed = u16() / 100;        // bit 0 działa odwrotnie: 0 = jest prędkość
  if (has(1)) out.averageSpeed = u16() / 100;
  if (has(2)) out.cadence = u16() / 2;
  if (has(3)) out.averageCadence = u16() / 2;
  if (has(4)) out.totalDistance = u16() + u8() * 65536;
  if (has(5)) out.resistance = s16();
  if (has(6)) out.power = s16();
  if (has(7)) out.averagePower = s16();
  if (has(8)) { out.totalEnergy = u16(); out.energyPerHour = u16(); out.energyPerMinute = u8(); }
  if (has(9)) out.heartRate = u8() || null;    // 0 = brak czujnika
  if (has(10)) out.met = u8() / 10;
  if (has(11)) out.elapsedTime = u16();
  if (has(12)) out.remainingTime = u16();
  return out;
}

export function parseHeartRate(view) {
  const wide = view.getUint8(0) & 1;
  return (wide ? view.getUint16(1, true) : view.getUint8(1)) || null;
}

/**
 * Szacuje opór z mocy i kadencji, w skali Peloton 0-100.
 * To NIE jest liczba z konsoli roweru. Współczynniki: projekt qdomyos-zwift.
 */
export function estimateResistance(power, cadence) {
  if (cadence < 30 || power <= 0) return null;
  const d = 0.01243107769 * cadence ** 2 + 1.145964912 * cadence - 23.50977444;
  const a = 0.1469553975, b = -5.841344538, c = 97.62165482 - (132 * power) / d;
  const delta = b * b - 4 * a * c;
  if (d <= 0 || delta < 0) return null;
  return Math.round(Math.min(100, Math.max(0, (Math.sqrt(delta) - b) / (2 * a))));
}

const hex = view =>
  Array.from(new Uint8Array(view.buffer, view.byteOffset, view.byteLength),
    b => b.toString(16).padStart(2, '0')).join(' ');

const wait = ms => new Promise(r => setTimeout(r, ms));

/** Zdarzenia: 'data' (stan), 'status' ({state, text}), 'log' (tekst). */
class BikeSource extends EventTarget {
  state = { ...EMPTY };

  emit(type, detail) { this.dispatchEvent(new CustomEvent(type, { detail })); }

  update(fields) {
    Object.assign(this.state, fields);
    const estimatedResistance = estimateResistance(this.state.power, this.state.cadence);
    this.emit('data', { ...this.state, estimatedResistance, time: performance.now() });
  }
}

export class Bike extends BikeSource {
  static get supported() { return Boolean(globalThis.navigator?.bluetooth); }

  #device = null;
  #wanted = false;
  #strap = null;
  #watchdog = null;

  /** showAll: pokaż wszystkie urządzenia, gdy rower nie pojawia się na liście. */
  async connect({ showAll = false } = {}) {
    const optionalServices = Object.keys(KNOWN_SERVICES).map(Number);
    const device = await navigator.bluetooth.requestDevice(showAll
      ? { acceptAllDevices: true, optionalServices }
      : {
          filters: [{ services: [FTMS] }, { namePrefix: 'IC Bike' }, { namePrefix: 'SCH' }, { namePrefix: 'Schwinn' }],
          optionalServices,
        });

    if (this.#device && this.#device !== device) this.disconnect();
    if (this.#device !== device) {
      device.addEventListener('gattserverdisconnected', () => this.#onDrop(device));
    }
    this.#device = device;
    this.#wanted = true;
    this.emit('log', `Wybrano urządzenie: ${device.name || '(bez nazwy)'}`);
    try {
      await this.#open(device);
    } catch (error) {
      this.disconnect();
      throw error;
    }
  }

  disconnect() {
    this.#wanted = false;
    clearTimeout(this.#watchdog);
    this.#device?.gatt.disconnect();
    this.update({ ...EMPTY, heartRate: this.#strap?.gatt.connected ? this.state.heartRate : null });
    this.emit('status', { state: 'off', text: 'Rozłączono' });
  }

  async #open(device) {
    this.emit('status', { state: 'busy', text: 'Łączę…' });
    const server = await device.gatt.connect();
    const services = await server.getPrimaryServices();
    for (const service of services) {
      const id = parseInt(service.uuid.slice(4, 8), 16);
      const chars = await service.getCharacteristics().catch(() => []);
      this.emit('log', `Usługa ${id.toString(16)} ${KNOWN_SERVICES[id] ?? ''}: ` +
        chars.map(c => c.uuid.slice(4, 8)).join(', '));
    }
    const ftms = services.find(s => parseInt(s.uuid.slice(4, 8), 16) === FTMS);
    if (!ftms) throw new Error('To urządzenie nie udostępnia danych treningowych (FTMS). Wybierz inne z listy.');

    const char = await ftms.getCharacteristic(INDOOR_BIKE_DATA);
    // Po ponownym połączeniu przeglądarka może zwrócić ten sam obiekt;
    // stała funkcja obsługi nie zostanie wtedy dodana drugi raz.
    char.addEventListener('characteristicvaluechanged', this.#onBikeData);
    await char.startNotifications();
    this.emit('status', { state: 'on', text: `Połączono: ${device.name || 'rower'}` });
  }

  #onBikeData = event => {
    const view = event.target.value;
    this.emit('raw', hex(view));
    try {
      const fields = parseIndoorBikeData(view);
      if (this.#strap?.gatt.connected) delete fields.heartRate; // pas ma pierwszeństwo
      this.update(fields);
    } catch {
      this.emit('log', `Nieczytelny pakiet: ${hex(view)}`);
      return;
    }
    // Gdy rower zamilknie, nie zostawiaj na ekranie starych wartości.
    clearTimeout(this.#watchdog);
    this.#watchdog = setTimeout(() => this.update({ speed: 0, cadence: 0, power: 0 }), 4000);
  };

  async #onDrop(device) {
    if (!this.#wanted || device !== this.#device) return;
    this.update({ speed: 0, cadence: 0, power: 0 });
    for (let attempt = 1; attempt <= 6; attempt++) {
      this.emit('status', { state: 'busy', text: `Utracono połączenie, próba ${attempt} z 6…` });
      await wait(1000 * attempt);
      if (!this.#wanted || device !== this.#device) return;
      try { return await this.#open(device); } catch (e) { this.emit('log', `Próba ${attempt}: ${e.message}`); }
    }
    this.disconnect();
    this.emit('status', { state: 'off', text: 'Nie udało się wrócić do połączenia. Połącz ponownie.' });
  }

  /** Opcjonalny pas lub opaska tętna połączona wprost z tabletem. */
  async connectHeartRate() {
    const strap = await navigator.bluetooth.requestDevice({ filters: [{ services: [HEART_RATE] }] });
    const server = await strap.gatt.connect();
    const service = await server.getPrimaryService(HEART_RATE);
    const char = await service.getCharacteristic(HEART_RATE_MEASUREMENT);
    char.addEventListener('characteristicvaluechanged', this.#onStrapData);
    await char.startNotifications();
    strap.addEventListener('gattserverdisconnected', () => {
      this.emit('log', 'Czujnik tętna rozłączony');
      this.update({ heartRate: null });
    }, { once: true });
    this.#strap = strap;
    this.emit('log', `Czujnik tętna: ${strap.name || '(bez nazwy)'}`);
  }

  #onStrapData = event => this.update({ heartRate: parseHeartRate(event.target.value) });
}

/** Udaje rower, żeby dało się rozwijać ekran i grę bez pedałowania. */
export class SimulatedBike extends BikeSource {
  #timer = null;

  async connect() {
    clearInterval(this.#timer);
    const start = performance.now();
    this.emit('status', { state: 'on', text: 'Tryb demo: dane są zmyślone' });
    const tick = () => {
      const t = (performance.now() - start) / 1000;
      const cadence = Math.round(80 + 12 * Math.sin(t / 7));
      const power = Math.round(150 + 60 * Math.sin(t / 11));
      this.update({ cadence, power, speed: 18 + power / 15, heartRate: Math.round(125 + 12 * Math.sin(t / 25)) });
    };
    tick();
    this.#timer = setInterval(tick, 500);
  }

  disconnect() {
    clearInterval(this.#timer);
    this.update({ ...EMPTY });
    this.emit('status', { state: 'off', text: 'Demo zatrzymane' });
  }
}

/** Sumuje przejazd: czas jazdy, dystans, praca, średnie. */
export class Ride {
  constructor() { this.reset(); }

  reset() {
    this.seconds = 0; this.km = 0; this.kj = 0; this.maxPower = 0;
    this.samples = [];
    this.last = null;
  }

  add(d) {
    const dt = this.last === null ? 0 : Math.min((d.time - this.last) / 1000, 4);
    this.last = d.time;
    if (d.cadence <= 0 && d.power <= 0) return;
    this.seconds += dt;
    this.km += (d.speed * dt) / 3600;
    this.kj += (d.power * dt) / 1000;
    this.maxPower = Math.max(this.maxPower, d.power);
    const second = Math.floor(this.seconds);
    if (this.samples.at(-1)?.second !== second) this.samples.push({ second, ...d });
  }

  get averagePower() { return this.seconds ? (this.kj * 1000) / this.seconds : 0; }
  // Przy sprawności człowieka ok. 24% 1 kJ pracy to mniej więcej 1 kcal.
  get kcal() { return this.kj / 4.184 / 0.24; }

  toCSV() {
    const rows = this.samples.map(s => [s.second, s.power, s.cadence, s.speed.toFixed(2), s.heartRate ?? '',
      s.resistance ?? '', s.estimatedResistance ?? ''].join(','));
    return ['sekunda,moc_W,kadencja_rpm,predkosc_kmh,tetno,opor_z_roweru,opor_szacowany', ...rows].join('\n');
  }
}
