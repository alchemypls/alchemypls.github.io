/**
 * The finale's moves: how Cori and the moth fly between the notes (owner,
 * 2026-12-01: "a few types of these animations throughout the tour… build
 * them to fit the timing better rather than trying to make them cool
 * first").
 *
 * A flight is a list of legs over music time. Every leg is a pair mirrored
 * about its own axis — a middle, plus an offset the moth takes and Cori
 * flips — so the two always fly the same distance at the same speed. Each
 * move has one knob that absorbs the timing:
 * - travel: from a star (or a point) to the next, in waltz arcs, one a
 *   bar, crossing on each bar line (knob: the arcs' height);
 * - spin: round a star, counter-rotating so they pass each other every
 *   half turn, ending side by side heading on (knob: the turns, 1–3);
 * - orbit: a free spin round a point with any sweep (the ring's drift).
 * Moves hand over with a short blend (BLEND), so there are no corners.
 *
 * Pure: legs are sampled once when the scene is built; `flightAt` reads
 * them every step.
 */

export interface Vec { x: number; y: number }
/** A move's shape: the middle and the moth's offset at u in [0, 1], for knob value k. */
export type Shape = (u: number, k: number) => { mid: Vec; n: Vec };
export interface Pair { mid: Vec; moth: Vec; cori: Vec }

/**
 * A leg over music time [t0, t1]: sampled points (a middle plus an offset
 * the moth takes and Cori mirrors), with arc length (the mean of their two
 * ways). `go(tau)` says how far along (arc length) they are at `tau`.
 */
export interface Leg { kind: string; t0: number; t1: number; mid: Vec[]; n: Vec[]; cum: number[]; go: (tau: number) => number }

/** How long two moves blend into each other at a hand-over (s, each side of it). */
export const BLEND = 0.25;
/** How round the waltz's arcs are (0: pointed; about 0.35: a round petal). */
const PETAL = 0.35;
const SAMPLES = 1200;

const smooth = (u: number) => { const x = Math.max(0, Math.min(1, u)); return x * x * x * (x * (x * 6 - 15) + 10); };
const unit = (v: Vec): Vec => { const d = Math.hypot(v.x, v.y) || 1; return { x: v.x / d, y: v.y / d }; };

function sample(shape: Shape, k: number) {
  const mid: Vec[] = [], n: Vec[] = [], cum = [0];
  for (let i = 0; i <= SAMPLES; i++) {
    const p = shape(i / SAMPLES, k);
    mid.push(p.mid); n.push(p.n);
    if (i) {
      const dx = p.mid.x - mid[i - 1].x, dy = p.mid.y - mid[i - 1].y, ex = p.n.x - n[i - 1].x, ey = p.n.y - n[i - 1].y;
      cum.push(cum[i - 1] + (Math.hypot(dx + ex, dy + ey) + Math.hypot(dx - ex, dy - ey)) / 2);
    }
  }
  return { mid, n, cum };
}

/** The length of a shape's way at knob value k. */
export function shapeLength(shape: Shape, k: number): number { return sample(shape, k).cum[SAMPLES]; }

/**
 * A leg whose way is `len` long, k (its length grows with k) found by
 * bisection in [0, kMax]. If even k = 0 is longer, it's flown as that
 * (faster). `ease` maps time to the fraction of the way (default: steady).
 */
export function fitLeg(kind: string, t0: number, t1: number, len: number, shape: Shape, kMax: number, ease?: (tau: number) => number): Leg {
  let lo = 0, hi = kMax, best = sample(shape, 0);
  if (best.cum[SAMPLES] < len) {
    for (let it = 0; it < 30; it++) {
      const k = (lo + hi) / 2, s = sample(shape, k);
      if (s.cum[SAMPLES] < len) lo = k; else hi = k;
      best = s;
    }
  }
  const L = best.cum[SAMPLES];
  const frac = ease ?? ((tau: number) => (tau - t0) / (t1 - t0));
  return { kind, t0, t1, ...best, go: (tau) => L * Math.max(0, Math.min(1, frac(tau))) };
}

/** A leg flown as it is (knob fixed) at `speed`, from t0: it ends when it's done. */
export function fixedLeg(kind: string, t0: number, shape: Shape, k: number, speed: number): Leg {
  const s = sample(shape, k), L = s.cum[SAMPLES], t1 = t0 + L / speed;
  return { kind, t0, t1, ...s, go: (tau) => L * Math.max(0, Math.min(1, (tau - t0) / (t1 - t0))) };
}

function at(l: Leg, s: number): Pair {
  const { cum } = l;
  let lo = 0, hi = cum.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= s) lo = m; else hi = m; }
  const u = cum[hi] > cum[lo] ? Math.max(0, Math.min(1, (s - cum[lo]) / (cum[hi] - cum[lo]))) : 0;
  const L = (a: Vec, b: Vec) => ({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u });
  const mid = L(l.mid[lo], l.mid[hi]), n = L(l.n[lo], l.n[hi]);
  return { mid, moth: { x: mid.x + n.x, y: mid.y + n.y }, cori: { x: mid.x - n.x, y: mid.y - n.y } };
}

const mix = (a: Vec, b: Vec, w: number): Vec => ({ x: a.x + (b.x - a.x) * w, y: a.y + (b.y - a.y) * w });
const mixPair = (a: Pair, b: Pair, w: number): Pair => ({ mid: mix(a.mid, b.mid, w), moth: mix(a.moth, b.moth, w), cori: mix(a.cori, b.cori, w) });
const plus = (p: Vec, v: Vec, k: number): Vec => ({ x: p.x + v.x * k, y: p.y + v.y * k });

/** Where a leg has them at `tau`; past either end, carried on straight at the speed they had there. */
function legPair(l: Leg, tau: number): Pair {
  if (tau >= l.t0 && tau <= l.t1) return at(l, l.go(tau));
  const edge = tau < l.t0 ? l.t0 : l.t1, e = 0.01 * (tau < l.t0 ? 1 : -1);
  const p = at(l, l.go(edge)), q = at(l, l.go(edge + e)), k = (tau - edge) / -e;
  return {
    mid: plus(p.mid, { x: q.mid.x - p.mid.x, y: q.mid.y - p.mid.y }, -k * 1),
    moth: plus(p.moth, { x: q.moth.x - p.moth.x, y: q.moth.y - p.moth.y }, -k),
    cori: plus(p.cori, { x: q.cori.x - p.cori.x, y: q.cori.y - p.cori.y }, -k),
  };
}

/** Where the flight has them at music time `tau`: the leg then, blended with its neighbour near a hand-over. */
export function flightAt(legs: readonly Leg[], tau: number): Pair {
  let i = legs.findIndex((l) => tau < l.t1);
  if (i < 0) i = legs.length - 1;
  const l = legs[i], here = legPair(l, Math.max(legs[0].t0, tau));
  const next = legs[i + 1], prev = legs[i - 1];
  if (next && tau > l.t1 - BLEND) return mixPair(here, legPair(next, tau), smooth((tau - (l.t1 - BLEND)) / (2 * BLEND)));
  if (prev && tau < l.t0 + BLEND) return mixPair(legPair(prev, tau), here, smooth((tau - (l.t0 - BLEND)) / (2 * BLEND)));
  return here;
}

/** Which way each is heading at a leg's start or end (unit vectors). */
export function headings(l: Leg, end: "start" | "end"): { moth: Vec; cori: Vec } {
  const s = end === "start" ? 0 : l.cum[l.cum.length - 1], d = end === "start" ? 0.05 : -0.05;
  const p = at(l, s), q = at(l, s + d), k = Math.sign(d);
  return { moth: unit({ x: (q.moth.x - p.moth.x) * k, y: (q.moth.y - p.moth.y) * k }), cori: unit({ x: (q.cori.x - p.cori.x) * k, y: (q.cori.y - p.cori.y) * k }) };
}

// ── The moves ──────────────────────────────────────────────────────────────

/**
 * Travel from `a` to `b` over `bars` bars: they start `off` to the side
 * (the moth at +off along the left normal, Cori mirrored; 0: together),
 * close in, and swing out in an arc a bar, crossing back through each
 * other on each bar line, meeting at `b`. Along the straight way, so they
 * mirror exactly. k: the arcs' height.
 */
export function travel(a: Vec, b: Vec, bars: number, off = 0): Shape {
  const D = Math.hypot(b.x - a.x, b.y - a.y) || 1e-6, t = { x: (b.x - a.x) / D, y: (b.y - a.y) / D };
  const side = off === 0 ? 1 : Math.sign(off);
  return (u, h) => {
    const ph = Math.PI * bars * u;
    // Rounded into petals (along the way at an arc's tip), but heading
    // straight on at both ends, where it meets the moves either side
    const round = PETAL * h * Math.sin(2 * ph) * Math.sin(Math.PI * u) ** 2;
    const along = D * u - round, o = off * (1 - u) ** 2 + side * h * Math.sin(ph);
    return { mid: { x: a.x + t.x * along, y: a.y + t.y * along }, n: { x: -t.y * o, y: t.x * o } };
  };
}

/**
 * A spin round `c`: they come in together through it, spiral out to
 * radius `r` within a quarter turn, and circle it counter-rotating (passing
 * each other on the axis every half turn), for about `turns` turns. They
 * end side by side at ±r across `axis`, both heading along it (the moth on
 * the right of it when dir is 1, the left when -1). th0: the angle they
 * leave the middle at (picked to carry on the way they came in). k unused.
 */
export function spin(c: Vec, axis: Vec, r: number, turns: number, th0: number, dir: 1 | -1): Shape {
  const a = unit(axis), nr = { x: -a.y, y: a.x };
  // The end: the moth heading along the axis
  const thEnd = dir > 0 ? 1.5 * Math.PI : 0.5 * Math.PI;
  let rem = ((dir * (thEnd - th0)) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
  if (rem < Math.PI) rem += 2 * Math.PI;
  const sweep = 2 * Math.PI * (Math.max(1, turns) - 1) + rem;
  return (u) => {
    const sw = sweep * u, th = th0 + dir * sw;
    const rho = r * Math.sin((Math.PI / 2) * Math.min(1, sw / (Math.PI / 2)));
    const x = rho * Math.cos(th), y = rho * Math.sin(th);
    return { mid: { x: c.x + a.x * x, y: c.y + a.y * x }, n: { x: nr.x * y, y: nr.y * y } };
  };
}

/** Where a spin leaves the moth: -r or +r along the axis's left normal (for the travel after it). */
export const spinExitOff = (r: number, dir: 1 | -1) => (dir > 0 ? -r : r);

/**
 * The spin's start that carries on best from the way they came in
 * (`into`: their headings arriving): the angle and direction whose first
 * headings turn least from those.
 */
export function bestSpinStart(axis: Vec, into: { moth: Vec; cori: Vec }): { th0: number; dir: 1 | -1 } {
  const a = unit(axis), nr = { x: -a.y, y: a.x };
  let best = { th0: 0, dir: 1 as 1 | -1, cost: Infinity };
  for (const dir of [1, -1] as const) for (let k = 0; k < 72; k++) {
    const th = (k / 72) * Math.PI * 2;
    // Spiralling out: they first head straight out from the middle
    const m = { x: a.x * Math.cos(th) + nr.x * Math.sin(th), y: a.y * Math.cos(th) + nr.y * Math.sin(th) };
    const cr = { x: a.x * Math.cos(th) - nr.x * Math.sin(th), y: a.y * Math.cos(th) - nr.y * Math.sin(th) };
    const cost = 2 - (m.x * into.moth.x + m.y * into.moth.y) - (cr.x * into.cori.x + cr.y * into.cori.y);
    if (cost < best.cost) best = { th0: th, dir, cost };
  }
  return { th0: best.th0, dir: best.dir };
}

/**
 * A free orbit round `c` (the ring): out to radius `r`, counter-rotating
 * about `axis` like a spin, sweeping k turns (fitted to its length).
 */
export function orbit(c: Vec, axis: Vec, r: number, th0: number, dir: 1 | -1): Shape {
  const a = unit(axis), nr = { x: -a.y, y: a.x };
  return (u, turns) => {
    const sw = Math.PI * 2 * turns * u, th = th0 + dir * sw;
    const rho = r * (1 - (1 - u) ** 2);
    const x = rho * Math.cos(th), y = rho * Math.sin(th);
    return { mid: { x: c.x + a.x * x, y: c.y + a.y * x }, n: { x: nr.x * y, y: nr.y * y } };
  };
}

// ── Planning ───────────────────────────────────────────────────────────────

/**
 * At each star a spin, then travel on to where it goes next. `stars[k]`:
 * when they're through star k and where it is; `next[k]`: where they go
 * after it, by when (swings: arcs for that travel; 0: one a bar). A spin
 * gets as many turns (up to maxTurns) as leave the travel after it `room`
 * × the straight way at `cruise`; a single turn can tighten to half its
 * radius to fit; failing that (or when the spin or the travel after it
 * would be too short to hand over in and out of), no spin. The travel's
 * arcs take up the rest.
 * Appends to `legs` (whose last leg brings them to the first star).
 */
export function planStars(
  legs: Leg[], stars: readonly { t: number; p: Vec }[], next: readonly { t: number; p: Vec; swings: number }[],
  o: { cruise: number; spinR: number; maxTurns: number; room: number; kMax: number; bars: (t0: number, t1: number) => number },
) {
  stars.forEach((n, k) => {
    const to = next[k], gap = to.t - n.t;
    const axis = { x: to.p.x - n.p.x, y: to.p.y - n.p.y }, D = Math.hypot(axis.x, axis.y);
    const { th0, dir } = bestSpinStart(axis, headings(legs[legs.length - 1], "end"));
    let leg: Leg | null = null, r = o.spinR;
    const tries = [...Array.from({ length: o.maxTurns }, (_, i) => [o.maxTurns - i, 1]), [1, 0.8], [1, 0.65], [1, 0.5]];
    for (const [turns, f] of tries) {
      const shape = spin(n.p, axis, o.spinR * f, turns, th0, dir);
      // Each long enough to hand over in and out of (two blends), or none
      const T = shapeLength(shape, 0) / o.cruise;
      if (T >= 2 * BLEND && gap - T >= Math.max(2 * BLEND, (D * o.room) / o.cruise)) { leg = fixedLeg("spin", n.t, shape, 0, o.cruise); r = o.spinR * f; break; }
    }
    const from = leg ? leg.t1 : n.t, off = leg ? spinExitOff(r, dir) : 0;
    if (leg) legs.push(leg);
    legs.push(fitLeg("travel", from, to.t, o.cruise * (to.t - from), travel(n.p, to.p, to.swings || o.bars(from, to.t), off), o.kMax));
  });
}
