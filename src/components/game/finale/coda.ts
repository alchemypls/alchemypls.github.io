/**
 * The coda, prototyped on its own (owner, 2026-11-30). Scene 13 of the
 * finale (design: Alchemy, star-survey Finale): Triangulum over bars
 * 130–138 of Neeman's recording, the trills, bar 138's fff chord and the
 * rolled run to the top G♯.
 *
 * Cori and the moth run ahead and lay eggs; the music hatches them (owner:
 * "not to have the moth/cori wait for the notes, but to kinda zoom ahead,
 * lay the eggs/bombs then the firework plays the note"):
 * - they fly the red string (the rail) at one steady speed (CRUISE),
 *   AHEAD seconds in front of the music, waltzing: between two stars they
 *   swing out in an arc a bar (3/4), one either side, crossing back
 *   through each other at each bar line and meeting on each star. The
 *   arcs are sized so the
 *   way between two stars takes exactly the music between their notes, so
 *   they never slow down or wait (owner: "they seem to have to wait or
 *   slow down for notes"); a gap too long to fly at CRUISE in the time
 *   (the full tour's jumps) is flown straight, faster;
 * - the run is three more swings at the same speed, from the last star to
 *   the middle, where they meet on its top note; through the ring they
 *   spiral out from the middle, slowing to a drift;
 * - wherever a note will sound they drop an egg: on the star for its note,
 *   wherever they are for the rest of the score (both hands) and the
 *   rolled run;
 * - bars 134–137 (the trills) go by the recording, not the score (owner:
 *   "stick with using the recording, so they match for the trills"): an
 *   egg on every chord heard there, and while the trill sounds a shimmer of
 *   small ones, the moth and Cori laying them by turns (a trill between
 *   the two). The trill's own notes blur under the pedal, so its shimmer
 *   keeps a steady rate rather than following them;
 * - each egg glows, pulses quicker as its note nears, and hatches into its
 *   firework on the note. The run's top note fires every star and the middle.
 * The string follows the music, not them: it lights up as the notes reach
 * it, and every firework plucks it where it goes up.
 *
 * Pure: SkyPlay builds it from the sky, asks for the pose at the
 * recording's time each step and the hatches between two times, and draws
 * the rail and the eggs. Sim units, recording seconds.
 */

import { ONSETS, RECORDING, SCORE } from "../song/recording";
import { mulberry32 } from "../fx/util";

interface Vec { x: number; y: number }

// ── Tuning ────────────────────────────────────────────────────────────────
/** The scene (and the recording) starts this long before bar 130 (s). */
const PREROLL = 3;
/** How far ahead of the music the leaders fly (s): eggs wait this long (owner: half a second more than 1.2). */
const AHEAD = 1.7;
/** How much wider than the play view the camera frames the coda (owner: "slightly bigger… to see the fireworks behind"). */
const VIEW = 1.35;
/** Their steady speed (sim units/s; the moth cruises at 8, boosts to 16). */
const CRUISE = 10;
/** Through the ring their speed falls away over about this long (s). */
const RING_EASE = 4;
/** How round the waltz's arcs are (0: pointed; about 0.35: a round petal). */
const PETAL = 0.35;
/** The run (bar 138's roll) as this many swings, from the last star to the middle. */
const RUN_SWINGS = 3;
/** Seconds of ring after the top note before the scene ends. */
const RING = 16;
/** Firework sizes (× the game's firework size): a star's note, a score note (+ per extra note in the chord), the run, the top. */
const SIZE = { star: 1.1, note: 0.25, chord: 0.05, run: 0.3, trill: 0.15, topStar: 1.6, topMiddle: 2.2 };
/** The trill's shimmer: eggs a second. */
const TRILL_RATE = 8;

/** The coda in score beats: bar 130's downbeat. */
const FROM_BEAT = 388;
/** The stars' notes: bar 130 (the low E comes in), bar 134 (the trills), bar 138 (the fff chord). */
const NODE_BEATS = [388, 400, 412];
/** Beats timed from the recording's attacks: bars 134–137, the trills (to the fff chord). */
const HEARD = [400, 412];
/** The trill sounds until the first chord heard from this beat (bar 137's, at 198.5 s). */
const TRILL_TO_BEAT = 409;

/** Recording seconds of score beat `b` (fractions between beats). */
export function beatTime(b: number): number {
  const B = RECORDING.beats, i = Math.max(0, Math.min(B.length - 2, Math.floor(b)));
  return B[i] + (B[i + 1] - B[i]) * (b - i);
}
/** Score beat at recording second `t` (the inverse). */
function beatAt(t: number): number {
  const B = RECORDING.beats;
  let lo = 0, hi = B.length - 1;
  if (t <= B[0]) return 0;
  if (t >= B[hi]) return hi;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (B[m] <= t) lo = m; else hi = m; }
  return lo + (t - B[lo]) / (B[hi] - B[lo]);
}

/** A note's egg: laid at `drop`, hatches at `at` (recording s). */
export interface CodaEgg { drop: number; at: number; x: number; y: number; size: number; kind: "star" | "note" | "top"; s: number }
export interface CodaScene {
  start: number; end: number;
  /** The rail: a smooth line through the stars, sampled, with arc length. */
  rail: Vec[]; cum: number[];
  /** The music's place on the rail: arc length at each key time (reaches each star on its note). */
  keys: { t: number; s: number }[];
  nodes: { at: number; s: number; star: number; p: Vec }[];
  center: Vec; extent: number; wrapR: number;
  eggs: CodaEgg[];
  /** The fff chord, the run's start, its top note (s). */
  fff: number; rollFrom: number; top: number;
  /** The leaders' flight, leg by leg, in music time (they fly it AHEAD early). */
  legs: Leg[];
}

/**
 * A stretch of the leaders' flight over music time [t0, t1]: sampled
 * points, each a middle plus an offset the moth takes and Cori mirrors
 * (`n`, flipped for her), with arc length (the mean of her way and his, so
 * where the string bends neither rushes). `go(tau)` says how far along (arc length) they are at `tau`.
 */
interface Leg { t0: number; t1: number; mid: Vec[]; n: Vec[]; cum: number[]; go: (tau: number) => number }

const smooth = (u: number) => { const x = Math.max(0, Math.min(1, u)); return x * x * x * (x * (x * 6 - 15) + 10); };

/** Catmull-Rom through `pts` (ends doubled), `per` samples a segment. */
function spline(pts: Vec[], per: number): Vec[] {
  const p = [pts[0], ...pts, pts[pts.length - 1]], out: Vec[] = [];
  for (let i = 1; i < p.length - 2; i++) {
    const [a, b, c, d] = [p[i - 1], p[i], p[i + 1], p[i + 2]];
    for (let k = 0; k < per; k++) {
      const t = k / per, t2 = t * t, t3 = t2 * t;
      const f = (A: number, B: number, C: number, D: number) =>
        0.5 * (2 * B + (-A + C) * t + (2 * A - 5 * B + 4 * C - D) * t2 + (-A + 3 * B - 3 * C + D) * t3);
      out.push({ x: f(a.x, b.x, c.x, d.x), y: f(a.y, b.y, c.y, d.y) });
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

/** The rail point (and its unit tangent) at arc length `s`. */
function railAt(c: Pick<CodaScene, "rail" | "cum">, s: number): { p: Vec; t: Vec } {
  const { rail, cum } = c;
  const L = cum[cum.length - 1], x = Math.max(0, Math.min(L, s));
  let i = 1;
  while (i < cum.length - 1 && cum[i] < x) i++;
  const a = rail[i - 1], b = rail[i], seg = cum[i] - cum[i - 1] || 1, u = (x - cum[i - 1]) / seg;
  const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
  return { p: { x: a.x + dx * u, y: a.y + dy * u }, t: { x: dx / d, y: dy / d } };
}

/**
 * Where the music is on the rail at `t` (arc length): through the keys with
 * a monotone cubic (Fritsch–Carlson), so it flows through each star without
 * stopping and never runs backwards.
 */
function musicS(c: Pick<CodaScene, "keys">, t: number): number {
  const K = c.keys, n = K.length;
  if (t <= K[0].t) return K[0].s;
  if (t >= K[n - 1].t) return K[n - 1].s;
  const d = K.slice(1).map((k, i) => (k.s - K[i].s) / (k.t - K[i].t));
  const m = K.map((_, i) => (i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i])));
  let i = 0;
  while (i < n - 2 && K[i + 1].t < t) i++;
  const h = K[i + 1].t - K[i].t, u = (t - K[i].t) / h, u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * K[i].s + (u3 - 2 * u2 + u) * h * m[i] + (-2 * u3 + 3 * u2) * K[i + 1].s + (u3 - u2) * h * m[i + 1];
}

type Lead = { moth: Vec; cori: Vec; mid: Vec };

const SAMPLES = 1500;

/** Sample `shape(u, k)` (a middle and the moth's offset) over u in [0, 1]. */
function sampleLeg(shape: (u: number, k: number) => { mid: Vec; n: Vec }, k: number) {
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

/**
 * A leg whose way is `len` long: `k` (how loopy the shape is; its length
 * grows with k) found by bisection in [0, kMax]. If even k = 0 is longer,
 * it's flown as that (faster).
 */
function fitLeg(t0: number, t1: number, len: number, shape: (u: number, k: number) => { mid: Vec; n: Vec }, kMax: number, ease?: (tau: number) => number): Leg {
  let lo = 0, hi = kMax, best = sampleLeg(shape, 0);
  if (best.cum[SAMPLES] < len) {
    for (let it = 0; it < 30; it++) {
      const k = (lo + hi) / 2, s = sampleLeg(shape, k);
      if (s.cum[SAMPLES] < len) lo = k; else hi = k;
      best = s;
    }
  }
  const L = best.cum[SAMPLES];
  // Steady by default: arc length in proportion to time
  const frac = ease ?? ((tau: number) => (tau - t0) / (t1 - t0));
  return { t0, t1, ...best, go: (tau) => L * Math.max(0, Math.min(1, frac(tau))) };
}

/** The point `s` along a leg, for the moth (side 1) or Cori (side -1). */
function legAt(l: Leg, s: number): { mid: Vec; moth: Vec; cori: Vec } {
  const { cum } = l;
  let lo = 0, hi = cum.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= s) lo = m; else hi = m; }
  const u = cum[hi] > cum[lo] ? Math.max(0, Math.min(1, (s - cum[lo]) / (cum[hi] - cum[lo]))) : 0;
  const L = (a: Vec, b: Vec) => ({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u });
  const mid = L(l.mid[lo], l.mid[hi]), n = L(l.n[lo], l.n[hi]);
  return { mid, moth: { x: mid.x + n.x, y: mid.y + n.y }, cori: { x: mid.x - n.x, y: mid.y - n.y } };
}

/**
 * The waltz from `a` to `b` over `bars` bars: they part and swing out in
 * an arc a bar, the moth to one side and Cori the other, crossing back
 * through each other on the line at each bar line and swapping sides.
 * Along the straight way between the two, so they mirror exactly (a bend
 * would make the inside arc bunch up and the outside one race); the
 * string between two stars bows only a little off it. k is the arcs'
 * height: a short gap with a long wait gets tall arcs, spread out rather
 * than piled up in loops.
 */
function waltz(a: Vec, b: Vec, bars: number) {
  const D = Math.hypot(b.x - a.x, b.y - a.y) || 1e-6, t = { x: (b.x - a.x) / D, y: (b.y - a.y) / D };
  return (u: number, h: number) => {
    // Rounded into petals: along the way at the arc's tip, back a little where they cross
    const ph = Math.PI * bars * u, along = D * u - PETAL * h * Math.sin(2 * ph), off = h * Math.sin(ph);
    return { mid: { x: a.x + t.x * along, y: a.y + t.y * along }, n: { x: -t.y * off, y: t.x * off } };
  };
}

/** Cori and the moth at `t`: on their flight, AHEAD seconds before the music gets there. */
function leaders(c: CodaScene, t: number): Lead {
  const tau = t + AHEAD, legs = c.legs;
  const l = legs.find((g) => tau < g.t1) ?? legs[legs.length - 1];
  const p = legAt(l, l.go(Math.max(l.t0, tau)));
  return { moth: p.moth, cori: p.cori, mid: p.mid };
}

/**
 * Build the coda from Triangulum's stars (sky indices, positions) and its
 * constellation lines. Stars are ridden in line order from one end.
 */
export function buildCoda(stars: { i: number; x: number; y: number }[], lines: { a: number; b: number }[]): CodaScene {
  // Line order: start at a star with one line, walk the lines
  const deg = new Map<number, number[]>();
  for (const { a, b } of lines) { deg.set(a, [...(deg.get(a) ?? []), b]); deg.set(b, [...(deg.get(b) ?? []), a]); }
  const byI = new Map(stars.map((s) => [s.i, s]));
  let cur = stars.find((s) => (deg.get(s.i)?.length ?? 0) === 1) ?? [...stars].sort((p, q) => p.x - q.x)[0];
  const order = [cur];
  while (order.length < stars.length) {
    const next = (deg.get(cur.i) ?? []).map((j) => byI.get(j)).find((s) => s && !order.includes(s))
      ?? stars.filter((s) => !order.includes(s)).sort((p, q) => Math.hypot(p.x - cur.x, p.y - cur.y) - Math.hypot(q.x - cur.x, q.y - cur.y))[0];
    order.push(next!); cur = next!;
  }
  const center = { x: stars.reduce((s, p) => s + p.x, 0) / stars.length, y: stars.reduce((s, p) => s + p.y, 0) / stars.length };
  let extent = 0, minGap = Infinity;
  for (const p of stars) for (const q of stars) {
    const d = Math.hypot(p.x - q.x, p.y - q.y);
    extent = Math.max(extent, d);
    if (p !== q) minGap = Math.min(minGap, d);
  }
  extent = Math.max(extent, 4);
  const wrapR = Math.max(1.5, Math.min(3, 0.25 * (isFinite(minGap) ? minGap : 6)));

  // The rail comes in from outside the first star, through the three, and
  // ends at the middle (where the run climbs)
  const first = order[0], ox = first.x - center.x, oy = first.y - center.y, ol = Math.hypot(ox, oy) || 1;
  const entry = { x: first.x + (ox / ol) * extent * 0.6, y: first.y + (oy / ol) * extent * 0.6 };
  const PER = 32;
  const rail = spline([entry, ...order.map((s) => ({ x: s.x, y: s.y })), center], PER);
  const cum = [0];
  for (let i = 1; i < rail.length; i++) cum.push(cum[i - 1] + Math.hypot(rail[i].x - rail[i - 1].x, rail[i].y - rail[i - 1].y));
  const nodes = order.map((s, k) => ({ at: beatTime(NODE_BEATS[Math.min(k, NODE_BEATS.length - 1)]), s: cum[(k + 1) * PER], star: s.i, p: { x: s.x, y: s.y } }));
  const fff = nodes[nodes.length - 1].at, top = beatTime(SCORE[SCORE.length - 1][0]);
  const start = nodes[0].at - AHEAD - PREROLL;
  const L = cum[cum.length - 1];
  const keys = [{ t: start, s: 0 }, ...nodes.map((n) => ({ t: n.at, s: n.s })), { t: top, s: L }];
  const c: CodaScene = {
    start, end: Math.min(RECORDING.length, top + RING), rail, cum, keys, nodes, center, extent, wrapR, eggs: [],
    fff, rollFrom: fff + 0.5, top, legs: [],
  };

  // Their flight: waltz in to the first star, from star to star, then the
  // run into the middle and the ring
  const bars = (t0: number, t1: number) => Math.max(1, Math.round((beatAt(t1) - beatAt(t0)) / 3));
  const stops = [{ t: start + AHEAD, p: entry }, ...nodes.map((n) => ({ t: n.at, p: n.p }))];
  for (let i = 0; i + 1 < stops.length; i++) {
    const a = stops[i], b = stops[i + 1];
    c.legs.push(fitLeg(a.t, b.t, CRUISE * (b.t - a.t), waltz(a.p, b.p, bars(a.t, b.t)), extent * 3));
  }
  // The run: still waltzing, from the last star to the middle, meeting
  // there on the top note (a spiral round a moving middle sped one of
  // them up and slowed the other)
  const last = nodes[nodes.length - 1];
  c.legs.push(fitLeg(fff, top, CRUISE * (top - fff), waltz(last.p, center, RUN_SWINGS), extent * 3));
  // The ring: from the middle a spiral opening out, their speed easing away
  // (round a still middle, so the two keep even). k: how many turns.
  const rRing = Math.max(wrapR * 1.5, extent * 0.3), tEnd = c.end + AHEAD;
  const away = { x: center.x - last.p.x, y: center.y - last.p.y }, a0 = Math.atan2(away.y, away.x);
  const ringFrac = (tau: number) => (1 - Math.exp(-(tau - top) / RING_EASE)) / (1 - Math.exp(-(tEnd - top) / RING_EASE));
  c.legs.push(fitLeg(top, tEnd, CRUISE * RING_EASE * (1 - Math.exp(-(tEnd - top) / RING_EASE)), (u, turns) => {
    const r = rRing * (1 - (1 - u) ** 2), a = a0 + Math.PI * 2 * turns * u;
    return { mid: center, n: { x: r * Math.cos(a), y: r * Math.sin(a) } };
  }, 12, ringFrac));

  // The eggs. A star's: on the star, laid as they pass it.
  for (const n of nodes) c.eggs.push({ drop: n.at - AHEAD, at: n.at, x: n.p.x, y: n.p.y, size: SIZE.star, kind: "star", s: n.s });
  // The score's other notes from bar 130 on, a firework per onset (a grace
  // note goes with the beat it leads into). The rolled chord (12+ grace
  // notes at once; bar 137's 8-note turn isn't one) is the run: its notes
  // spread upward from just after the fff chord to the top note's attack.
  const groups = new Map<number, number[]>();
  for (const [b, m, d] of SCORE) {
    if (b < FROM_BEAT - 0.2) continue;
    const key = Math.round(b * 1000) / 1000;
    groups.set(key, [...(groups.get(key) ?? []), d <= 0.13 ? -m : m]);
  }
  // by: who lays it (0 the moth, 1 Cori; else by turns)
  const notes: { at: number; size: number; by?: number }[] = [];
  for (const [b, ms] of groups) {
    if (b >= HEARD[0] - 1e-3 && b < HEARD[1] - 0.2) continue; // the recording's below
    const graces = ms.filter((m) => m < 0).sort((p, q) => q - p);
    if (graces.length >= 12) {
      graces.forEach((_, k) => notes.push({ at: c.rollFrom + (top - c.rollFrom) * (k / (graces.length - 1)), size: SIZE.run }));
      continue;
    }
    const lands = graces.length === ms.length ? b + 0.125 : b; // graces alone lead into the next beat
    if (NODE_BEATS.some((n) => Math.abs(n - lands) < 0.01)) continue;
    notes.push({ at: beatTime(b), size: SIZE.note + SIZE.chord * (ms.length - 1) });
  }
  // The trills, from the recording: every chord heard (louder, bigger), and
  // the shimmer from the trills' start until bar 137's chord
  const h0 = beatTime(HEARD[0]), h1 = beatTime(HEARD[1]), held = beatTime(TRILL_TO_BEAT);
  let trillEnd = h1;
  for (const [at, st] of ONSETS) {
    if (at < h0 - 0.08 || at >= h1 - 0.08) continue;
    if (at >= held - 0.05 && trillEnd === h1) trillEnd = at;
    if (nodes.some((n) => Math.abs(n.at - at) < 0.08)) continue; // a star's note
    notes.push({ at, size: SIZE.note * (0.7 + 3 * st) });
  }
  const chords = notes.filter((n) => n.at >= h0 - 0.08).map((n) => n.at);
  for (let k = 0, at = h0 + 1 / TRILL_RATE; at < trillEnd - 0.05; k++, at = h0 + (k + 1) / TRILL_RATE) {
    if (!chords.some((a) => Math.abs(a - at) < 0.06)) notes.push({ at, size: SIZE.trill, by: k % 2 });
  }
  notes.sort((p, q) => p.at - q.at);
  // Laid by one of them, by turns, where they are AHEAD seconds before the note
  notes.forEach((nt, k) => {
    const rnd = mulberry32(Math.floor(nt.at * 1000) + k);
    const l = leaders(c, nt.at - AHEAD), at = (nt.by ?? k % 2) ? l.cori : l.moth;
    const j = c.wrapR * 0.3;
    c.eggs.push({ drop: nt.at - AHEAD, at: nt.at, x: at.x + (rnd() - 0.5) * j, y: at.y + (rnd() - 0.5) * j, size: nt.size, kind: "note", s: musicS(c, nt.at) });
  });
  c.eggs.push({ drop: top - AHEAD, at: top, x: center.x, y: center.y, size: SIZE.topMiddle, kind: "top", s: L });
  c.eggs.sort((p, q) => p.at - q.at);
  return c;
}

export interface CodaPose { moth: Vec; cori: Vec; /** Where the camera looks, and its half-height. */ look: Vec; half: number }

/** Where everyone is at recording time `t`; `play` is the play view's half-height (sim units). */
export function codaPose(c: CodaScene, t: number, play: number): CodaPose {
  const l = leaders(c, t), music = railAt(c, musicS(c, t)).p;
  // Between where the fireworks are going up (behind) and the leaders (ahead)
  const near = VIEW * Math.max(play * 1.2, c.extent * 0.6), run = VIEW * Math.max(play * 1.4, c.extent * 0.85), ring = VIEW * Math.max(play * 1.8, c.extent * 1.3);
  const half = t < c.fff ? near : t < c.top ? near + (run - near) * smooth((t - c.fff) / (c.top - c.fff)) : run + (ring - run) * smooth((t - c.top) / 6);
  const k = 0.55, toMid = t < c.fff ? 0 : Math.min(1, smooth((t - c.fff) / 3));
  const lx = music.x + (l.mid.x - music.x) * k, ly = music.y + (l.mid.y - music.y) * k;
  return { moth: l.moth, cori: l.cori, look: { x: lx + (c.center.x - lx) * toMid, y: ly + (c.center.y - ly) * toMid }, half };
}

export type CodaEvent =
  | { kind: "star"; x: number; y: number; size: number }
  | { kind: "note"; x: number; y: number; size: number }
  | { kind: "top"; stars: Vec[]; center: Vec; size: number; starSize: number };

/** The eggs that hatch in (t0, t1]. */
export function codaEvents(c: CodaScene, t0: number, t1: number): CodaEvent[] {
  const out: CodaEvent[] = [];
  for (const e of c.eggs) {
    if (!(e.at > t0 && e.at <= t1)) continue;
    if (e.kind === "top") out.push({ kind: "top", stars: c.nodes.map((n) => n.p), center: c.center, size: e.size, starSize: SIZE.topStar });
    else out.push({ kind: e.kind, x: e.x, y: e.y, size: e.size });
  }
  return out;
}

/**
 * The rail, the red string: faint ahead of the music, lit where the notes
 * have reached, and plucked by each firework where it goes up (a ripple
 * that rings out over half a second), with a little shimmer from the
 * song's loudness (`level`, 0–1).
 */
export function drawRail(
  ctx: CanvasRenderingContext2D, c: CodaScene, t: number, level: number,
  X: (x: number) => number, Y: (y: number) => number, R: (r: number) => number,
) {
  const lit = musicS(c, t);
  const plucks = c.eggs.filter((e) => t >= e.at && t - e.at < 1.5);
  const w = c.extent * 0.12, base = Math.min(0.4, level * 1.5) * c.wrapR * 0.12;
  const pts = c.rail.map((p, i) => {
    const s = c.cum[i];
    let off = base * Math.sin(s * 1.7 - t * 17);
    for (const e of plucks) {
      const g = Math.exp(-(((s - e.s) / w) ** 2)) * Math.exp(-(t - e.at) / 0.45);
      off += c.wrapR * 0.5 * Math.min(1.5, e.size * 2) * g * Math.sin((s - e.s) * 2.4 - (t - e.at) * 30);
    }
    const j = Math.min(c.rail.length - 1, i + 1), k = Math.max(0, j - 1);
    const dx = c.rail[j].x - c.rail[k].x, dy = c.rail[j].y - c.rail[k].y, d = Math.hypot(dx, dy) || 1;
    return { x: X(p.x - (dy / d) * off), y: Y(p.y + (dx / d) * off), s };
  });
  const width = Math.max(1.4, R(0.09));
  const glow = plucks.reduce((m, e) => Math.max(m, Math.exp(-(t - e.at) / 0.3) * Math.min(1, e.size * 2)), 0);
  ctx.save();
  ctx.lineJoin = "round"; ctx.lineCap = "round";
  // Ahead of the music: a faint hint of the way
  ctx.strokeStyle = "rgba(164,16,28,0.35)"; ctx.lineWidth = width * 0.7;
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.stroke();
  // Where the notes have reached: the string proper, flaring as they go up
  ctx.globalCompositeOperation = "lighter";
  ctx.strokeStyle = `rgba(229,79,41,${(0.6 + 0.35 * glow).toFixed(3)})`;
  ctx.lineWidth = width * (1 + glow);
  ctx.beginPath();
  let started = false;
  for (const p of pts) {
    if (p.s > lit + 1e-6) break;
    if (started) ctx.lineTo(p.x, p.y); else { ctx.moveTo(p.x, p.y); started = true; }
  }
  ctx.stroke();
  ctx.restore();
}

/** The eggs laid and not yet hatched: a warm seed that swells in, then pulses quicker as its note nears. */
export function drawEggs(
  ctx: CanvasRenderingContext2D, c: CodaScene, t: number,
  X: (x: number) => number, Y: (y: number) => number, R: (r: number) => number,
) {
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (const e of c.eggs) {
    if (t < e.drop || t >= e.at) continue;
    const age = t - e.drop, left = e.at - t;
    const grow = Math.min(1, age / 0.25);
    const pulse = 0.5 + 0.5 * Math.sin((1 / Math.max(0.08, left)) * age * 6);
    const r = Math.max(2, R(0.35 + e.size * 0.5)) * grow * (0.85 + 0.25 * pulse) * (1 + 0.6 * Math.max(0, 1 - left / 0.3));
    const x = X(e.x), y = Y(e.y);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r * 2.4);
    g.addColorStop(0, `rgba(255,236,190,${(0.9 * grow).toFixed(3)})`);
    g.addColorStop(0.35, `rgba(255,170,70,${(0.45 * grow).toFixed(3)})`);
    g.addColorStop(1, "rgba(255,120,40,0)");
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r * 2.4, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}
