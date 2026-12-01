/**
 * The coda, prototyped on its own (owner, 2026-11-30). Scene 13 of the
 * finale (design: Alchemy, star-survey Finale): Triangulum over bars
 * 130–138 of Neeman's recording, the trills, bar 138's fff chord and the
 * rolled run to the top G♯.
 *
 * Cori and the moth run ahead and lay eggs; the music hatches them (owner:
 * "not to have the moth/cori wait for the notes, but to kinda zoom ahead,
 * lay the eggs/bombs then the firework plays the note"):
 * - they fly the red string (the rail) without stopping, AHEAD seconds in
 *   front of the music, swaying apart and back once a bar (3/4: a waltz)
 *   and looping round each star in mirrored unison as they pass it;
 * - wherever a note will sound they drop an egg: on the star for its note,
 *   along the rail for the rest of the score (both hands), up a climbing
 *   spiral for the rolled run;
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
/** How far ahead of the music the leaders fly (s): eggs wait this long. */
const AHEAD = 1.2;
/** The loop round a star as they pass it (s). */
const LOOP = 0.9;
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
}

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

/** Where the music is at `t`: on the rail, or the run's spiral (its centre and radius, its turn). */
function musicAt(c: CodaScene, t: number): { mid: Vec; r: number; a: number } {
  const mid = railAt(c, musicS(c, t)).p;
  if (t < c.fff) return { mid, r: 0, a: 0 };
  // A spiral up the run (one even turn), then through the
  // ring it drifts to a stop and draws in (owner's video: a wide, fast
  // spiral drew the moth's wake as huge arcs over the ending)
  const u = smooth((t - c.rollFrom) / (c.top - c.rollFrom));
  const rTop = c.wrapR * 0.6 + c.extent * 0.18;
  if (t < c.top) return { mid, r: c.wrapR * 0.6 + c.extent * 0.18 * u, a: u * Math.PI * 2 };
  const k = 1 - Math.exp(-(t - c.top) / 3);
  return { mid, r: rTop + (c.wrapR * 1.2 - rTop) * smooth((t - c.top) / 5), a: (1 + 0.35 * k) * Math.PI * 2 };
}

/** Cori and the moth at `t`: where the music will be AHEAD seconds on. */
function leaders(c: CodaScene, t: number): Lead {
  const tau = t + AHEAD, m = musicAt(c, tau);
  if (tau >= c.fff) {
    // The run and the ring: the spiral, the two opposite
    const ox = m.r * Math.cos(m.a), oy = m.r * Math.sin(m.a);
    return { moth: { x: m.mid.x + ox, y: m.mid.y + oy }, cori: { x: m.mid.x - ox, y: m.mid.y - oy }, mid: m.mid };
  }
  const { t: tan } = railAt(c, musicS(c, tau)), nrm = { x: -tan.y, y: tan.x };
  // Passing a star: a loop round it, mirrored across the rail
  const n = c.nodes.find((q) => Math.abs(tau - q.at) < LOOP / 2);
  if (n) {
    const u = (tau - (n.at - LOOP / 2)) / LOOP, r = c.wrapR * Math.sin(Math.PI * u), a = Math.PI * 2 * u;
    const ct = r * Math.cos(a), sn = r * Math.sin(a);
    return {
      moth: { x: m.mid.x + ct * tan.x + sn * nrm.x, y: m.mid.y + ct * tan.y + sn * nrm.y },
      cori: { x: m.mid.x + ct * tan.x - sn * nrm.x, y: m.mid.y + ct * tan.y - sn * nrm.y },
      mid: m.mid,
    };
  }
  // On the rail: side by side, swaying apart and back once a bar
  const sway = c.wrapR * (0.35 + 0.25 * Math.sin(Math.PI * 2 * beatAt(tau) / 3));
  return {
    moth: { x: m.mid.x + sway * nrm.x, y: m.mid.y + sway * nrm.y },
    cori: { x: m.mid.x - sway * nrm.x, y: m.mid.y - sway * nrm.y },
    mid: m.mid,
  };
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
  const entry = { x: first.x + (ox / ol) * extent * 0.9, y: first.y + (oy / ol) * extent * 0.9 };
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
    fff, rollFrom: fff + 0.5, top,
  };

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
  const l = leaders(c, t), music = musicAt(c, t).mid;
  // Between where the fireworks are going up (behind) and the leaders (ahead)
  const near = Math.max(play * 1.2, c.extent * 0.6), run = Math.max(play * 1.4, c.extent * 0.85), ring = Math.max(play * 1.8, c.extent * 1.3);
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
