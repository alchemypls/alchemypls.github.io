/**
 * Shared flight animation + 3D-ish projection for the winged characters (the
 * luna moth and the fire butterfly).
 *
 * Wings are flat panels hinged at the body (x = forward, y = left, z = up, in
 * units of ~half a wingspan). The animator turns flight into a pose: slow,
 * graceful beats driven by effort (glide when coasting, cruise when thrusting,
 * strong on the thruster; quick down, slower up; hindwings trailing), eased
 * heading, banking into turns, tail/antenna lag, and a perched open-and-close.
 * The projector maps the 3D wing points to the screen with a gentle oblique
 * tilt so wingbeats read from a top-down camera.
 */

export type V3 = [number, number, number];
export type V2 = [number, number];

const LIGHT: V3 = norm([-0.35, 0.45, 0.82]); // from upper-left, high
/** How much height (z) lifts a point up the screen — a gentle oblique view. */
const VIEW_TILT = 0.55;

function norm(v: V3): V3 {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

// ─── Animation ────────────────────────────────────────────────────────────────

export interface MothAnimator {
  /** Wingbeat phase (cycles). */
  phase: number;
  /** 0 = gliding … 0.5 = cruising … 1 = thruster; eased for a dreamy response. */
  effort: number;
  /** Facing (world radians), eased toward the direction of travel. */
  heading: number;
  /** Smoothed turn rate (rad/s) and bank angle. */
  turnRate: number;
  bank: number;
  /** Tail / antenna lag behind turns. */
  sway: number;
  /** 0 = flying … 1 = perched, slowly opening and closing its wings. */
  perch: number;
  time: number;
}

export function createMothAnimator(heading = Math.PI / 2): MothAnimator {
  return { phase: 0, effort: 0, heading, turnRate: 0, bank: 0, sway: 0, perch: 0, time: 0 };
}

export interface MothFlightInput {
  vx: number;
  vy: number;
  /** Pressing a direction. */
  thrusting: boolean;
  /** Thruster (Shift) active. */
  boosting: boolean;
  /** 0–1 how fast relative to top speed. */
  speed01: number;
  /** Resting on something: wings slowly open and close instead of beating. */
  perched?: boolean;
  /** Face this way (world radians) instead of the direction of travel. */
  face?: number;
}

export interface MothTuning {
  /** Multiplies wingbeat frequency. */
  beatRate: number;
  /** 0 = always beating … 1 = glides fully when coasting. */
  glide: number;
}

export const DEFAULT_MOTH_TUNING: MothTuning = { beatRate: 1, glide: 1 };

const wrapPi = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const ease = (dt: number, tau: number) => 1 - Math.exp(-dt / tau);

export function stepMothAnimator(
  m: MothAnimator, dt: number, input: MothFlightInput, tune: MothTuning = DEFAULT_MOTH_TUNING,
) {
  // A negative step would blow the eases up (1 − e^(−dt/τ) grows without bound below 0)
  if (!(dt > 0)) return;
  m.time += dt;

  // Effort: glide when coasting, cruise when thrusting, strong on the thruster
  const target = input.boosting ? 1 : input.thrusting ? 0.5 : 0.5 * (1 - tune.glide) + 0.12 * input.speed01;
  m.effort += (target - m.effort) * ease(dt, 0.6);

  // Perched: ease into a slow open-and-close (basking) instead of beating
  m.perch += ((input.perched ? 1 : 0) - m.perch) * ease(dt, 0.35);

  // Wingbeat: slow and graceful — about 0.45 Hz gliding, 0.8 cruising, 1.3 boosting
  const hz = (0.45 + 0.85 * m.effort) * tune.beatRate * (1 - m.perch) + 0.3 * m.perch;
  m.phase += hz * dt;

  // Heading eases toward travel (no snapping), or toward `face` if given
  const sp = Math.hypot(input.vx, input.vy);
  if (input.face !== undefined || sp > 0.3) {
    const want = input.face ?? Math.atan2(input.vy, input.vx);
    const d = wrapPi(want - m.heading);
    const turn = d * ease(dt, 0.28);
    m.heading = wrapPi(m.heading + turn);
    m.turnRate += (turn / Math.max(dt, 1e-4) - m.turnRate) * ease(dt, 0.15);
  } else {
    m.turnRate += (0 - m.turnRate) * ease(dt, 0.3);
  }

  // Bank into turns (left turn → left wing down), tails / antennae lag
  const bankTarget = Math.max(-0.65, Math.min(0.65, -m.turnRate * 0.22));
  m.bank += (bankTarget - m.bank) * ease(dt, 0.25);
  m.sway += (-m.turnRate * 0.35 - m.sway) * ease(dt, 0.45);
}

/** Wing angle (radians, + = up) for a beat phase: quick down, slower up. */
function wingAngle(phase: number, effort: number): number {
  const p = phase + 0.11 * Math.sin(2 * Math.PI * phase); // asymmetric stroke
  const amp = 0.2 + 0.85 * effort;
  const mid = 0.38 - 0.3 * effort; // glide holds a shallow V
  return mid + amp * Math.cos(2 * Math.PI * p);
}

export interface MothPose {
  heading: number;
  bank: number;
  fore: number;
  hind: number;
  /** Vertical bob (0 ± small) — read as a slight scale change from above. */
  bob: number;
  /** Tail angle (rad, in-plane) and lift (z). */
  tailSway: number;
  tailLift: number;
  antenna: number;
}

/** Perched: wings ease from near-flat up to nearly closed above the back. */
function perchAngle(phase: number): number {
  return 0.75 + 0.6 * Math.cos(2 * Math.PI * phase);
}

export function mothPose(m: MothAnimator): MothPose {
  const k = m.perch;
  const fore = wingAngle(m.phase, m.effort) * (1 - k) + perchAngle(m.phase) * k;
  const hind = (wingAngle(m.phase - 0.12, m.effort) * 0.85) * (1 - k) + perchAngle(m.phase - 0.04) * 0.95 * k;
  const amp = (0.2 + 0.85 * m.effort) * (1 - k);
  return {
    heading: m.heading,
    bank: m.bank,
    fore,
    hind,
    bob: 0.035 * amp * Math.sin(2 * Math.PI * (m.phase + 0.25)),
    tailSway: m.sway + 0.07 * Math.sin(m.time * 1.3),
    tailLift: 0.06 * Math.sin(2 * Math.PI * (m.phase - 0.3)),
    antenna: m.sway * 0.6 + 0.05 * Math.sin(m.time * 1.7 + 1),
  };
}

// ─── Projection ───────────────────────────────────────────────────────────────

/** A wing point → 3D: rotate the wing plane about its hinge by `angle`. */
export function hinge(p: V2, hingeY: number, angle: number, side: 1 | -1): V3 {
  const r = p[1] - hingeY;
  return [p[0], side * (hingeY + r * Math.cos(angle)), r * Math.sin(angle)];
}

export function rotY(p: V3, bank: number): V3 {
  // Roll about the body (x) axis
  const c = Math.cos(bank), s = Math.sin(bank);
  return [p[0], p[1] * c - p[2] * s, p[1] * s + p[2] * c];
}

/** Brightness 0.4–1.1 for a facet from its normal against the light. */
export function lightness(a: V3, b: V3, c: V3): number {
  const u: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const v: V3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  let n = norm([u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]);
  if (n[2] < 0) n = [-n[0], -n[1], -n[2]];
  return 0.42 + 0.68 * Math.max(0, n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]);
}

/**
 * Moth-local 3D → screen px (and depth), shared by the moth styles: bank
 * about the body, turn to the heading, then a gentle oblique tilt so lifted
 * wings rise up the screen. `units` = half-span in model units → `span` px.
 */
export function mothProjector(sx: number, sy: number, span: number, pose: MothPose, units: number) {
  const S = (span / units) * (1 + pose.bob * 2.5); // closer to the camera on the upstroke
  const ch = Math.cos(pose.heading), sh = Math.sin(pose.heading);
  const toScreen = (p: V3): [number, number, number] => {
    const q = rotY(p, pose.bank);
    const wx = q[0] * ch - q[1] * sh;
    const wy = q[0] * sh + q[1] * ch;
    return [sx + wx * S, sy - wy * S - q[2] * S * VIEW_TILT, q[2]];
  };
  return { S, toScreen };
}
