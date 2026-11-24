/**
 * Red string of fate — the constellation's lines once it's been tied.
 *
 * A thin red thread between two stars, a little loose: it sags slightly
 * (downward on screen, like a string under its own weight) and sways very
 * slowly, running into each star (the star's flame sits on top). Each string
 * carries one knot from a small pool (see `fateKnots.ts`), at one of ten
 * slots along it, turned to follow the string there.
 * Canvas 2D, screen px.
 */

import { FateKnot, RED, drawKnot, knotScale, knotSpan } from "./fateKnots";

const rgba = (a: number) => `rgba(${RED[0]},${RED[1]},${RED[2]},${a.toFixed(3)})`;

/** Number of places along a string a knot can sit (the two at the ends are skipped). */
export const KNOT_SLOTS = 10;

const SAMPLES = 40;

/**
 * Draw one string from (ax, ay) to (bx, by). `sag` is the droop as a fraction
 * of the length; `seed` desyncs the sway between strings. With `knot`, the
 * knot is tied in at its slot at `knotAlpha` (ornaments at `knotSize` px per
 * knot unit; tied bends at the scale of the thread, see `knotScale`).
 */
export function drawFateString(
  ctx: CanvasRenderingContext2D,
  ax: number, ay: number, bx: number, by: number,
  alpha: number, time: number, seed = 0, sag = 0.08, width = 1.6,
  knot: FateKnot | null = null, knotSize = 10, knotAlpha = 0,
  /** The projection's shimmer on the curve's points (screen px → px). */
  jitter?: (x: number, y: number) => [number, number],
  /** A crack (game/fx/canvasCracks): the stretch t0 … t1 is left out, and
   *  `frame` gets its points (to spill and rebuild its code). */
  crack?: { t0: number; t1: number; frame: (pts: { x: number; y: number }[]) => void },
) {
  if (alpha <= 0.002) return;
  const len = Math.hypot(bx - ax, by - ay);
  // Loose: sags down the screen, swaying very slowly
  const droop = len * sag * (1 + 0.12 * Math.sin(time * 0.55 + seed * 6.1));
  const sway = len * 0.015 * Math.sin(time * 0.37 + seed * 3.7);
  const cx = (ax + bx) / 2 + sway, cy = (ay + by) / 2 + droop;

  // The curve as a polyline with arc lengths (for the knot slot and its gap)
  const pts: { x: number; y: number; s: number }[] = [];
  for (let i = 0; i <= SAMPLES; i++) {
    const t = i / SAMPLES, u = 1 - t;
    let x = u * u * ax + 2 * u * t * cx + t * t * bx;
    let y = u * u * ay + 2 * u * t * cy + t * t * by;
    if (jitter) [x, y] = jitter(x, y);
    const p = pts[i - 1];
    pts.push({ x, y, s: p ? p.s + Math.hypot(x - p.x, y - p.y) : 0 });
  }
  const total = pts[SAMPLES].s;
  const at = (s: number) => {
    s = Math.max(0, Math.min(total, s));
    let i = 1;
    while (i < SAMPLES && pts[i].s < s) i++;
    const p = pts[i - 1], q = pts[i];
    const k = q.s > p.s ? (s - p.s) / (q.s - p.s) : 0;
    return { x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k };
  };

  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const stroke = (from: number, to: number) => {
    if (to <= from) return;
    ctx.beginPath();
    const p0 = at(from);
    ctx.moveTo(p0.x, p0.y);
    for (const p of pts) if (p.s > from && p.s < to) ctx.lineTo(p.x, p.y);
    const p1 = at(to);
    ctx.lineTo(p1.x, p1.y);
    ctx.stroke();
  };

  // Where the knot sits, and the stretch of string it takes up
  let gap: [number, number] | null = null;
  let place: { x: number; y: number; tx: number; ty: number; s: number } | null = null;
  if (knot && knotAlpha > 0.002) {
    const s = total * (knot.slot + 0.5) / KNOT_SLOTS;
    knotSize = knotScale(knot.type, width, knotSize);
    const half = knotSpan(knot.type) * knotSize;
    if (half * 2 < total * 0.8) {
      const p = at(s), a = at(s - 2), b = at(s + 2);
      const tl = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      place = { x: p.x, y: p.y, tx: (b.x - a.x) / tl, ty: (b.y - a.y) / tl, s };
      if (half > 0) gap = [s - half, s + half];
    }
  }

  // A crack takes a stretch out (both the glow and the thread)
  const c0 = crack ? crack.t0 * total : total, c1 = crack ? crack.t1 * total : total;
  const strokeCut = (from: number, to: number) => {
    stroke(from, Math.min(to, c0));
    stroke(Math.max(from, c1), to);
  };
  // Faint glow under the thread
  ctx.strokeStyle = rgba(0.18 * alpha);
  ctx.lineWidth = width * 3.5;
  strokeCut(0, total);
  // The thread (cut where an in-line knot takes over)
  ctx.strokeStyle = rgba(0.95 * alpha);
  ctx.lineWidth = width;
  if (gap) { strokeCut(0, gap[0]); strokeCut(gap[1], total); } else strokeCut(0, total);
  ctx.restore();
  if (crack) {
    const out: { x: number; y: number }[] = [];
    for (let s = c0; s <= c1; s += 4) out.push(at(s));
    crack.frame(out);
  }

  if (knot && place) {
    drawKnot(ctx, knot, {
      x: place.x, y: place.y, tx: place.tx, ty: place.ty,
      size: knotSize, width, alpha: knotAlpha, time, seed,
      ends: gap ? [at(gap[0]), at(gap[1])] : null,
    });
  }
}
