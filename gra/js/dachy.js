// Dachy nad dowolnym obrysem domu. Obrys kurczy się do środka, a ślady jego rogów wyznaczają kalenice, kosze i naroża (szkielet prosty).
// Ściana szczytowa stoi w miejscu, więc połacie dochodzą do niej jak do szczytu prawdziwego domu.

const solve = (a, b, ra, rb) => { const D = a.n[0] * b.n[1] - a.n[1] * b.n[0]; return [(ra * b.n[1] - rb * a.n[1]) / D, (a.n[0] * rb - b.n[0] * ra) / D]; };
/** Róg między krawędziami a i b: położenie w chwili t to q + v·t. */
const corner = (a, b, at, t) => { const q = solve(a, b, a.c, b.c), v = solve(a, b, a.w, b.w); return Number.isFinite(q[0] + v[0]) ? { a, b, q, v, at, t } : { a, b, q: [at[0] - a.n[0] * a.w * t, at[1] - a.n[1] * a.w * t], v: [a.n[0] * a.w, a.n[1] * a.w], at, t }; };
const pos = (k, t) => [k.q[0] + k.v[0] * t, k.q[1] + k.v[1] * t];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
export const area = p => { let s = 0; for (let i = 0, n = p.length; i < n; i++) { const a = p[i], b = p[(i + 1) % n]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };

/**
 * rings: [{ p: punkty [x, y], w: czy krawędź za punktem się przesuwa (1) czy to szczyt (0) }]. Pierwszy obrys jest zewnętrzny i biegnie przeciwnie do zegara, dalsze to dziedzińce.
 * from: chwila początkowa, ujemna daje okap wystający poza ścianę. Zwraca { faces: [{ ring, i, w, pts: [x, y, t] }], top } albo null, gdy obrys jest zbyt zawiły.
 */
export function skeleton(rings, from = 0) {
  const edges = [], live = []; let want = 0;
  for (const [ring, { p, w }] of rings.entries()) {
    const n = p.length, E = p.map((a, i) => { const b = p[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-9, u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], m = [-u[1], u[0]]; return { ring, i, u, n: m, c: dot(m, a), w: w[i], arcs: [] }; });
    const list = E.map((e, i) => { const k = corner(E[(i + n - 1) % n], e, p[i], 0); k.at = pos(k, from); k.t = from; return k; });
    list.forEach((k, i) => { E[i].from = k.at; E[(i + n - 1) % n].to = k.at; }); want += area(list.map(k => k.at)); edges.push(...E); live.push(list);
  }
  const arc = (k, P, t) => { const q = [k.at[0], k.at[1], k.t, P[0], P[1], t]; k.a.arcs.push(q); k.b.arcs.push(q); }, ridge = (e, f, P, Q, t) => { if (Math.hypot(P[0] - Q[0], P[1] - Q[1]) < 1e-4) return; const q = [P[0], P[1], t, Q[0], Q[1], t]; e.arcs.push(q); f.arcs.push(q); };
  let t = from, top = from;
  for (let guard = edges.length * 6 + 20; live.length; guard--) {
    if (!guard) return null;
    let best = Infinity, ev = null;
    for (const L of live) for (let i = 0, m = L.length; i < m; i++) {
      const A = L[i], B = L[(i + 1) % m], u = A.b.u, d = dot(B.v, u) - dot(A.v, u);
      if (d < -1e-12) { const h = Math.max(t, (dot(A.q, u) - dot(B.q, u)) / d); if (h < best && (dot(B.q, u) - dot(A.q, u)) + d * t > -1e-3) { best = h; ev = { L, i }; } }
      if (A.a.u[0] * A.b.u[1] - A.a.u[1] * A.b.u[0] > -1e-6) continue; // tylko rogi wklęsłe mogą przeciąć obrys
      for (const M of live) for (let j = 0, k = M.length; j < k; j++) {
        const e = M[j].b; if (e === A.a || e === A.b) continue;
        const den = dot(e.n, A.v) - e.w; if (den > -1e-9) continue;
        const h = (e.c - dot(e.n, A.q)) / den; if (h < t - 1e-9 || h >= best) continue;
        const P = pos(A, h), a = pos(M[j], h), b = pos(M[(j + 1) % k], h); if ((P[0] - a[0]) * e.u[0] + (P[1] - a[1]) * e.u[1] < -1e-6 || (b[0] - P[0]) * e.u[0] + (b[1] - P[1]) * e.u[1] < -1e-6) continue;
        best = h; ev = { L, i, M, j };
      }
    }
    if (!ev || !Number.isFinite(best)) return null;
    t = best; top = Math.max(top, t); const { L, i, M, j } = ev, m = L.length, A = L[i], done = q => live.splice(live.indexOf(q), 1), keep = q => { if (q.length > 2) { live.push(q); return; } if (q.length < 2) return; const [a, b] = q, P = pos(a, t), Q = pos(b, t); if (a.t < t - 1e-9) arc(a, P, t); if (b.t < t - 1e-9) arc(b, Q, t); ridge(a.a, a.b, P, Q, t); };
    done(L);
    if (!M) {
      const B = L[(i + 1) % m], p = pos(A, t), q = pos(B, t), P = Math.hypot(...A.v) < Math.hypot(...B.v) ? p : q; arc(A, P, t); arc(B, P, t);
      keep([corner(A.a, B.b, P, t), ...Array.from({ length: m - 2 }, (_, k) => L[(i + 2 + k) % m])]);
    } else {
      const P = pos(A, t), e = M[j].b, one = corner(A.a, e, P, t), two = corner(e, A.b, P, t); arc(A, P, t);
      if (M === L) {
        const half = (from2, to) => { const out = []; for (let k = from2; k % m !== to % m; k++) out.push(L[k % m]); return out; };
        keep([one, ...half(j + 1, i)]); keep([two, ...half(i + 1, j + 1)]);
      } else { done(M); const k = M.length; keep([one, ...Array.from({ length: k }, (_, q) => M[(j + 1 + q) % k]), two, ...Array.from({ length: m - 1 }, (_, q) => L[(i + 1 + q) % m])]); }
    }
  }
  // Ślady rogów składają się na obwód każdej połaci.
  const faces = []; let sum = 0;
  for (const e of edges) {
    const left = e.arcs.filter(q => Math.hypot(q[0] - q[3], q[1] - q[4], q[2] - q[5]) > 1e-4), pts = [[...e.from, from], [...e.to, from]]; let at = pts[1];
    while (left.length) {
      let best = 0.05, k = -1, flip = false; left.forEach((q, i) => { const a = Math.hypot(q[0] - at[0], q[1] - at[1], q[2] - at[2]), b = Math.hypot(q[3] - at[0], q[4] - at[1], q[5] - at[2]); if (a < best) { best = a; k = i; flip = false; } if (b < best) { best = b; k = i; flip = true; } });
      if (k < 0) break; const q = left.splice(k, 1)[0]; at = flip ? q.slice(0, 3) : q.slice(3); pts.push(at);
    }
    if (Math.hypot(at[0] - e.from[0], at[1] - e.from[1], at[2] - from) > 0.08) return null; pts.pop();
    if (pts.length > 2) { faces.push({ ring: e.ring, i: e.i, w: e.w, u: e.u, pts }); if (e.w) sum += area(pts); }
  }
  return Math.abs(sum - want) < 0.02 * want + 0.05 && Number.isFinite(sum) ? { faces, top } : null;
}

/** Dach nad domem: drobne przesunięcia rogów usuwają remisy, a gdy obrys ze szczytami się nie uda, zostaje dach czterospadowy. */
export function roof(loops, over) {
  const n = loops[0].p.length + loops.length; if (loops.reduce((s, q) => s + q.p.length, 0) > 150) return null;
  const X = loops[0].p.map(q => q[0]), Y = loops[0].p.map(q => q[1]), box = [Math.min(...X), Math.max(...X), Math.min(...Y), Math.max(...Y)], tame = (p, i) => { const m = p.length, turn = k => { const a = p[(k + m - 1) % m], b = p[k % m], c = p[(k + 1) % m]; return Math.abs(Math.atan2((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]), (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]))); }; return turn(i) > 0.7 && turn(i + 1) > 0.7; };
  // Dach, który wychodzi daleko poza dom, powstaje przy szczycie prawie równoległym do sąsiedniej ściany. Wtedy próbuje bez takich szczytów, a na końcu bez żadnych.
  const wild = out => out.faces.some(f => f.pts.some(([x, y]) => box[0] - x > over + 1.4 || x - box[1] > over + 1.4 || box[2] - y > over + 1.4 || y - box[3] > over + 1.4));
  for (const [gables, shake] of [[2, 0.004], [1, 0.004], [1, 0.015], [0, 0.004], [0, 0.02], [0, 0.05]]) {
    const rings = loops.map(({ p, gab }, r) => ({ p: p.map(([x, y], i) => { const a = Math.sin((i * 12.9898 + r * 78.233 + n) * 1.7) * 43758.5453, b = Math.sin((i * 39.346 + r * 11.135 + n) * 2.3) * 24634.634; return [x + (a - Math.floor(a) - 0.5) * shake, y + (b - Math.floor(b) - 0.5) * shake]; }), w: p.map((_, i) => (gables && gab[i] && (gables > 1 || tame(p, i)) ? 0 : 1)) }));
    const out = skeleton(rings, -over); if (out && out.top > 0.5 && !wild(out)) return out;
  }
  return null;
}
