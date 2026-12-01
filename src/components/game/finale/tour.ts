/**
 * The finale's tour (owner, 2026-12-01: "go ahead and try to map the full
 * tour… we run through the tour a few times polishing the animations,
 * effects, and timings"): the whole recording, one constellation a scene,
 * cutting from one to the next, ending on the coda (coda.ts).
 *
 * The route goes round the sky once, in the song's three parts:
 * - A (bright, quick): Cassiopeia → Andromeda → Pegasus, the north;
 * - B (slow, singing): Aquarius → Piscis Austrinus → Grus → Phoenix →
 *   Sculptor → Cetus, down the east side and along the south;
 * - A′ (the reprise): Pisces → Aries → Perseus, back up the west;
 * - the coda: Triangulum.
 * The sky is far too big to fly at the moth's pace (about 35 units/s
 * through A and B), so each scene cuts in and flies only the run of its
 * stars it has time for at CRUISE, from the side nearest where the last
 * scene was, spinning at each (moves.ts) on a beat.
 *
 * Every scene is a CodaScene, so SkyPlay runs, frames and draws them all
 * the same way.
 */

import { RECORDING, SCORE } from "../song/recording";
import { mulberry32 } from "../fx/util";
import { AHEAD, type CodaScene, SIZE, beatAt, beatTime, buildCoda, geometry, lineOrder, musicS, spline } from "./coda";
import { type Leg, type Vec, fitLeg, flightAt, headings, planStars, travel } from "./moves";

// ── Tuning ────────────────────────────────────────────────────────────────
/** The route, by the song's parts: [part's start (score beat), its constellations]. */
const ROUTE: [number, string[]][] = [
  [0, ["Cas", "And", "Peg"]],
  [133, ["Aqr", "PsA", "Gru", "Phe", "Scl", "Cet"]],
  [292, ["Psc", "Ari", "Per"]],
];
/** Their steady speed through the tour's scenes (sim units/s; the coda keeps its own). */
const CRUISE = 14;
/** The camera's half-height in the tour, × the play view's. */
const FRAME = 1.3;
/** Spins: radius (× the stars' wrap radius), most turns. */
const SPIN = { r: 1.3, maxTurns: 2 };
/** Each star takes at least this long (s): its spin and some of the way on. */
const STAR_TIME = 1.6;
/** Coming in to the first star and going out past the last: at least this long (s). */
const EDGE_TIME = 1.5;
/** Two stars' notes at least this far apart (s). */
const MIN_GAP = 0.9;

type Star = { i: number; x: number; y: number };
export interface TourSky { stars: readonly { x: number; y: number }[]; groups: ReadonlyMap<string, readonly number[]>; lines: readonly { a: number; b: number; group?: string }[] }

const dist = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);
const unit = (v: Vec): Vec => { const d = Math.hypot(v.x, v.y) || 1; return { x: v.x / d, y: v.y / d }; };
/** The bar line (score beat 1 + 3k) nearest beat `b`. */
const barNear = (b: number) => 1 + 3 * Math.round((b - 1) / 3);
/** A time snapped to the nearest beat (to a bar line when one is within half a beat). */
function onBeat(t: number): number {
  const b = beatAt(t), bar = barNear(b);
  return beatTime(Math.abs(bar - b) <= 0.5 ? bar : Math.round(b));
}

/**
 * One constellation's scene over recording time [start, end): the run of
 * its stars (in line order, from the end nearest `from`) they can fly in
 * the time, each spun on a beat, then out towards `to`.
 */
export function buildScene(group: string, stars: Star[], lines: { a: number; b: number }[], start: number, end: number, from: Vec | null, to: Vec | null): CodaScene {
  const all = lineOrder(stars, lines, from);
  const { center, wrapR } = geometry(stars);
  // In from the side of where they were; out towards where they're going
  const inDir = unit(from ? { x: from.x - all[0].x, y: from.y - all[0].y } : { x: all[0].x - center.x, y: all[0].y - center.y });
  const entry = { x: all[0].x + inDir.x * CRUISE * EDGE_TIME, y: all[0].y + inDir.y * CRUISE * EDGE_TIME };
  // The legs run in music time from the scene's start (eggs for its first
  // notes were laid before the cut) to AHEAD past its end
  const t0 = start, t1 = end + AHEAD;
  const firstAt = t0 + Math.max(EDGE_TIME, (dist(entry, all[0]) * 1.1) / CRUISE);
  // As many stars as fit: the way between them at CRUISE (with room) plus a spin each
  const lastBy = end - 0.3;
  const chosen = [all[0]];
  let way = 0;
  for (let k = 1; k < all.length; k++) {
    const w = way + dist(all[k - 1], all[k]);
    if (firstAt + (w * 1.15) / CRUISE + k * STAR_TIME > lastBy) break;
    chosen.push(all[k]); way = w;
  }
  // Their notes: each gap the time its way needs (and a spin), the time
  // to spare shared out among them in proportion, the last star near the
  // end; on beats
  const need = chosen.map((_, k) => (k === 0 ? 0 : (dist(chosen[k - 1], chosen[k]) * 1.15) / CRUISE + STAR_TIME));
  const total = need.reduce((a, b) => a + b, 0);
  const stretch = total > 0 ? Math.max(1, (lastBy - firstAt) / total) : 1;
  let acc = 0;
  const times: number[] = [];
  for (let k = 0; k < chosen.length; k++) {
    acc += need[k] * stretch;
    // On a beat, but never so as to rush the way in (a held note can make
    // a beat last two seconds): a beat inside [earliest, lastBy], else off
    // the beat
    const ideal = Math.min(lastBy, firstAt + acc);
    const earliest = k === 0 ? t0 + 0.5 : Math.max(times[k - 1] + need[k], times[k - 1] + MIN_GAP);
    if (earliest > lastBy) break;
    let t = onBeat(ideal);
    if (t < earliest || t > lastBy) {
      const lo = Math.ceil(beatAt(earliest)), hi = Math.floor(beatAt(lastBy));
      t = lo <= hi ? beatTime(Math.max(lo, Math.min(hi, Math.round(beatAt(ideal))))) : Math.max(earliest, Math.min(lastBy, ideal));
    }
    times.push(t);
  }
  const used = chosen.slice(0, times.length);
  const exitDir = unit(to ? { x: to.x - used[used.length - 1].x, y: to.y - used[used.length - 1].y } : { x: used[used.length - 1].x - center.x, y: used[used.length - 1].y - center.y });
  const last = used[used.length - 1];
  const exitT = t1 - times[times.length - 1];
  // Out past the last star, near enough to leave time for its spin
  const exit = { x: last.x + exitDir.x * CRUISE * exitT * 0.35, y: last.y + exitDir.y * CRUISE * exitT * 0.35 };

  const PER = 24;
  const rail = spline([entry, ...used.map((s) => ({ x: s.x, y: s.y })), exit], PER);
  const cum = [0];
  for (let i = 1; i < rail.length; i++) cum.push(cum[i - 1] + dist(rail[i], rail[i - 1]));
  const nodes = used.map((s, k) => ({ at: times[k], s: cum[(k + 1) * PER], star: s.i, p: { x: s.x, y: s.y } }));
  const L = cum[cum.length - 1];
  const sc: CodaScene = {
    start, end, rail, cum, keys: [{ t: t0, s: 0 }, ...nodes.map((n) => ({ t: n.at, s: n.s })), { t: t1, s: L }],
    nodes, center, extent: Math.max(8, way), wrapR, eggs: [], fff: Infinity, rollFrom: Infinity, top: Infinity,
    legs: [], frame: FRAME, group,
  };

  // The flight: in to the first star, a spin at each, travel between, out
  const bars = (a: number, b: number) => Math.max(1, Math.round((beatAt(b) - beatAt(a)) / 3));
  const legs: Leg[] = sc.legs;
  legs.push(fitLeg("travel", t0, nodes[0].at, CRUISE * (nodes[0].at - t0), travel(entry, nodes[0].p, bars(t0, nodes[0].at)), 60));
  const next = [...nodes.slice(1).map((n) => ({ t: n.at, p: n.p, swings: 0 })), { t: t1, p: exit, swings: 0 }];
  planStars(legs, nodes.map((n) => ({ t: n.at, p: n.p })), next, { cruise: CRUISE, spinR: wrapR * SPIN.r, maxTurns: SPIN.maxTurns, room: 1.1, kMax: 60, bars });

  // Eggs: the stars' on their notes; the score's other notes from start to
  // end, laid by one of them by turns where they are AHEAD before (a grace
  // note goes with the beat it leads into)
  for (const n of nodes) sc.eggs.push({ drop: n.at - AHEAD, at: n.at, x: n.p.x, y: n.p.y, size: SIZE.star, kind: "star", s: n.s });
  const groups = new Map<number, number>();
  for (const [b, , d] of SCORE) {
    const lands = d <= 0.13 ? Math.round((b + 0.125) * 1000) / 1000 : Math.round(b * 1000) / 1000;
    const at = beatTime(lands);
    if (at < start || at >= end - 0.05) continue;
    groups.set(lands, (groups.get(lands) ?? 0) + 1);
  }
  let k = 0;
  for (const [b, count] of [...groups].sort((p, q) => p[0] - q[0])) {
    const at = beatTime(b);
    if (nodes.some((n) => Math.abs(n.at - at) < 0.05)) continue;
    const rnd = mulberry32(Math.floor(at * 1000) + k);
    const l = flightAt(legs, at), who = k++ % 2 ? l.cori : l.moth, j = wrapR * 0.3;
    sc.eggs.push({ drop: at - AHEAD, at, x: who.x + (rnd() - 0.5) * j, y: who.y + (rnd() - 0.5) * j, size: SIZE.note + SIZE.chord * (count - 1), kind: "note", s: musicS(sc, at) });
  }
  sc.eggs.sort((p, q) => p.at - q.at);
  return sc;
}

/**
 * The whole tour: a scene per constellation along ROUTE, each part's time
 * shared among its constellations by how much there is of each (snapped
 * to bar lines), then the coda.
 */
export function buildTour(sky: TourSky): CodaScene[] {
  const starsOf = (g: string): Star[] => (sky.groups.get(g) ?? []).map((i) => ({ i, x: sky.stars[i].x, y: sky.stars[i].y }));
  const linesOf = (g: string) => sky.lines.filter((l) => l.group === g);
  const coda = buildCoda(starsOf("Tri"), linesOf("Tri"));
  // Each part runs to the next part's start; the last to the coda's
  const parts = ROUTE.map(([b, gs], k) => ({ from: k === 0 ? 0 : beatTime(b), to: k + 1 < ROUTE.length ? beatTime(ROUTE[k + 1][0]) : coda.start, gs }));
  const plan: { g: string; start: number; end: number }[] = [];
  for (const p of parts) {
    // Weight: how far it is through its stars (a big constellation gets longer), softened
    const w = p.gs.map((g) => { const o = lineOrder(starsOf(g), linesOf(g)); let d = 0; for (let k = 1; k < o.length; k++) d += dist(o[k - 1], o[k]); return Math.sqrt(d + 50); });
    const W = w.reduce((a, b) => a + b, 0);
    let at = p.from;
    p.gs.forEach((g, k) => {
      const raw = at + (p.to - p.from) * (w[k] / W);
      const end = k === p.gs.length - 1 ? p.to : beatTime(barNear(beatAt(raw)));
      plan.push({ g, start: at, end });
      at = end;
    });
  }
  const centers = plan.map((p) => geometry(starsOf(p.g)).center);
  const scenes = plan.map((p, k) => buildScene(p.g, starsOf(p.g), linesOf(p.g), p.start, p.end,
    k ? centers[k - 1] : null, k + 1 < plan.length ? centers[k + 1] : coda.center));
  return [...scenes, coda];
}

/** The scene playing at recording time `t` (the last once past them all). */
export function sceneAt(scenes: readonly CodaScene[], t: number): number {
  const k = scenes.findIndex((s) => t < s.end);
  return k < 0 ? scenes.length - 1 : k;
}

/** How long the tour runs (s of the recording). */
export const tourEnd = (scenes: readonly CodaScene[]) => scenes[scenes.length - 1]?.end ?? RECORDING.length;

/** Which way they're heading as a scene ends (for checks). */
export const sceneExit = (s: CodaScene) => headings(s.legs[s.legs.length - 1], "end");
