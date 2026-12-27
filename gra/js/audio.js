// Dźwięki tworzone w locie, bez plików. Głos korzysta z polskiej mowy w systemie, jeśli tablet ją ma.

let ctx = null, out = null, wind = null, rain = null, pops = null;
export const audio = {
  on: true, voice: false,

  /** Wywołaj po dotknięciu ekranu: przeglądarka nie pozwala grać wcześniej. */
  unlock() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext ?? window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    out = ctx.createGain(); out.gain.value = 0.5; out.connect(ctx.destination);
  },

  /** W tle gra milknie, żeby szum wiatru nie leciał z wygaszonego tabletu. */
  hush(on) {
    if (on) window.speechSynthesis?.cancel();
    if (ctx) (on ? ctx.suspend() : ctx.resume()).catch(() => {});
  },

  tone(freq, { at = 0, len = 0.16, type = 'triangle', gain = 0.35, to } = {}) {
    if (!ctx || !this.on) return;
    const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + len);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(out); o.start(t); o.stop(t + len + 0.03);
  },
  coin() { this.tone(988, { len: 0.07, gain: 0.2 }); this.tone(1319, { at: 0.06, len: 0.2, gain: 0.22 }); },
  beep(last) { this.tone(last ? 880 : 440, { len: last ? 0.5 : 0.16, type: 'square', gain: 0.12 }); },
  tick() { this.tone(659, { len: 0.07, gain: 0.16 }); },
  step() { this.tone(523, { len: 0.12 }); this.tone(784, { at: 0.12, len: 0.22 }); },
  start() { [392, 523, 659].forEach((f, i) => this.tone(f, { at: i * 0.09, len: 0.2 })); },
  medal(level) { [523, 659, 784, 1047].slice(0, level + 1).forEach((f, i) => this.tone(f, { at: i * 0.1, len: 0.28 })); },
  fanfare() { [[523, 0], [523, 0.14], [523, 0.28], [698, 0.42], [659, 0.72], [698, 0.88], [784, 1.04]].forEach(([f, at]) => { this.tone(f, { at, len: 0.3 }); this.tone(f / 2, { at, len: 0.3, gain: 0.18 }); }); },
  boost() { this.tone(220, { len: 0.5, to: 880, type: 'sawtooth', gain: 0.12 }); },
  pick() { this.tone(1175, { len: 0.06, gain: 0.13 }); this.tone(1760, { at: 0.045, len: 0.12, gain: 0.12 }); },
  thud() { this.tone(130, { len: 0.28, to: 45, type: 'sawtooth', gain: 0.3 }); this.tone(70, { at: 0.03, len: 0.25, gain: 0.35 }); },
  jump() { this.tone(300, { len: 0.42, to: 900, gain: 0.16 }); },
  shutter() { this.tone(2100, { len: 0.03, type: 'square', gain: 0.06 }); this.tone(1300, { at: 0.07, len: 0.04, type: 'square', gain: 0.06 }); },
  soft() { this.tone(330, { len: 0.1, gain: 0.16 }); },
  /** Fajerwerk: głuche uderzenie i opadające trzaski. far: ile metrów stąd, bo dźwięk dochodzi później niż światło. */
  boom(far = 200, crackle = false) {
    if (!ctx || !this.on) return;
    if (!pops) pops = [2600, 60].map((step, k) => { // szum wybuchu i osobne trzaski
      const len = Math.round(ctx.sampleRate * (k ? 1.3 : 0.7)), buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0); let b = 0;
      for (let i = 0; i < len; i++) { const fade = (1 - i / len) ** 2; if (k) d[i] = b = Math.random() < 1 / (step * 9) ? (Math.random() * 2 - 1) * fade : b * 0.93; else { b = b * 0.9 + (Math.random() * 2 - 1) * 0.1; d[i] = b * 3 * fade ** 2; } }
      return buf;
    });
    const at = far / 340, loud = Math.min(1, 150 / far), play = (buf, gain, wait) => { const src = ctx.createBufferSource(), g = ctx.createGain(); src.buffer = buf; g.gain.value = gain * loud; src.connect(g).connect(out); src.start(ctx.currentTime + wait); };
    this.tone(88, { at, len: 0.55, to: 34, type: 'sine', gain: 0.34 * loud }); play(pops[0], 0.3, at); if (crackle) play(pops[1], 0.22, at + 0.45);
  },

  /** Szum powietrza zależny od prędkości (m/s). */
  setWind(v) {
    if (!ctx) return;
    if (!wind) {
      const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = buf.getChannelData(0);
      let b = 0;
      for (let i = 0; i < d.length; i++) { b = b * 0.97 + (Math.random() * 2 - 1) * 0.03; d[i] = b * 6; }
      const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
      const filter = ctx.createBiquadFilter(); filter.type = 'bandpass'; filter.Q.value = 0.5;
      const gain = ctx.createGain(); gain.gain.value = 0;
      src.connect(filter).connect(gain).connect(out); src.start();
      wind = { filter, gain };
    }
    const t = ctx.currentTime;
    wind.gain.gain.setTargetAtTime(this.on ? Math.min(0.32, (v / 16) ** 2 * 0.3) : 0, t, 0.4);
    wind.filter.frequency.setTargetAtTime(260 + v * 55, t, 0.4);
  },

  /** Szum deszczu: level od 0 do 1. */
  setRain(level) {
    if (!ctx || (!rain && !level)) return;
    if (!rain) {
      const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (0.35 + 0.65 * Math.random() ** 6);
      const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
      const high = ctx.createBiquadFilter(); high.type = 'highpass'; high.frequency.value = 900;
      const soft = ctx.createBiquadFilter(); soft.type = 'lowpass'; soft.frequency.value = 5200;
      const gain = ctx.createGain(); gain.gain.value = 0;
      src.connect(high).connect(soft).connect(gain).connect(out); src.start(); rain = { gain };
    }
    rain.gain.gain.setTargetAtTime(this.on ? Math.min(1, level) * 0.075 : 0, ctx.currentTime, 0.8);
  },

  say(text) {
    if (!this.voice || !window.speechSynthesis) return;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'pl-PL'; u.rate = 1.05;
    speechSynthesis.cancel(); speechSynthesis.speak(u);
  },
};
