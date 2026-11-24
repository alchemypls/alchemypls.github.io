/**
 * The projection's dropouts (Projection): now and then a piece of the
 * overlay (a frame's side, a corner tick, a moon on the rail, an avatar's
 * rim, a red string, a star's node) loses the signal for a moment. Each one
 * plays a flicker, so it reads as a projector, not as the UI breaking:
 *
 * - stutter: a quick burst, blinking in and out and jumping a pixel or two;
 * - waver: dims down and back up, trembling on the way;
 * - fade: fades till it's gone, holds dark, then flicks back on in two blinks.
 *
 * Pure data and maths: the DOM (Projection) and the canvas (avatars, strings,
 * nodes) play the same curves.
 */

export type FlickerKind = "stutter" | "waver" | "fade";

/** One point of a flicker: at `t` (0–1 of its run), opacity `a`, sideways jump `dx` (px). */
export interface FlickerFrame {
  t: number;
  a: number;
  dx?: number;
}

export const FLICKERS: Record<FlickerKind, { frames: FlickerFrame[]; dur: [number, number]; weight: number }> = {
  stutter: {
    dur: [260, 420],
    weight: 5,
    frames: [
      { t: 0, a: 1 },
      { t: 0.06, a: 0.1, dx: 1.5 },
      { t: 0.14, a: 0.9, dx: 0 },
      { t: 0.22, a: 0, dx: -1 },
      { t: 0.32, a: 0.75, dx: 0.5 },
      { t: 0.4, a: 0.15, dx: 2 },
      { t: 0.52, a: 1, dx: 0 },
      { t: 0.62, a: 0.45, dx: -0.5 },
      { t: 0.72, a: 1, dx: 0 },
      { t: 1, a: 1 },
    ],
  },
  waver: {
    dur: [700, 1100],
    weight: 4,
    frames: [
      { t: 0, a: 1 },
      { t: 0.2, a: 0.55 },
      { t: 0.28, a: 0.75, dx: 0.5 },
      { t: 0.36, a: 0.3, dx: 0 },
      { t: 0.46, a: 0.45 },
      { t: 0.54, a: 0.2, dx: -0.5 },
      { t: 0.64, a: 0.5, dx: 0 },
      { t: 0.74, a: 0.35 },
      { t: 0.9, a: 0.9 },
      { t: 1, a: 1 },
    ],
  },
  fade: {
    dur: [1000, 1500],
    weight: 2,
    frames: [
      { t: 0, a: 1 },
      { t: 0.12, a: 0.8 },
      { t: 0.42, a: 0 },
      { t: 0.72, a: 0 },
      { t: 0.75, a: 0.85, dx: 1 },
      { t: 0.78, a: 0, dx: 0 },
      { t: 0.84, a: 0 },
      { t: 0.87, a: 1, dx: -1 },
      { t: 0.9, a: 0.4, dx: 0 },
      { t: 0.94, a: 1 },
      { t: 1, a: 1 },
    ],
  },
};

const KINDS = Object.keys(FLICKERS) as FlickerKind[];
const TOTAL = KINDS.reduce((s, k) => s + FLICKERS[k].weight, 0);

/** Pick a flicker and its length (ms). `u`, `v` in 0–1 (Math.random by default; a hash on the canvas). */
export function pickFlicker(u = Math.random(), v = Math.random()): { kind: FlickerKind; dur: number } {
  let x = u * TOTAL;
  let kind: FlickerKind = KINDS[KINDS.length - 1];
  for (const k of KINDS) if ((x -= FLICKERS[k].weight) < 0) { kind = k; break; }
  const [a, b] = FLICKERS[kind].dur;
  return { kind, dur: a + (b - a) * v };
}

/**
 * Where a flicker is at `k` (0–1 of its run): opacity and sideways jump.
 * Jumps hold until the next frame that sets one (a projector skips, it doesn't
 * slide); opacity eases between frames.
 */
export function flickerAt(kind: FlickerKind, k: number): { a: number; dx: number } {
  const f = FLICKERS[kind].frames;
  if (k <= 0 || k >= 1) return { a: 1, dx: 0 };
  let i = 1;
  while (i < f.length - 1 && f[i].t < k) i++;
  const p = f[i - 1], q = f[i];
  const s = q.t > p.t ? (k - p.t) / (q.t - p.t) : 1;
  let dx = 0;
  for (let j = i - 1; j >= 0; j--) if (f[j].dx !== undefined) { dx = f[j].dx!; break; }
  return { a: p.a + (q.a - p.a) * s, dx };
}

/** The flicker as Web Animations keyframes (DOM elements: ticks, pips). */
export function flickerKeyframes(kind: FlickerKind, jump = true): Keyframe[] {
  let dx = 0;
  return FLICKERS[kind].frames.map((fr) => {
    if (fr.dx !== undefined) dx = fr.dx;
    return { offset: fr.t, opacity: fr.a, ...(jump ? { translate: `${dx}px 0` } : {}) };
  });
}
