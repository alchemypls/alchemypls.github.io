/**
 * The game world — pure sim: moth flight + the butterfly's silk + the
 * constellation run, stepped together on a fixed timestep.
 *
 * No rendering, input devices or storage: the caller feeds a `WorldInput`
 * each step, reads `out` for what happened (silk events and notes), saves
 * `run.art` when `run.artDirty` is set, and draws the state however it likes.
 */

import {
  SilkConfig, SilkEvent, SilkState, SilkStar, Vec,
  createSilk, recallButterfly, releaseButterfly, stepSilk,
} from "../silk/silkRope";
import {
  BOUNCE, FlightState, FlightTuning, MOTH_RADIUS, SimStar, createFlight, knotMomentum, slingshot, stepFlight, stepMoth,
} from "./flight";
import {
  Art, RunState, RunTuning, createRun, finishConstellation, finishedStars, popStar, resetRun, stepRun,
} from "./run";

export interface SimTuning extends FlightTuning, RunTuning {
  silk: SilkConfig;
}

export interface WorldInput {
  /** Thrust direction, unit length or zero. */
  ix: number;
  iy: number;
  /** Thruster held. */
  boost: boolean;
  /** The orb stick: (ix, iy)'s length is the speed asked for (flight.ts, steerStick). */
  analog?: boolean;
  /** Silk hold (left mouse / space): drives the butterfly and the silk tension. */
  hold: boolean;
}

/**
 * One stick of a constellation's figure, shown as a red string once tied.
 * `group` is the constellation that owns it — a line can reach a star of
 * another constellation (Pegasus's square uses Andromeda's Alpheratz).
 */
export interface ConstellationLine {
  a: number;
  b: number;
  group?: string;
}

/** The moth slammed into a star (at `speed` or more into it, see `SLAM_SPEED`). */
export interface SlamNote {
  type: "slam";
  star: number;
  speed: number;
}

/** Hitting a star at least this fast (units/s, into it) is a slam, not a graze. */
export const SLAM_SPEED = 6;

/** Something that happened, for the log: a silk event, a slam, or a note. */
export type WorldNote = SilkEvent | SlamNote | string;

export interface World {
  /** Sim time (s). */
  time: number;
  /** Every star in play — a whole sky, grouped into constellations (see `SilkStar.group`). */
  stars: SimStar[];
  /** The constellations' "correct" figures. */
  lines: ConstellationLine[];
  flight: FlightState;
  silk: SilkState;
  run: RunState;
  /** What happened since the caller last emptied it. */
  out: WorldNote[];
  /** Sim time the silk last latched onto a star (for the release slingshot's grace). */
  landedAt: number;
}

/** A release this soon after the latch (s) is the latching press still ending: no slingshot. */
export const RELEASE_GRACE = 0.35;

/** Keeps the moth inside a box (e.g. the screen), bouncing off its edges. */
export interface Bounds {
  cx: number;
  cy: number;
  hw: number;
  hh: number;
}

export function createWorld(t: SimTuning, art?: Art): World {
  const at = { x: 0, y: 0 };
  return {
    time: 0,
    stars: [],
    lines: [],
    flight: createFlight(at, t),
    silk: createSilk(at),
    run: createRun(art),
    out: [],
    landedAt: 0,
  };
}

/** Default spawn: a little above the stars' centre. */
export function spawnAbove(stars: SilkStar[]): Vec {
  const minY = Math.min(...stars.map((s) => s.y));
  const cx = stars.reduce((a, s) => a + s.x, 0) / stars.length;
  return { x: cx, y: minY - 5 };
}

/** Load a set of stars (one constellation or a whole sky): fresh moth, silk and run; finished art stays. */
export function loadSky(
  w: World, stars: SimStar[], lines: ConstellationLine[], t: SimTuning, spawn = spawnAbove(stars),
) {
  w.stars = stars;
  w.lines = lines;
  w.time = 0;
  w.flight = createFlight(spawn, t);
  w.silk = createSilk(spawn);
  w.out = [];
  w.landedAt = 0;
  resetRun(w.run);
}

export function knottedStars(w: World): Set<number> {
  return new Set(w.silk.knots.map((k) => k.star));
}

/** Pass the silk's events on, reacting to the ones the run cares about. */
function drainSilk(w: World, t: SimTuning) {
  for (const e of w.silk.events) {
    w.out.push(e);
    if (e.type === "land") w.landedAt = w.time;
    if (e.type === "pop") {
      const note = popStar(w.run, w.stars, e.star, t, w.time, e.knot);
      if (note) w.out.push(note);
    }
    if (e.type === "knot") {
      w.run.knotAt.set(e.star, w.time);
      knotMomentum(w.flight, t, w.time);
    }
    if (e.type === "complete") finishConstellation(w.run);
  }
  w.silk.events = [];
}

export function stepWorld(w: World, input: WorldInput, t: SimTuning, dt: number, bounds?: Bounds) {
  const f = w.flight;
  // Tied to a star, the stick just pushes, like the keys: its velocity
  // steering would fight the silk and the star's pull round the swing
  // (owner's playtests, 2026-12-11)
  const tied = w.silk.phase === "anchored";
  stepFlight(f, tied && input.analog ? { ...input, analog: false } : input, w.stars, knottedStars(w), t, dt, w.time);
  if (f.bump && f.bump.speed >= SLAM_SPEED) w.out.push({ type: "slam", star: f.bump.star, speed: f.bump.speed });

  if (bounds) {
    const hw = bounds.hw - MOTH_RADIUS, hh = bounds.hh - MOTH_RADIUS;
    if (Math.abs(f.moth.x - bounds.cx) > hw) { f.moth.x = bounds.cx + Math.sign(f.moth.x - bounds.cx) * hw; f.vel.x *= -BOUNCE; }
    if (Math.abs(f.moth.y - bounds.cy) > hh) { f.moth.y = bounds.cy + Math.sign(f.moth.y - bounds.cy) * hh; f.vel.y *= -BOUNCE; }
  }

  // Finished stars are slingshots, not knots
  w.silk.finished = finishedStars(w.run, w.stars);
  stepSilk(w.silk, w.stars, f.moth, f.vel, dt, t.silk, input.hold);
  w.time += dt;

  const notes: string[] = [];
  stepRun(w.run, w.stars, t, dt, w.time, notes);
  w.out.push(...notes);
  drainSilk(w, t);
  // Swing keep: the fastest it's gone while tying this star (after the knot's been handled)
  f.tiePeak = w.silk.tie ? Math.max(f.tiePeak, Math.hypot(f.vel.x, f.vel.y)) : 0;
}

/**
 * Slingshot off a finished star: with at least tier 1 wound up, the
 * butterfly lets go and the moth is flung along its direction of travel.
 * `release` (letting go of a hold: Silk, the mouse, Space): any latched silk
 * slingshots, tier 0 at least, and lets go; a constellation half tied starts
 * over (owner, 2026-12-12: "boost, let go, lose the knots"). Not within
 * RELEASE_GRACE of the latch. Returns false if there's nothing to launch.
 */
export function launch(w: World, t: SimTuning, release = false): boolean {
  const any = release && w.silk.phase === "anchored" && w.time - w.landedAt >= RELEASE_GRACE;
  const r = slingshot(w.flight, w.silk, t, w.time, any);
  if (!r) return false;
  recallButterfly(w.silk, w.flight.moth);
  w.silk.events = [];
  w.out.push(`SLINGSHOT ×${r.tier}  +${r.add.toFixed(0)} speed, ${t.slingFreeBoost}s free thrust`);
  return true;
}

/** Hold pressed: launch if wound up, otherwise send the butterfly for the silk. */
export function holdStart(w: World, t: SimTuning): "launch" | "release" {
  if (launch(w, t)) return "launch";
  releaseButterfly(w.silk, w.stars, w.flight.moth);
  drainSilk(w, t);
  return "release";
}

/**
 * Call the butterfly back. Not while she's running a finished constellation
 * ("firing"): cutting the run short would leave its last stars unpopped and the
 * constellation impossible to finish. `force` (progress reset, dev hooks) cuts it anyway.
 */
export function recall(w: World, t: SimTuning, force = false) {
  if (!force && w.silk.phase === "firing") return;
  recallButterfly(w.silk, w.flight.moth);
  drainSilk(w, t);
}

/**
 * Where the moth would coast with no input (for reading slingshot lines).
 * Runs a throwaway copy of the silk too, so tension bends the prediction.
 */
export function predictCoast(w: World, t: SimTuning, seconds: number, hold: boolean, dt = 1 / 60): Vec[] {
  const moth = { ...w.flight.moth }, vel = { ...w.flight.vel };
  const silk = structuredClone(w.silk);
  const out: Vec[] = [{ ...moth }];
  const n = Math.round(seconds / dt);
  for (let i = 1; i <= n; i++) {
    const knotted = new Set(silk.knots.map((k) => k.star));
    const hit = stepMoth(moth, vel, 0, 0, w.stars, knotted, t, dt, w.flight.speedCapNow);
    stepSilk(silk, w.stars, moth, vel, dt, t.silk, hold);
    if (i % 2 === 0 || hit) out.push({ ...moth });
    if (hit) break;
  }
  return out;
}
