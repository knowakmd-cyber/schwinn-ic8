// Rozglądanie się palcem w czasie jazdy: przeciągnięcie obraca kamerę wokół kolarza, a chwilę po puszczeniu ekranu wraca ona na swoje miejsce.
// Z przeglądarką rozmawia tylko bind(), więc w aplikacji na Androida wystarczy wołać drag() i drop().

import { clamp } from './util.js';

const TAU = Math.PI * 2;
const HOLD = 3;              // ile sekund kamera czeka, zanim wróci
const LOW = -0.32, HIGH = 0.62; // jak daleko w dół i w górę można spojrzeć

export class LookAround {
  yaw = 0; tilt = 0; // w radianach: w prawo i w górę
  #to = { yaw: 0, tilt: 0 }; #left = 0; #finger = null; #at = [0, 0];

  get held() { return this.#finger !== null; }

  /** Palec przesunął się o dx i dy pikseli na ekranie w × h. Świat idzie za palcem: ruch w lewo odsłania to, co jest po prawej. */
  drag(dx, dy, w, h) {
    const turn = 3.4 / Math.min(w, h * 1.3), to = this.#to;
    to.yaw -= dx * turn; to.tilt = clamp(to.tilt + dy * turn * 0.7, LOW, HIGH); this.#left = HOLD;
  }
  drop() { this.#finger = null; this.#left = HOLD; }
  reset() { this.yaw = this.tilt = this.#to.yaw = this.#to.tilt = this.#left = 0; this.#finger = null; }

  /** Co klatkę, także na postoju. dt: prawdziwe sekundy, niezależne od przyspieszenia w demo. */
  step(dt) {
    const to = this.#to; if (!to.yaw && !to.tilt && !this.yaw && !this.tilt) return;
    if (!this.held && (this.#left -= dt) <= 0) {
      const full = Math.round(to.yaw / TAU) * TAU; to.yaw -= full; this.yaw -= full; // po pełnym obrocie wraca krótszą drogą
      const k = Math.exp(-dt * 2.6); to.yaw *= k; to.tilt *= k;
      if (Math.abs(to.yaw) + Math.abs(to.tilt) + Math.abs(this.yaw) + Math.abs(this.tilt) < 0.004) return this.reset();
    }
    const near = 1 - Math.exp(-dt * 22); this.yaw += (to.yaw - this.yaw) * near; this.tilt += (to.tilt - this.tilt) * near;
  }

  /** free: czy teraz wolno się rozglądać. moved: pierwszy ruch palca. */
  bind(el, free, moved) {
    el.addEventListener('pointerdown', e => {
      if (this.held || e.button > 0 || !free()) return;
      this.#finger = e.pointerId; this.#at = [e.clientX, e.clientY]; el.setPointerCapture?.(e.pointerId);
    });
    el.addEventListener('pointermove', e => {
      if (e.pointerId !== this.#finger) return;
      const [x, y] = this.#at; this.#at = [e.clientX, e.clientY]; if (e.clientX === x && e.clientY === y) return;
      this.drag(e.clientX - x, e.clientY - y, innerWidth, innerHeight); moved?.();
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(type, e => { if (e.pointerId === this.#finger) this.drop(); });
  }
}
