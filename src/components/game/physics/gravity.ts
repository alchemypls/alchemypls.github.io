import type { Vector2 } from "./vector";

/** Gravitational strength (world-units/sec² at distance 1). */
export const GRAVITY_CONSTANT = 40;

/**
 * Max distance at which a star exerts gravitational pull (world units).
 * Stars are typically 10-30 units apart, so this creates overlapping but not
 * omnipresent wells.
 */
export const GRAVITY_WELL_RADIUS = 10;

/**
 * Minimum effective distance clamp — prevents force from going infinite when
 * the ship is right on top of a star (which collision already handles).
 */
export const GRAVITY_MIN_DIST = 1.0;

/**
 * Scanned stars emit this fraction of full gravity.
 * They're safe to fly through, so their pull is softer — still useful for
 * slingshot routing, but not a hazard.
 */
export const GRAVITY_SCANNED_FACTOR = 0.3;

export interface GravityParams {
  G: number;
  wellRadius: number;
  minDist: number;
  scannedFactor: number;
  /**
   * Distance exponent: pull = G / dist^falloff.
   * 2 = inverse-square (strong only up close), 1 = linear, 0 = flat across the well.
   */
  falloff: number;
  /** Fraction of the well radius over which pull fades to 0 at the rim (0 = hard edge). */
  edgeFade: number;
}

export const DEFAULT_GRAVITY: GravityParams = {
  G: GRAVITY_CONSTANT,
  wellRadius: GRAVITY_WELL_RADIUS,
  minDist: GRAVITY_MIN_DIST,
  scannedFactor: GRAVITY_SCANNED_FACTOR,
  falloff: 2,
  edgeFade: 0,
};

/**
 * Total gravitational acceleration at `pos` from all stars, written to `out`.
 * Pure — used by applyStarGravity and by debug readouts.
 */
export function starGravityAccel(
  pos: Vector2,
  starPositions: ArrayLike<{ x: number; y: number }>,
  isStarScanned: (index: number) => boolean,
  gravityScales: ArrayLike<number> | undefined,
  params: GravityParams,
  out: Vector2,
): Vector2 {
  const { G: baseG, wellRadius, minDist, scannedFactor, falloff, edgeFade } = params;
  const fadeStart = wellRadius * (1 - edgeFade);
  let ax = 0;
  let ay = 0;

  for (let i = 0; i < starPositions.length; i++) {
    const sdx = starPositions[i].x - pos.x;
    const sdy = starPositions[i].y - pos.y;
    const dist = Math.sqrt(sdx * sdx + sdy * sdy);

    if (dist > wellRadius || dist < 0.0001) continue;

    const effectiveDist = Math.max(dist, minDist);
    const G = isStarScanned(i) ? baseG * scannedFactor : baseG;
    const gScale = gravityScales ? (gravityScales[i] ?? 1.0) : 1.0;
    let force = (G * gScale) / Math.pow(effectiveDist, falloff);

    // Smoothstep down to 0 across the rim so crossing the edge isn't a bump
    if (dist > fadeStart && edgeFade > 0) {
      const t = (wellRadius - dist) / (wellRadius - fadeStart);
      force *= t * t * (3 - 2 * t);
    }

    ax += (sdx / dist) * force;
    ay += (sdy / dist) * force;
  }

  out.x = ax;
  out.y = ay;
  return out;
}

/**
 * Apply gravitational pull from star nodes to the ship.
 *
 * Called each frame **after** stepMovement() so that gravity can push the ship
 * past maxSpeed — this is what creates the slingshot effect.
 *
 * `gravityScales` — optional per-star multiplier (e.g. derived from apparent
 * magnitude). Brighter/more-massive stars pass a value > 1.0 for stronger
 * wells; dim stars pass < 1.0. Defaults to 1.0 for each star when omitted.
 *
 * `params` — tuning overrides (the sandbox drives these live); defaults to the
 * module constants above.
 *
 * Mutates `vel` and `pos` in place. Returns the extra position delta so the
 * caller can include it in the swept-collision displacement vectors.
 */
export function applyStarGravity(
  vel: Vector2,
  pos: Vector2,
  starPositions: ArrayLike<{ x: number; y: number }>,
  isStarScanned: (index: number) => boolean,
  delta: number,
  gravityScales?: ArrayLike<number>,
  params: GravityParams = DEFAULT_GRAVITY,
): { dx: number; dy: number } {
  const { x: accelX, y: accelY } = starGravityAccel(
    pos, starPositions, isStarScanned, gravityScales, params, { x: 0, y: 0 },
  );

  // Apply gravity as a velocity impulse (bypasses maxSpeed clamp → slingshot).
  vel.x += accelX * delta;
  vel.y += accelY * delta;

  // Kinematic position correction: Δx = ½at² (small but keeps swept
  // collision accurate when near a star).
  const dx = 0.5 * accelX * delta * delta;
  const dy = 0.5 * accelY * delta * delta;
  pos.x += dx;
  pos.y += dy;

  return { dx, dy };
}
