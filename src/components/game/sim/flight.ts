/**
 * Moth flight — pure sim, no rendering.
 *
 * Thrust / drag / soft speed cap, star gravity, solid stars, and the
 * thruster's energy (drains while boosting, locks out when dry until Shift is
 * let go, recharges after a pause). A slingshot off a finished star gives a
 * speed burst, a raised top speed and a few seconds of free thruster.
 */

import { stepMovement } from "../physics/movement";
import { GravityParams, applyStarGravity, starGravityAccel } from "../physics/gravity";
import { SilkState, SilkStar, Vec, slingshotTier } from "../silk/silkRope";

export const MOTH_RADIUS = 0.3;

/** A star as the flight sees it: a solid circle with a gravity well. */
export interface SimStar extends SilkStar {
  /** Gravity multiplier (brighter / heavier stars pull harder); default 1. */
  mass?: number;
}

/** Per-star gravity multipliers, built once per star list. */
const massCache = new WeakMap<SimStar[], number[] | undefined>();
function massesOf(stars: SimStar[]): number[] | undefined {
  if (!massCache.has(stars)) {
    massCache.set(stars, stars.some((s) => s.mass !== undefined) ? stars.map((s) => s.mass ?? 1) : undefined);
  }
  return massCache.get(stars);
}
/** Fraction of speed kept when bouncing off a star (or a wall). */
export const BOUNCE = 0.4;

export interface FlightTuning {
  accel: number;
  drag: number;
  maxSpeed: number;
  /** Thruster (Shift): top speed and thrust multiplier while held. */
  boostMaxSpeed: number;
  boostAccel: number;
  /** After letting go of the thruster, top speed eases back at this rate (units/sec²). */
  boostFalloff: number;
  /** Thruster energy: seconds of boost on a full bar. */
  boostEnergy: number;
  /** Recharge starts this long after you stop boosting (s). */
  boostRegenDelay: number;
  /** Seconds of boost recharged per second. */
  boostRegenRate: number;
  /** Slingshot launch: speed added = base + perTier × tier; top speed +3 per tier. */
  slingBase: number;
  slingPerTier: number;
  /** Seconds of free (undrained) thruster after a slingshot launch. */
  slingFreeBoost: number;
  gravityOn: boolean;
  gravity: GravityParams;
}

export interface FlightState {
  moth: Vec;
  vel: Vec;
  /** Thruster firing this step. */
  boosting: boolean;
  /** Seconds of boost left, time since last boosting, and the dry lockout. */
  energy: number;
  sinceBoost: number;
  boostLocked: boolean;
  /** Sim time until which the thruster is free (after a slingshot). */
  freeBoostUntil: number;
  /** Top speed in force (eases down after boosting / a slingshot). */
  speedCapNow: number;
}

export interface FlightInput {
  /** Thrust direction, unit length or zero. */
  ix: number;
  iy: number;
  /** Thruster held. */
  boost: boolean;
}

export function createFlight(at: Vec, t: FlightTuning): FlightState {
  return {
    moth: { ...at },
    vel: { x: 0, y: 0 },
    boosting: false,
    energy: t.boostEnergy,
    sinceBoost: 0,
    boostLocked: false,
    freeBoostUntil: 0,
    speedCapNow: t.maxSpeed,
  };
}

/**
 * One moth physics tick: thrust/drag/cap → star gravity → solid stars.
 * Shared by the live sim and the coasting-path prediction. Returns true if
 * the moth touched a star.
 */
export function stepMoth(
  moth: Vec, vel: Vec, ix: number, iy: number,
  stars: SimStar[], knotted: ReadonlySet<number>, t: FlightTuning, dt: number,
  cap = t.maxSpeed, accelMul = 1,
): boolean {
  stepMovement(moth, vel, ix, iy, t.accel * accelMul, t.drag, cap, dt);
  if (t.gravityOn) {
    applyStarGravity(vel, moth, stars, (i) => knotted.has(i), dt, massesOf(stars), t.gravity);
  }

  let hit = false;
  for (const st of stars) {
    const dx = moth.x - st.x, dy = moth.y - st.y;
    const d = Math.hypot(dx, dy);
    const min = st.r + MOTH_RADIUS;
    if (d >= min || d < 1e-6) continue;
    hit = true;
    const nx = dx / d, ny = dy / d;
    moth.x = st.x + nx * min;
    moth.y = st.y + ny * min;
    const vn = vel.x * nx + vel.y * ny;
    if (vn < 0) {
      vel.x -= (1 + BOUNCE) * vn * nx;
      vel.y -= (1 + BOUNCE) * vn * ny;
    }
  }
  return hit;
}

/**
 * Thruster + movement for one step at sim time `time`.
 *
 * Shift raises top speed and thrust; on release the cap eases back down
 * instead of snapping, so the extra speed tapers off. Energy drains only while
 * actually thrusting with Shift held; once dry it's locked until Shift is let
 * go (no sputtering on the trickle back). Recharge starts after a short pause.
 * After a slingshot the thruster is free for a moment: no drain, no lockout.
 */
export function stepFlight(
  f: FlightState, input: FlightInput, stars: SimStar[], knotted: ReadonlySet<number>,
  t: FlightTuning, dt: number, time: number,
) {
  const thrusting = input.ix !== 0 || input.iy !== 0;
  const free = time < f.freeBoostUntil;
  if (!input.boost || free) f.boostLocked = false;
  f.energy = Math.min(f.energy, t.boostEnergy);
  f.boosting = input.boost && thrusting && !f.boostLocked && (free || f.energy > 0);
  if (f.boosting && !free) {
    f.energy = Math.max(0, f.energy - dt);
    f.sinceBoost = 0;
    if (f.energy === 0) f.boostLocked = true;
  } else {
    f.sinceBoost += dt;
    if (f.sinceBoost >= t.boostRegenDelay) f.energy = Math.min(t.boostEnergy, f.energy + t.boostRegenRate * dt);
  }
  // Top speed eases down toward its target (a slingshot can lift it above
  // the thruster's for a moment)
  f.speedCapNow = Math.max(f.boosting ? t.boostMaxSpeed : t.maxSpeed, f.speedCapNow - t.boostFalloff * dt);

  stepMoth(f.moth, f.vel, input.ix, input.iy, stars, knotted, t, dt, f.speedCapNow, f.boosting ? t.boostAccel : 1);
}

/** Thruster gauge: energy fraction, free (after a slingshot), dry (empty / locked out). */
export function energyGauge(f: FlightState, t: FlightTuning, time: number) {
  const free = time < f.freeBoostUntil;
  return {
    frac: free ? 1 : Math.max(0, Math.min(1, f.energy / t.boostEnergy)),
    free,
    dry: !free && (f.boostLocked || f.energy <= 0),
  };
}

/**
 * Fling the moth off a wound-up finished star along its direction of travel.
 * Returns the tier and speed added, or null if fewer than one tier is wound
 * (the caller recalls the butterfly).
 */
export function slingshot(
  f: FlightState, silk: SilkState, t: FlightTuning, time: number,
): { tier: number; add: number } | null {
  const { tier } = slingshotTier(silk);
  if (tier < 1) return null;
  const sp = Math.hypot(f.vel.x, f.vel.y);
  const dx = sp > 0.1 ? f.vel.x / sp : 0, dy = sp > 0.1 ? f.vel.y / sp : 1;
  const add = t.slingBase + t.slingPerTier * tier;
  f.speedCapNow = Math.max(f.speedCapNow, t.boostMaxSpeed + 3 * tier);
  f.vel.x += dx * add;
  f.vel.y += dy * add;
  f.freeBoostUntil = time + t.slingFreeBoost;
  f.boostLocked = false;
  return { tier, add };
}

/** Gravity acceleration on the moth right now (for the arrow and readout). */
export function gravityAt(moth: Vec, stars: SimStar[], knotted: ReadonlySet<number>, t: FlightTuning) {
  if (!t.gravityOn) return { x: 0, y: 0, len: 0 };
  const a = starGravityAccel(moth, stars, (i) => knotted.has(i), massesOf(stars), t.gravity, { x: 0, y: 0 });
  return { ...a, len: Math.hypot(a.x, a.y) };
}
