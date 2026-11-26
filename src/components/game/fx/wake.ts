/**
 * The moth's wake: a short history of where it flew and how fast.
 *
 * Speed maps to a 0.01–1 "speed factor" (1 = thruster top speed). The wake
 * drives the background warp (a crease bent through the art along the path).
 * Renderer-agnostic — world units, seconds.
 */

export interface WakeSample {
  x: number;
  y: number;
  /** Unit direction of travel. */
  dx: number;
  dy: number;
  /** Speed factor 0.01–1 when the sample was taken. */
  s: number;
  /** Rush (0–1, past cruise speed) when it was taken. */
  r: number;
  t: number;
}

export interface WakeState {
  samples: WakeSample[];
  lastT: number;
}

export const WAKE_SAMPLE_DT = 1 / 30;
export const MIN_SPEED_FACTOR = 0.01;

export function createWake(): WakeState {
  return { samples: [], lastT: -Infinity };
}

/** 0.01 at rest → 1 at `topSpeed` (the thruster's max). */
export function speedFactor(speed: number, topSpeed: number): number {
  return Math.max(MIN_SPEED_FACTOR, Math.min(1, speed / Math.max(1e-6, topSpeed)));
}

/** Rush: 0 at cruise speed (`cruise`) → 1 at `top`; how far past cruising you are. */
export function rushOf(speed: number, cruise: number, top: number): number {
  return Math.max(0, Math.min(1, (speed - cruise) / Math.max(1e-6, top - cruise)));
}

/** Record the moth (throttled to WAKE_SAMPLE_DT) and drop samples older than `seconds`. */
export function pushWake(
  w: WakeState, x: number, y: number, vx: number, vy: number, s: number, t: number, seconds: number, r = 0,
) {
  if (t - w.lastT >= WAKE_SAMPLE_DT) {
    const sp = Math.hypot(vx, vy);
    w.samples.push({ x, y, dx: sp > 1e-6 ? vx / sp : 0, dy: sp > 1e-6 ? vy / sp : 0, s, r, t });
    w.lastT = t;
  }
  while (w.samples.length && t - w.samples[0].t > seconds) w.samples.shift();
}

/**
 * How far along the tail a sample is: 1 at the moth → tapering to 0 at the tip.
 * Holds near full for most of the tail, then eases out over the last stretch,
 * so the bend runs the whole length rather than only near the moth.
 */
export function tailTaper(sm: WakeSample, now: number, seconds: number): number {
  const age = now - sm.t;
  if (age < 0 || age > seconds) return 0;
  const f = age / seconds;
  const e = Math.min(1, Math.max(0, (f - 0.55) / 0.45)); // ease over the last 45%
  return 1 - e * e * (3 - 2 * e);
}

/** How strongly a sample still acts, 0–1: its speed factor × tail taper. */
export function sampleStrength(sm: WakeSample, now: number, seconds: number): number {
  return sm.s * tailTaper(sm, now, seconds);
}

/**
 * Half-width of the band the trail bends space within, in screen px — wider
 * when it was faster, narrowing toward the tip of the tail (`taper` 1 → 0).
 */
export function bendHalfWidth(sm: WakeSample, taper = 1): number {
  return (4 + 9 * sm.s) * (0.45 + 0.55 * taper);
}
