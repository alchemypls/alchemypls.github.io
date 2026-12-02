/**
 * The finale's tour: the whole recording as one unbroken flight round the
 * sky, ending in the coda (coda.ts) without a cut (owner, 2026-12-01: "we
 * should try and make the tour one path. so it doesn't have to jump
 * around… hit every constellation, with nodes still having notes just they
 * dont have to be in unlock order… the string could route between nodes,
 * and cori and the moth can fly out and lay the eggs").
 *
 * The route goes round the sky once, in the song's three parts, each part
 * starting on the first star of its first constellation:
 * - A (bright, quick): Cassiopeia → Andromeda → Pegasus, the north;
 * - B (slow, singing): Aquarius → Piscis Austrinus → Grus → Phoenix →
 *   Sculptor → Cetus, down the east side and along the south;
 * - A′ (the reprise): Pisces → Aries → Perseus, back up the west;
 * - the coda: Triangulum, which the string runs straight into.
 * The string (the rail) threads each constellation along its own lines,
 * from the star nearest where it comes in to the star nearest where it goes
 * next, and on across the gap. Each of those stars gets a note (on a beat)
 * and a spin; between them Cori and the moth waltz out either side of the
 * string, laying an egg wherever the score has a note. The pace is steady
 * through each part (the way over its time), never below CRUISE_MIN.
 *
 * The tour is one CodaScene, so SkyPlay runs, frames and draws it like the
 * coda that follows.
 */

import { SCORE } from "../song/recording";
import { mulberry32 } from "../fx/util";
import { AHEAD, type CodaScene, SIZE, beatAt, beatTime, buildCoda, geometry, musicS } from "./coda";
import { type Leg, type Vec, fitLeg, flightAt, planStars, travel } from "./moves";

// ── Tuning ────────────────────────────────────────────────────────────────
/** The route, by the song's parts: [part's start (score beat), its constellations]. */
const ROUTE: [number, string[]][] = [
  [0, ["Cas", "And", "Peg"]],
  [133, ["Aqr", "PsA", "Gru", "Phe", "Scl", "Cet"]],
  [292, ["Psc", "Ari", "Per"]],
];
/** Their steady speed (sim units/s): a part with further to go flies faster, up to CRUISE_MAX (then its string leaves out stars). */
const CRUISE_MIN = 10;
const CRUISE_MAX = 18;
/** The camera's half-height in the tour, × the play view's. */
const FRAME = 1.3;
/** Spins: radius (× the constellation's wrap radius), most turns. */
const SPIN = { r: 1.3, maxTurns: 2 };
/** Each star takes about this long (s): its spin. */
const STAR_TIME = 1.2;
/** Room the way between two stars wants: × the straight way. */
const ROOM = 1.15;
/** The first star's note at least this far in (s): they fly in to it first. */
const LEAD_IN = 2;
/** How far out from the string their waltz may swing (sim units). */
const SWING = 16;
/** Two stars' notes at least this far apart (s). */
const MIN_GAP = 1.5;
/** The string's samples between two stars. */
const PER = 24;

type Star = { i: number; x: number; y: number };
export interface TourSky { stars: readonly { x: number; y: number }[]; groups: ReadonlyMap<string, readonly number[]>; lines: readonly { a: number; b: number; group?: string }[] }

const dist = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);
const nearest = <T extends Vec>(ps: readonly T[], to: Vec) => ps.reduce((m, p) => (dist(p, to) < dist(m, to) ? p : m));
/** The bar line (score beat 1 + 3k) nearest beat `b`. */
const barNear = (b: number) => 1 + 3 * Math.round((b - 1) / 3);
/** A time snapped to the nearest beat (to a bar line when one is within half a beat). */
function onBeat(t: number): number {
  const b = beatAt(t), bar = barNear(b);
  return beatTime(Math.abs(bar - b) <= 0.5 ? bar : Math.round(b));
}

/** The shortest way from `a` to `b` along a constellation's lines (straight across when they don't join). */
function alongLines(stars: Star[], lines: readonly { a: number; b: number }[], a: Star, b: Star): Star[] {
  const byI = new Map(stars.map((s) => [s.i, s]));
  const adj = new Map<number, number[]>();
  for (const l of lines) { adj.set(l.a, [...(adj.get(l.a) ?? []), l.b]); adj.set(l.b, [...(adj.get(l.b) ?? []), l.a]); }
  const d = new Map<number, number>([[a.i, 0]]), prev = new Map<number, number>(), done = new Set<number>();
  for (;;) {
    let cur = -1;
    for (const [i, di] of d) if (!done.has(i) && (cur < 0 || di < d.get(cur)!)) cur = i;
    if (cur < 0 || cur === b.i) break;
    done.add(cur);
    for (const j of adj.get(cur) ?? []) {
      const sj = byI.get(j);
      if (!sj) continue;
      const nd = d.get(cur)! + dist(byI.get(cur)!, sj);
      if (nd < (d.get(j) ?? Infinity)) { d.set(j, nd); prev.set(j, cur); }
    }
  }
  if (!d.has(b.i)) return a === b ? [a] : [a, b];
  const way = [b];
  while (way[0] !== a) way.unshift(byI.get(prev.get(way[0].i)!)!);
  return way;
}

/**
 * The whole tour: one scene from the recording's start to the coda's, its
 * string through every constellation of ROUTE, then the coda carrying on.
 */
export function buildTour(sky: TourSky): CodaScene[] {
  const starsOf = (g: string): Star[] => (sky.groups.get(g) ?? []).map((i) => ({ i, x: sky.stars[i].x, y: sky.stars[i].y }));
  const linesOf = (g: string) => sky.lines.filter((l) => l.group === g);
  const groups = ROUTE.flatMap(([, gs], p) => gs.map((g) => ({ g, part: p, stars: starsOf(g) }))).filter((c) => c.stars.length);
  const centre = (k: number) => geometry(groups[k].stars).center;
  const tri = starsOf("Tri");

  // The string's stars: through each constellation along its lines, in by
  // the star nearest the last one, out by the one nearest the next
  const way: { s: Star; g: string; part: number; wrapR: number; first: boolean }[] = [];
  groups.forEach((c, k) => {
    const next = k + 1 < groups.length ? centre(k + 1) : geometry(tri).center;
    const prev = way.length ? way[way.length - 1].s : null;
    // The first constellation: in from its far side, so they cross it
    const a = prev ? nearest(c.stars, prev) : c.stars.reduce((m, s) => (dist(s, next) > dist(m, next) ? s : m));
    const b = nearest(c.stars, next);
    const { wrapR } = geometry(c.stars);
    alongLines(c.stars, linesOf(c.g), a, b).forEach((s, j) => way.push({ s, g: c.g, part: c.part, wrapR, first: j === 0 && (k === 0 || groups[k - 1].part !== c.part) }));
  });

  // The coda comes in from Perseus' side; the tour ends where its flight
  // starts, the music reaching there as the coda begins
  const coda = buildCoda(tri, linesOf("Tri"), way[way.length - 1].s);
  coda.follows = true;
  const codaIn = flightAt(coda.legs, coda.legs[0].t0).mid, end = coda.legs[0].t0;
  const firstAt = onBeat(LEAD_IN + AHEAD);

  // Each part runs from its first star (on its downbeat) to the next
  // part's (the last to the coda's start); its pace is its way over the
  // time its spins leave
  const at = (k: number) => (k < way.length ? way[k].s : codaIn);
  const span = (p: number) => {
    const anchors = way.map((w, k) => (w.first ? k : -1)).filter((k) => k >= 0);
    const k0 = anchors[p], k1 = p + 1 < anchors.length ? anchors[p + 1] : way.length;
    const T0 = p === 0 ? firstAt : beatTime(ROUTE[way[k0].part][0]);
    const T1 = k1 < way.length ? beatTime(ROUTE[way[k1].part][0]) : coda.start;
    let ways = 0;
    for (let k = k0; k < k1; k++) ways += dist(at(k), at(k + 1)) * ROOM;
    return { k0, k1, T0, T1, ways, pace: ways / Math.max(0.5, T1 - T0 - (k1 - k0) * STAR_TIME) };
  };
  // Too much for a part's time: leave out the stars that save the least
  // way (the string runs straight past them), keeping one a constellation
  for (let p = 0; p < ROUTE.length; p++) {
    for (let sp = span(p); sp.pace > CRUISE_MAX; sp = span(p)) {
      let best = -1, cost = Infinity;
      for (let k = sp.k0 + 1; k < sp.k1; k++) {
        if (way.filter((w) => w.g === way[k].g).length <= 1) continue;
        const c = dist(at(k - 1), at(k)) + dist(at(k), at(k + 1)) - dist(at(k - 1), at(k + 1));
        if (c < cost) { cost = c; best = k; }
      }
      if (best < 0) break;
      way.splice(best, 1);
    }
  }
  const first = way[0].s;
  const out = { x: first.x - (way[1] ?? way[0]).s.x, y: first.y - (way[1] ?? way[0]).s.y }, ol = Math.hypot(out.x, out.y) || 1;
  const entry = { x: first.x + (out.x / ol) * CRUISE_MIN * firstAt, y: first.y + (out.y / ol) * CRUISE_MIN * firstAt };

  // Times: each gap the time its way needs at the part's pace and a spin,
  // the part's time shared out in proportion, on beats
  const times: number[] = [];
  const pace: number[] = [];
  for (let p = 0; p < ROUTE.length; p++) {
    const { k0, k1, T0, T1 } = span(p);
    const cruise = Math.max(CRUISE_MIN, span(p).pace);
    const gaps = Array.from({ length: k1 - k0 }, (_, j) => dist(at(k0 + j), at(k0 + j + 1)) * ROOM);
    const need = gaps.map((g) => g / cruise + STAR_TIME), stretch = (T1 - T0) / need.reduce((a, b) => a + b, 0);
    let ideal = T0;
    for (let k = k0; k < k1; k++) {
      pace[k] = cruise;
      if (k === k0) { times[k] = T0; continue; }
      ideal += need[k - k0 - 1] * stretch;
      const earliest = times[k - 1] + Math.max(MIN_GAP, gaps[k - k0 - 1] / (cruise * 1.25)), latest = T1 - MIN_GAP;
      const t = onBeat(ideal);
      times[k] = t >= earliest && t <= latest ? t : Math.max(earliest, Math.min(latest, ideal));
    }
  }

  // The string: in, straight from star to star (under their waltz, which
  // runs along the straight way), on to the coda
  const pts = [entry, ...way.map((w) => ({ x: w.s.x, y: w.s.y })), codaIn];
  const rail: Vec[] = [];
  for (let k = 0; k + 1 < pts.length; k++) for (let j = 0; j < PER; j++) rail.push({ x: pts[k].x + ((pts[k + 1].x - pts[k].x) * j) / PER, y: pts[k].y + ((pts[k + 1].y - pts[k].y) * j) / PER });
  rail.push(codaIn);
  const cum = [0];
  for (let i = 1; i < rail.length; i++) cum.push(cum[i - 1] + dist(rail[i], rail[i - 1]));
  const nodes = way.map((w, k) => ({ at: times[k], s: cum[(k + 1) * PER], star: w.s.i, p: { x: w.s.x, y: w.s.y } }));
  const L = cum[cum.length - 1], start = 0;
  const sc: CodaScene = {
    start, end: coda.start, rail, cum,
    keys: [{ t: start, s: 0 }, ...nodes.map((n) => ({ t: n.at, s: n.s })), { t: coda.start, s: L }],
    // extent and wrapR here size the string's plucks and the eggs' scatter
    nodes, center: geometry(way.map((w) => w.s)).center, extent: 40, wrapR: 2, eggs: [],
    fff: Infinity, rollFrom: Infinity, top: Infinity, legs: [], frame: FRAME,
  };

  // The flight: in to the first star; at each a spin, then a waltz on to
  // the next at its part's pace
  const bars = (a: number, b: number) => Math.max(1, Math.round((beatAt(b) - beatAt(a)) / 3));
  const legs: Leg[] = sc.legs;
  legs.push(fitLeg("travel", start, nodes[0].at, CRUISE_MIN * (nodes[0].at - start), travel(entry, nodes[0].p, bars(start, nodes[0].at)), SWING));
  nodes.forEach((n, k) => {
    const to = k + 1 < nodes.length ? { t: nodes[k + 1].at, p: nodes[k + 1].p, swings: 0 } : { t: end, p: codaIn, swings: 0 };
    planStars(legs, [{ t: n.at, p: n.p }], [to], { cruise: pace[k], spinR: way[k].wrapR * SPIN.r, maxTurns: SPIN.maxTurns, room: 1.1, kMax: SWING, bars });
  });

  // Eggs: each star's on its note; the score's other notes, laid by one of
  // them by turns where they are AHEAD before (a grace note goes with the
  // beat it leads into)
  for (const n of nodes) sc.eggs.push({ drop: n.at - AHEAD, at: n.at, x: n.p.x, y: n.p.y, size: SIZE.star, kind: "star", s: n.s });
  const notes = new Map<number, number>();
  for (const [b, , d] of SCORE) {
    const lands = d <= 0.13 ? Math.round((b + 0.125) * 1000) / 1000 : Math.round(b * 1000) / 1000;
    const at = beatTime(lands);
    if (at < start || at >= coda.start - 0.05) continue;
    notes.set(lands, (notes.get(lands) ?? 0) + 1);
  }
  let k = 0;
  for (const [b, count] of [...notes].sort((p, q) => p[0] - q[0])) {
    const at = beatTime(b);
    if (nodes.some((n) => Math.abs(n.at - at) < 0.05)) continue;
    const rnd = mulberry32(Math.floor(at * 1000) + k);
    const l = flightAt(legs, at), who = k++ % 2 ? l.cori : l.moth, j = 0.6;
    sc.eggs.push({ drop: at - AHEAD, at, x: who.x + (rnd() - 0.5) * j, y: who.y + (rnd() - 0.5) * j, size: SIZE.note + SIZE.chord * (count - 1), kind: "note", s: musicS(sc, at) });
  }
  sc.eggs.sort((p, q) => p.at - q.at);
  return [sc, coda];
}

/** The scene playing at recording time `t` (the last once past them all). */
export function sceneAt(scenes: readonly CodaScene[], t: number): number {
  const k = scenes.findIndex((s) => t < s.end);
  return k < 0 ? scenes.length - 1 : k;
}
