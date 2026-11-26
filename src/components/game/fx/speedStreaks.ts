/**
 * Projection streaks: the live game's speed warp. The art warp (warpLayer)
 * bends a background the live game doesn't have, so here the wake shows the
 * way the feed itself would: the projection's scanlines (1px every 3px, in
 * its signal teal) laid along the moth's recent path, as if the feed smears
 * trying to keep up. Nothing shows at cruise; past it (rush, 0–1) the band
 * widens, lengthens and brightens, steeply near the top, and starts dropping
 * lines out the way the projection's rims do. Calm: the dropouts hold still.
 */

import type { WakeSample } from "./wake";
import { tailTaper } from "./wake";

const SIGNAL = "61,189,180";
/** The projection's scanline pitch (px), same as the avatars' rings. */
const PITCH = 3;
/** Alpha levels the segments are bucketed into (one stroke per level). */
const LEVELS = 6;
/** Brightest a line gets at full rush (the avatars' rings sit at 10%). */
const PEAK = 0.32;

// A cheap repeatable hash in 0–1, for which bits of line drop out
const hash = (a: number, b: number) => {
  const h = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return h - Math.floor(h);
};

/**
 * Draw the streaks for `samples` (oldest first) onto `ctx` in screen px.
 * `length` = the wake's length in force (s); `now` = sim time; `strength`
 * = the tuning's multiplier.
 */
export function drawSpeedStreaks(
  ctx: CanvasRenderingContext2D, samples: readonly WakeSample[],
  X: (x: number) => number, Y: (y: number) => number,
  now: number, length: number, strength: number, time: number, still: boolean,
) {
  const n = samples.length;
  if (n < 2 || strength <= 0) return;
  // Screen points, normals, and how strongly each sample still shows
  const px = new Float32Array(n), py = new Float32Array(n), nx = new Float32Array(n), ny = new Float32Array(n);
  const str = new Float32Array(n), half = new Float32Array(n);
  let any = false, kMax = 0;
  for (let i = 0; i < n; i++) {
    const sm = samples[i];
    px[i] = X(sm.x); py[i] = Y(sm.y);
    const taper = tailTaper(sm, now, length);
    const r = sm.r;
    // Steep near the top: barely there at the thruster's 16, full at rush 1
    str[i] = r > 0 ? Math.pow(r, 1.6) * taper : 0;
    half[i] = (5 + 22 * r) * (0.35 + 0.65 * taper);
    if (str[i] > 0.01) any = true;
    kMax = Math.max(kMax, Math.floor(half[i] / PITCH));
  }
  if (!any) return;
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
    const dx = px[b] - px[a], dy = py[b] - py[a];
    const d = Math.hypot(dx, dy) || 1;
    nx[i] = -dy / d; ny[i] = dx / d;
  }

  // Bucket every short segment of every line by alpha, then stroke each bucket once
  const paths = Array.from({ length: LEVELS }, () => new Path2D());
  const used = new Array<boolean>(LEVELS).fill(false);
  const tick = still ? 0 : Math.floor(time * 14); // dropouts flicker at about 14 Hz
  for (let k = -kMax; k <= kMax; k++) {
    const off = k * PITCH;
    for (let i = 1; i < n; i++) {
      const s = (str[i] + str[i - 1]) / 2;
      if (s < 0.01) continue;
      const h = (half[i] + half[i - 1]) / 2;
      const edge = Math.abs(off) / h;
      if (edge >= 1) continue;
      // Lines drop out more the faster you went, and more toward the band's edge
      if (hash(k, i + tick * 7.3) < 0.08 + 0.3 * s * (0.4 + 0.6 * edge)) continue;
      const a = s * (1 - edge * edge);
      const lvl = Math.min(LEVELS - 1, Math.floor(a * LEVELS));
      if (a < 0.04) continue;
      const p = paths[lvl];
      p.moveTo(px[i - 1] + nx[i - 1] * off, py[i - 1] + ny[i - 1] * off);
      p.lineTo(px[i] + nx[i] * off, py[i] + ny[i] * off);
      used[lvl] = true;
    }
  }

  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.lineWidth = 1;
  ctx.lineCap = "butt";
  for (let l = 0; l < LEVELS; l++) {
    if (!used[l]) continue;
    ctx.strokeStyle = `rgba(${SIGNAL},${(PEAK * strength * (l + 0.5) / LEVELS).toFixed(3)})`;
    ctx.stroke(paths[l]);
  }
  ctx.restore();
}
