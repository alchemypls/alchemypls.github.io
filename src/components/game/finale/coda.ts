/**
 * The coda, prototyped on its own (owner, 2026-11-30: "update alchemy
 * finale page then create the coda prototype"). Scene 13 of the finale
 * (design: Alchemy, star-survey Finale): Triangulum over bars 130–138 of
 * Neeman's recording, the trills, bar 138's fff chord and the rolled run to
 * the top G♯.
 *
 * Cori and the moth lead (Finale h-leaders): they ride the red string (the
 * rail) through Triangulum's three stars ahead of the music, swaying once a
 * bar between stops (3/4: a waltz), and waltz round each star in mirrored
 * unison, the moth one way and Cori the other, meeting on the star as its
 * note lands. That's when its firework goes up. The rest of the score goes
 * up as smaller fireworks behind them (h-notes-split); the rolled run is a
 * spiral they climb, a burst per note, and its top note fires everything.
 * Then they circle while the last chord rings and the camera pulls back.
 *
 * Pure: SkyPlay builds it from the sky, asks for the pose at the
 * recording's time each step, the events between two times, and draws the
 * rail with `drawRail`. Everything is in sim units and recording seconds.
 */

import { RECORDING, SCORE } from "../song/recording";
import { mulberry32 } from "../fx/util";

interface Vec { x: number; y: number }

// ── Tuning ────────────────────────────────────────────────────────────────
/** The scene (and the recording) starts this long before bar 130 (s). */
const PREROLL = 2.5;
/** Each waltz round a star, closing on its note (s). */
const WRAP = 1.1;
/** The camera looks this far ahead of the leaders (s). */
const LEAD = 0.6;
/** Seconds of ring after the top note before the scene ends. */
const RING = 16;

/** The coda in score beats: bar 130's downbeat, the stars' notes, the roll. */
const FROM_BEAT = 388;
/** Bar 130 (the low E comes in), bar 134 (the trills), bar 138 (the fff chord). */
const NODE_BEATS = [388, 400, 412];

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

export interface CodaBurst { at: number; size: number; roll: number | null }
export interface CodaScene {
  start: number; end: number;
  /** The rail: a smooth line through the stars, sampled, with arc length. */
  rail: Vec[]; cum: number[];
  /** Each star's note: when (s), where on the rail (arc length), which star (sky index). */
  nodes: { at: number; s: number; star: number; p: Vec }[];
  center: Vec; extent: number; wrapR: number;
  /** The score's other notes, a firework each (chords as one). */
  bursts: CodaBurst[];
  /** The rolled run: from, its top note (s). */
  rollFrom: number; top: number;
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
  const nodes = order.map((s, k) => ({ at: beatTime(NODE_BEATS[k] ?? NODE_BEATS[NODE_BEATS.length - 1]), s: cum[(k + 1) * PER], star: s.i, p: { x: s.x, y: s.y } }));

  // The score's notes from bar 130 on, a burst per onset (a grace note goes
  // with the beat it leads into); the stars' own beats are theirs. The
  // rolled chord (12+ grace notes at once; bar 137's 8-note turn is not) is the run: its notes spread
  // upward from just after the fff chord to the top note's attack.
  const groups = new Map<number, number[]>();
  for (const [b, m, d] of SCORE) {
    if (b < FROM_BEAT - 0.2) continue;
    const key = Math.round(b * 1000) / 1000;
    groups.set(key, [...(groups.get(key) ?? []), d <= 0.13 ? -m : m]);
  }
  const top = beatTime(SCORE[SCORE.length - 1][0]);
  const fff = nodes[nodes.length - 1].at;
  const rollFrom = fff + 0.5;
  const bursts: CodaBurst[] = [];
  for (const [b, ms] of groups) {
    const graces = ms.filter((m) => m < 0).map((m) => -m).sort((p, q) => p - q);
    if (graces.length >= 12) {
      graces.forEach((m, k) => bursts.push({ at: rollFrom + (top - rollFrom) * (k / (graces.length - 1)), size: 0.45 + 0.03 * (m - 40) / 4, roll: k }));
      continue;
    }
    const lands = graces.length === ms.length ? b + 0.125 : b; // graces alone: they lead into the next beat
    if (NODE_BEATS.some((n) => Math.abs(n - lands) < 0.01)) continue;
    bursts.push({ at: beatTime(b), size: 0.35 * (1 + 0.25 * (ms.length - 1)), roll: null });
  }
  bursts.sort((p, q) => p.at - q.at);
  return { start: nodes[0].at - WRAP - PREROLL, end: Math.min(RECORDING.length, top + RING), rail, cum, nodes, center, extent, wrapR, bursts, rollFrom, top };
}

/** The rail point (and its unit tangent) at arc length `s`. */
function railAt(c: CodaScene, s: number): { p: Vec; t: Vec } {
  const { rail, cum } = c;
  const L = cum[cum.length - 1], x = Math.max(0, Math.min(L, s));
  let i = 1;
  while (i < cum.length - 1 && cum[i] < x) i++;
  const a = rail[i - 1], b = rail[i], seg = cum[i] - cum[i - 1] || 1, u = (x - cum[i - 1]) / seg;
  const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
  return { p: { x: a.x + dx * u, y: a.y + dy * u }, t: { x: dx / d, y: dy / d } };
}

/** How far along the rail the leaders are at `t`: they reach each star a waltz early and hold there. */
function railS(c: CodaScene, t: number): number {
  let prevT = c.start, prevS = 0;
  for (const n of c.nodes) {
    const arrive = n.at - WRAP;
    if (t < arrive) return prevS + (n.s - prevS) * smooth((t - prevT) / Math.max(0.01, arrive - prevT));
    if (t < n.at) return n.s;
    prevT = n.at; prevS = n.s;
  }
  // The run: on along the last stretch to the middle, by the top note
  const L = c.cum[c.cum.length - 1];
  return prevS + (L - prevS) * smooth((t - prevT) / Math.max(0.01, c.top - prevT));
}

export interface CodaPose { moth: Vec; cori: Vec; /** Where the camera looks, and its half-height. */ look: Vec; half: number }

function leaders(c: CodaScene, t: number): { moth: Vec; cori: Vec; mid: Vec } {
  // The run and the ring: a spiral out from the middle, the two opposite
  if (t >= c.nodes[c.nodes.length - 1].at) {
    const s = railAt(c, railS(c, t)).p;
    const u = smooth((t - c.rollFrom) / (c.top - c.rollFrom));
    const r = c.wrapR * 0.6 + c.extent * 0.32 * u;
    // Turns quicken up the run, then ease off through the ring
    const turns = t < c.top ? 2.5 * u * u : 2.5 + 0.12 * (t - c.top) * Math.exp(-(t - c.top) / 12) * 4;
    const a = turns * Math.PI * 2;
    return {
      moth: { x: s.x + r * Math.cos(a), y: s.y + r * Math.sin(a) },
      cori: { x: s.x - r * Math.cos(a), y: s.y - r * Math.sin(a) },
      mid: s,
    };
  }
  const s = railS(c, t), { p, t: tan } = railAt(c, s), nrm = { x: -tan.y, y: tan.x };
  // At a star: a waltz round it, mirrored across the rail, meeting on it on the note
  const n = c.nodes.find((q) => t >= q.at - WRAP && t < q.at);
  if (n) {
    const u = (t - (n.at - WRAP)) / WRAP, r = c.wrapR * Math.sin(Math.PI * u), a = Math.PI * 2 * u;
    const ct = r * Math.cos(a), sn = r * Math.sin(a);
    return {
      moth: { x: n.p.x + ct * tan.x + sn * nrm.x, y: n.p.y + ct * tan.y + sn * nrm.y },
      cori: { x: n.p.x + ct * tan.x - sn * nrm.x, y: n.p.y + ct * tan.y - sn * nrm.y },
      mid: n.p,
    };
  }
  // On the rail: side by side, swaying apart and back once a bar
  const sway = c.wrapR * (0.35 + 0.25 * Math.sin(Math.PI * 2 * beatAt(t) / 3));
  return {
    moth: { x: p.x + sway * nrm.x, y: p.y + sway * nrm.y },
    cori: { x: p.x - sway * nrm.x, y: p.y - sway * nrm.y },
    mid: p,
  };
}

/** Where everyone is at recording time `t`; `play` is the play view's half-height (sim units). */
export function codaPose(c: CodaScene, t: number, play: number): CodaPose {
  const now = leaders(c, t), ahead = leaders(c, Math.min(c.end, t + LEAD)).mid;
  // Close on the rail; out over the run; out to the whole constellation in the ring
  const near = Math.max(play * 1.1, c.extent * 0.55), run = Math.max(play * 1.4, c.extent * 0.85), ring = Math.max(play * 1.8, c.extent * 1.3);
  const fff = c.nodes[c.nodes.length - 1].at;
  const half = t < fff ? near : t < c.top ? near + (run - near) * smooth((t - fff) / (c.top - fff)) : run + (ring - run) * smooth((t - c.top) / 6);
  const toMid = t < fff ? 0.25 : smooth((t - fff) / 3) * 0.8 + 0.25;
  const look = {
    x: ahead.x + (c.center.x - ahead.x) * Math.min(1, toMid),
    y: ahead.y + (c.center.y - ahead.y) * Math.min(1, toMid),
  };
  return { moth: now.moth, cori: now.cori, look, half };
}

export type CodaEvent =
  | { kind: "star"; star: number; x: number; y: number }
  | { kind: "burst"; x: number; y: number; size: number }
  | { kind: "top"; stars: Vec[]; center: Vec };

/** What goes up in (t0, t1]: the stars on their notes, the score's other notes behind the leaders, the top note. */
export function codaEvents(c: CodaScene, t0: number, t1: number): CodaEvent[] {
  const out: CodaEvent[] = [];
  for (const n of c.nodes) if (n.at > t0 && n.at <= t1) out.push({ kind: "star", star: n.star, x: n.p.x, y: n.p.y });
  for (const b of c.bursts) {
    if (!(b.at > t0 && b.at <= t1)) continue;
    const rnd = mulberry32(Math.floor(b.at * 1000));
    if (b.roll !== null) {
      // The run: each note off one of them, by turns
      const l = leaders(c, b.at), at = b.roll % 2 ? l.cori : l.moth;
      out.push({ kind: "burst", x: at.x + (rnd() - 0.5) * c.wrapR * 0.5, y: at.y + (rnd() - 0.5) * c.wrapR * 0.5, size: b.size });
    } else {
      // Behind them on the rail, a little to one side
      const s = railS(c, b.at) - c.extent * (0.12 + 0.25 * rnd()), { p, t } = railAt(c, s);
      const side = (rnd() - 0.5) * c.extent * 0.45;
      out.push({ kind: "burst", x: p.x - t.y * side, y: p.y + t.x * side, size: b.size });
    }
  }
  if (c.top > t0 && c.top <= t1) out.push({ kind: "top", stars: c.nodes.map((n) => n.p), center: c.center });
  return out;
}

/**
 * The rail, the red string: faint ahead, bright where they've been, and
 * vibrating with the music (`level`, the song's loudness 0–1): a standing
 * wave between the stars, like a plucked string.
 */
export function drawRail(
  ctx: CanvasRenderingContext2D, c: CodaScene, t: number, level: number,
  X: (x: number) => number, Y: (y: number) => number, R: (r: number) => number,
) {
  const at = t >= c.nodes[c.nodes.length - 1].at ? c.cum[c.cum.length - 1] : railS(c, t);
  const fixed = [0, ...c.nodes.map((n) => n.s), c.cum[c.cum.length - 1]];
  const amp = Math.min(1.6, level * 5) * c.wrapR * 0.35;
  const pts = c.rail.map((p, i) => {
    const s = c.cum[i];
    let k = 1;
    while (k < fixed.length - 1 && fixed[k] < s) k++;
    const a = fixed[k - 1], b = fixed[k], env = b > a ? Math.sin(Math.PI * (s - a) / (b - a)) : 0;
    const j = Math.min(c.rail.length - 1, i + 1), dx = c.rail[j].x - p.x, dy = c.rail[j].y - p.y, d = Math.hypot(dx, dy) || 1;
    const off = amp * env * Math.sin(s * 2.2 - t * 23);
    return { x: X(p.x - (dy / d) * off), y: Y(p.y + (dx / d) * off), s };
  });
  const width = Math.max(1.4, R(0.09));
  ctx.save();
  ctx.lineJoin = "round"; ctx.lineCap = "round";
  // Ahead: a faint hint of the way
  ctx.strokeStyle = "rgba(164,16,28,0.35)"; ctx.lineWidth = width * 0.7;
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.stroke();
  // Where they've been: the string proper, glowing with the music
  ctx.globalCompositeOperation = "lighter";
  ctx.strokeStyle = `rgba(229,79,41,${(0.55 + Math.min(0.4, level * 2)).toFixed(3)})`;
  ctx.lineWidth = width * (1 + Math.min(1, level * 3));
  ctx.beginPath();
  let started = false;
  for (const p of pts) {
    if (p.s > at) break;
    if (started) ctx.lineTo(p.x, p.y); else { ctx.moveTo(p.x, p.y); started = true; }
  }
  ctx.stroke();
  ctx.restore();
}
