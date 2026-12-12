/**
 * Moth flight — pure sim, no rendering.
 *
 * Thrust / drag / soft speed cap, star gravity, solid stars, and the
 * thruster's energy (drains while boosting, locks out when dry until Shift is
 * let go, recharges after a pause). A slingshot off a finished star gives a
 * speed burst, a raised top speed and a few seconds of free thruster.
 *
 * Momentum (owner's pick from the momentum doc, 2026-11-26: "gain and then
 * maintain", Tribes skiing):
 * - Glide: light drag while coasting or thrusting; the old heavy drag only
 *   when steering against your motion (that's the brake).
 * - Soft top speed: thrust can't push past it, but speed you gained some
 *   other way (a star's gravity, a knot, a slingshot) isn't clipped: it
 *   bleeds off at a steady `overspeedBleed`, so a fast run stays fast.
 * - Knot kick: each knot pushes you on along your heading and lifts top
 *   speed for a moment.
 * - Swing keep: on the knot you leave at (most of) the fastest you went
 *   while circling that star, along the tangent, so the silk's pull on the
 *   way round doesn't cost you the swing.
 */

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
/** The moth hitting a star: which one, and how fast it was going into it. */
export interface Bump {
  star: number;
  speed: number;
}

/** Fraction of speed kept when bouncing off a star (or a wall). */
export const BOUNCE = 0.4;

export interface FlightTuning {
  accel: number;
  /** Glide: drag per 1/60 s while coasting or thrusting along (1 = none). */
  drag: number;
  /** Drag while steering against your motion: the brake. */
  brakeDrag: number;
  maxSpeed: number;
  /** Soft top speed: speed above the cap in force bleeds off at this rate (units/s²) instead of being clipped. */
  softCap: boolean;
  overspeedBleed: number;
  /** Knot kick: speed added along your heading on each knot, top speed lifted by `knotKickCap` for `knotKickSeconds`. */
  knotKick: number;
  knotKickCap: number;
  knotKickSeconds: number;
  /** Swing keep: on a knot, leave at least this fraction of the fastest you went while tying that star (0 = off). */
  swingKeep: number;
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
  /** The orb stick (analog): how hard it turns the velocity (and brakes), × accel. */
  stickSteer: number;
  /** The orb stick: how fast it speeds up along the stick, × accel. */
  stickAccel: number;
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
  /** Sim time until which a knot kick lifts top speed. */
  kickUntil: number;
  /** Fastest the moth has gone while tying the current star (for swing keep); 0 when not tying. */
  tiePeak: number;
  /** The star it hit this step, if any. */
  bump: Bump | null;
}

export interface FlightInput {
  /** Thrust direction: unit length or zero (keys); with `analog`, its length (0…1) is the speed asked for. */
  ix: number;
  iy: number;
  /** Thruster held. */
  boost: boolean;
  /** The orb stick: steer toward a velocity (see steerStick) instead of thrusting. */
  analog?: boolean;
}

/**
 * The orb stick (playtests, 2026-12-10: phone players overshot and couldn't
 * turn): how far you push is the speed you want, from a crawl to full speed
 * at full tilt, and the velocity is steered toward it, so a turn bends the
 * path instead of fighting the old momentum. Over top speed (a slingshot, a
 * star's pull) the stick only turns you; the excess bleeds off as before.
 * Let go and the moth glides as with the keys.
 */
function steerStick(vel: Vec, ix: number, iy: number, cap: number, accel: number, t: FlightTuning, dt: number) {
  const m = Math.hypot(ix, iy);
  if (m < 1e-6) return;
  const ux = ix / m, uy = iy / m;
  const s0 = Math.hypot(vel.x, vel.y);
  const target = s0 > cap ? s0 : Math.min(1, m) * cap;
  // Along the stick: speeding up is gentle (owner, 2026-12-10: "jumps gears
  // too quickly"); slowing down or reversing gets the turn's authority
  const along = vel.x * ux + vel.y * uy;
  const up = target - along;
  const alongMost = (up > 0 && along >= 0 ? t.stickAccel : t.stickSteer) * accel * dt;
  const dAlong = Math.max(-alongMost, Math.min(alongMost, up));
  // Across it: the turn
  let cx = -(vel.x - along * ux), cy = -(vel.y - along * uy);
  const cl = Math.hypot(cx, cy), crossMost = t.stickSteer * accel * dt;
  if (cl > crossMost) {
    cx *= crossMost / cl;
    cy *= crossMost / cl;
  }
  vel.x += ux * dAlong + cx;
  vel.y += uy * dAlong + cy;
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
    kickUntil: 0,
    tiePeak: 0,
    bump: null,
  };
}

/** Steering against your motion by more than this (cosine) brakes. */
const BRAKE_DOT = -0.3;

/**
 * Thrust → drag → top speed → move (see the header's Momentum). Under the
 * cap: light glide drag, or the brake drag when steering against the motion.
 * Over it: thrust can turn you but not add speed, and the excess bleeds off
 * at `overspeedBleed` (with `softCap` off it's clipped, as before).
 */
function stepGlide(
  pos: Vec, vel: Vec, ix: number, iy: number, accel: number, t: FlightTuning, cap: number, dt: number,
) {
  const s0 = Math.hypot(vel.x, vel.y);
  const brake = s0 > 0.1 && (ix * vel.x + iy * vel.y) / s0 < BRAKE_DOT;
  vel.x += ix * accel * dt;
  vel.y += iy * accel * dt;
  const keep = Math.pow(brake ? Math.min(t.brakeDrag, t.drag) : t.drag, dt * 60);
  const sp = Math.hypot(vel.x, vel.y);
  let want = sp * keep;
  if (want > cap) {
    want = t.softCap ? Math.max(cap, Math.min(sp, s0) * (brake ? keep : 1) - t.overspeedBleed * dt) : cap;
  }
  if (sp > 1e-9) {
    vel.x *= want / sp;
    vel.y *= want / sp;
  }
  pos.x += vel.x * dt;
  pos.y += vel.y * dt;
}

/**
 * One moth physics tick: thrust/drag/cap → star gravity → solid stars.
 * Shared by the live sim and the coasting-path prediction. Returns the
 * hardest star it hit this tick (its index and the speed it hit at, along the
 * normal), or null.
 */
export function stepMoth(
  moth: Vec, vel: Vec, ix: number, iy: number,
  stars: SimStar[], knotted: ReadonlySet<number>, t: FlightTuning, dt: number,
  cap = t.maxSpeed, accelMul = 1,
): Bump | null {
  stepGlide(moth, vel, ix, iy, t.accel * accelMul, t, cap, dt);
  if (t.gravityOn) {
    applyStarGravity(vel, moth, stars, (i) => knotted.has(i), dt, massesOf(stars), t.gravity);
  }

  let hit: Bump | null = null;
  for (let i = 0; i < stars.length; i++) {
    const st = stars[i];
    const dx = moth.x - st.x, dy = moth.y - st.y;
    const d = Math.hypot(dx, dy);
    const min = st.r + MOTH_RADIUS;
    if (d >= min || d < 1e-6) continue;
    const nx = dx / d, ny = dy / d;
    moth.x = st.x + nx * min;
    moth.y = st.y + ny * min;
    const vn = vel.x * nx + vel.y * ny;
    if (!hit || -vn > hit.speed) hit = { star: i, speed: Math.max(0, -vn) };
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
  const kick = time < f.kickUntil ? t.knotKickCap : 0;
  f.speedCapNow = Math.max((f.boosting ? t.boostMaxSpeed : t.maxSpeed) + kick, f.speedCapNow - t.boostFalloff * dt);

  const accelMul = f.boosting ? t.boostAccel : 1;
  if (input.analog) {
    steerStick(f.vel, input.ix, input.iy, f.speedCapNow, t.accel * accelMul, t, dt);
    f.bump = stepMoth(f.moth, f.vel, 0, 0, stars, knotted, t, dt, f.speedCapNow, accelMul);
  } else {
    f.bump = stepMoth(f.moth, f.vel, input.ix, input.iy, stars, knotted, t, dt, f.speedCapNow, accelMul);
  }
}

/**
 * A knot just tied: swing keep (leave at least `swingKeep` × the fastest you
 * went round that star), then the knot kick on top, along your heading.
 */
export function knotMomentum(f: FlightState, t: FlightTuning, time: number) {
  const sp = Math.hypot(f.vel.x, f.vel.y);
  if (sp > 0.1) {
    const want = Math.max(sp, t.swingKeep * f.tiePeak) + t.knotKick;
    f.vel.x *= want / sp;
    f.vel.y *= want / sp;
  }
  if (t.knotKickCap > 0 && t.knotKickSeconds > 0) f.kickUntil = time + t.knotKickSeconds;
  f.tiePeak = 0;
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
 * (the caller recalls the butterfly). `anyTier` (a release, see world.launch):
 * tier 0 flings too, with `slingBase`.
 */
export function slingshot(
  f: FlightState, silk: SilkState, t: FlightTuning, time: number, anyTier = false,
): { tier: number; add: number } | null {
  const { tier } = slingshotTier(silk);
  if (tier < 1 && !anyTier) return null;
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
