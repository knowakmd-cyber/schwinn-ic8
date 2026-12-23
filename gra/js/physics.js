// Ruch roweru w świecie gry. Prędkość wynika z mocy, masy, nachylenia i jazdy na kole,
// a nie z prędkości pokazywanej przez konsolę roweru.

const G = 9.81;
const RHO = 1.2;
const EFFICIENCY = 0.975;
export const BIKE_KG = 8.5;
export const V_MAX = 21; // m/s, ok. 75 km/h

export const FLAT = { cda: 0.33, crr: 0.0045 };

/** Jeden krok symulacji. Zwraca nową prędkość w m/s. */
export function stepSpeed(v, power, grade, dt, { mass, cda = FLAT.cda, crr = FLAT.crr, draft = 0 }) {
  const slope = Math.atan(grade);
  const push = (power * EFFICIENCY) / Math.max(v, 1.4);
  const hill = mass * G * Math.sin(slope);
  const roll = mass * G * crr * Math.cos(slope);
  const air = 0.5 * RHO * cda * (1 - draft) * v * v;
  const next = v + ((push - hill - roll - air) / (mass * 1.015)) * dt;
  return next < 0 ? 0 : next > V_MAX ? V_MAX : next;
}

/** Prędkość ustalona dla danej mocy i nachylenia. */
export function steadySpeed(power, grade, body) {
  let lo = 0, hi = V_MAX;
  const { mass, cda = FLAT.cda, crr = FLAT.crr, draft = 0 } = body;
  const slope = Math.atan(grade);
  const base = mass * G * (Math.sin(slope) + crr * Math.cos(slope));
  for (let i = 0; i < 24; i++) {
    const v = (lo + hi) / 2;
    const need = (base + 0.5 * RHO * cda * (1 - draft) * v * v) * v;
    if (need < power * EFFICIENCY) lo = v; else hi = v;
  }
  return Math.max(lo, 0.8);
}

/** Szacowany czas przejazdu trasy w sekundach przy stałym wysiłku. */
export function estimateTime(route, power, mass) {
  let t = 0;
  const step = 40;
  for (let s = 0; s < route.length; s += step) {
    t += step / steadySpeed(power, route.gradeAt(s + step / 2), { mass, crr: route.crrAt?.(s + step / 2) });
  }
  return t;
}
