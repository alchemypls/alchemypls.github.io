import type { Vector2 } from "./vector";

export interface MovementResult {
  preMoveX: number;
  preMoveY: number;
  moveX: number;
  moveY: number;
}

/**
 * Full movement step: acceleration → drag → speed clamp → position integration.
 * Mutates `pos` and `vel` in place. Returns pre/post-move data for swept collision.
 */
export function stepMovement(
  pos: Vector2,
  vel: Vector2,
  inputX: number,
  inputY: number,
  accel: number,
  drag: number,
  maxSpeed: number,
  delta: number,
): MovementResult {
  // Acceleration
  vel.x += inputX * accel * delta;
  vel.y += inputY * accel * delta;

  // Drag (frame-rate independent)
  const frameDrag = Math.pow(drag, delta * 60);
  vel.x *= frameDrag;
  vel.y *= frameDrag;

  // Speed clamp
  const speedSq = vel.x * vel.x + vel.y * vel.y;
  if (speedSq > maxSpeed * maxSpeed) {
    const speed = Math.sqrt(speedSq);
    vel.x = (vel.x / speed) * maxSpeed;
    vel.y = (vel.y / speed) * maxSpeed;
  }

  // Save pre-move position
  const preMoveX = pos.x;
  const preMoveY = pos.y;

  // Integrate position
  pos.x += vel.x * delta;
  pos.y += vel.y * delta;

  return {
    preMoveX,
    preMoveY,
    moveX: pos.x - preMoveX,
    moveY: pos.y - preMoveY,
  };
}

// ── Arena boundary ────────────────────────────────────────────────────────────
// World-unit extents derived from the convex-hull zones in constellation_zones.json
// (zone pre-scale × 2, padded 4 pre-scale units outward from the node cluster).
export const ARENA_BOUNDS = {
  xMin: -135,
  xMax:  104,
  yMin: -118,
  yMax:  250,
} as const;

/**
 * Clamp ship inside the arena, bouncing the perpendicular velocity component.
 * Call this after all other physics passes (star collision, etc).
 * Mutates `pos` and `vel` in place.
 */
export function resolveArenaWalls(
  pos: Vector2,
  vel: Vector2,
  radius: number,
  restitution = 0.55,
): void {
  if (pos.x - radius < ARENA_BOUNDS.xMin) {
    pos.x = ARENA_BOUNDS.xMin + radius;
    if (vel.x < 0) vel.x = -vel.x * restitution;
  } else if (pos.x + radius > ARENA_BOUNDS.xMax) {
    pos.x = ARENA_BOUNDS.xMax - radius;
    if (vel.x > 0) vel.x = -vel.x * restitution;
  }
  if (pos.y - radius < ARENA_BOUNDS.yMin) {
    pos.y = ARENA_BOUNDS.yMin + radius;
    if (vel.y < 0) vel.y = -vel.y * restitution;
  } else if (pos.y + radius > ARENA_BOUNDS.yMax) {
    pos.y = ARENA_BOUNDS.yMax - radius;
    if (vel.y > 0) vel.y = -vel.y * restitution;
  }
}

/**
 * Apply deceleration factor + position integration. Used for death drift.
 * Mutates `pos` and `vel` in place.
 */
export function decelerate(
  pos: Vector2,
  vel: Vector2,
  factor: number,
  delta: number,
): void {
  vel.x *= factor;
  vel.y *= factor;
  pos.x += vel.x * delta;
  pos.y += vel.y * delta;
}
