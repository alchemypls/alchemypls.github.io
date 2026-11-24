/**
 * The avatars as feed (Avatars, Projection): the moth and Cori keep their art
 * and get the overlay's projection from the orb on top, a second pass per
 * wing: still scanline rings centred on the orb (1px every 3px, signal 10%),
 * clipped to the wing, so they line up with the UI's; a 1px signal rim at 90%
 * that shimmers with low-frequency noise (more the farther from the orb); the
 * pulse lighting the rim as it passes; now and then one wing's rim dropping
 * out. The art itself draws at 85%.
 */

import { flickerAt, pickFlicker, type FlickerKind } from "@/components/shared/lib/flicker";

/** Per-frame projection state for one avatar, in canvas CSS px. */
export interface AvatarProjection {
  /** The orb's centre. */
  ox: number;
  oy: number;
  /** The pulse ring's radius, or -1. */
  pulseR: number;
  /** Seconds (drives the shimmer and the ring drift). */
  time: number;
  /** Rim displacement, px (0.25 in the tank … 2.5 far out). */
  amp: number;
  /** The wing whose rim is flickering now, or -1. */
  drop: number;
  /** That rim's opacity (0–1) and sideways jump (px) this frame. */
  dropA: number;
  dropDx: number;
  /** Calm: rings and rim hold still. */
  still: boolean;
}

/** The art's opacity under the projection. */
export const AVATAR_ART_ALPHA = 0.85;

const SIGNAL = "61,189,180";
const PITCH = 3;

// Low-frequency 2D noise in −1…1 (two crossed sines; smooth and cheap)
const noise = (x: number, y: number, t: number) =>
  0.6 * Math.sin(x * 0.11 + t * 0.9) * Math.cos(y * 0.13 - t * 0.7) + 0.4 * Math.sin((x + y) * 0.05 - t * 0.5);

/** Projection pass over one wing outline `pts` (screen px). `id` 0–3 names the wing for dropouts. */
export function projectWing(ctx: CanvasRenderingContext2D, pts: ArrayLike<ArrayLike<number>>, p: AvatarProjection, id: number) {
  const n = pts.length;
  if (n < 3) return;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, cx = 0, cy = 0;
  for (let i = 0; i < n; i++) {
    const x = pts[i][0], y = pts[i][1];
    if (x < x0) x0 = x; if (x > x1) x1 = x;
    if (y < y0) y0 = y; if (y > y1) y1 = y;
    cx += x; cy += y;
  }
  cx /= n; cy /= n;
  const trace = (amp: number) => {
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      let x = pts[i][0], y = pts[i][1];
      if (amp) {
        x += noise(x, y, p.time) * amp;
        y += noise(y + 37, x - 11, p.time) * amp;
      }
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  };

  ctx.save();
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
  ctx.shadowBlur = 0;

  // Rings from the orb across the wing (only the arc that crosses its box)
  const corners = [[x0, y0], [x1, y0], [x0, y1], [x1, y1]];
  let dMin = Infinity, dMax = 0, aMin = Infinity, aMax = -Infinity;
  const ref = Math.atan2(cy - p.oy, cx - p.ox);
  for (const [x, y] of corners) {
    const d = Math.hypot(x - p.ox, y - p.oy);
    dMin = Math.min(dMin, d);
    dMax = Math.max(dMax, d);
    let a = Math.atan2(y - p.oy, x - p.ox) - ref;
    a = Math.atan2(Math.sin(a), Math.cos(a)); // relative to the centre's angle, −π…π
    aMin = Math.min(aMin, a);
    aMax = Math.max(aMax, a);
  }
  const inside = p.ox >= x0 && p.ox <= x1 && p.oy >= y0 && p.oy <= y1;
  if (inside) { dMin = 0; aMin = -Math.PI; aMax = Math.PI; }
  trace(0);
  ctx.clip();
  ctx.strokeStyle = `rgba(${SIGNAL},0.1)`;
  ctx.lineWidth = 1;
  const off = p.still ? 0 : p.time % PITCH; // drift outward 1px a second, like the UI's
  for (let r = Math.max(0.5, Math.floor((dMin - off) / PITCH) * PITCH + off); r <= dMax; r += PITCH) {
    ctx.beginPath();
    ctx.arc(p.ox, p.oy, r, ref + aMin, ref + aMax);
    ctx.stroke();
  }
  ctx.restore();

  // The rim: shimmering, lit by the pulse, sometimes flickering (shared/lib/flicker)
  const flicking = id === p.drop;
  if (flicking && p.dropA <= 0.02) return;
  const half = Math.max(x1 - x0, y1 - y0) / 2;
  const lit = p.pulseR >= 0 && Math.abs(Math.hypot(cx - p.ox, cy - p.oy) - p.pulseR) < 14 + half;
  ctx.save();
  ctx.globalAlpha = flicking ? p.dropA : 1;
  if (flicking && p.dropDx) ctx.translate(p.dropDx, 0);
  ctx.lineJoin = "round";
  trace(p.still ? 0 : p.amp);
  ctx.strokeStyle = lit ? `rgba(${SIGNAL},1)` : `rgba(${SIGNAL},0.9)`;
  ctx.lineWidth = lit ? 1.5 : 1;
  if (lit) {
    ctx.shadowColor = `rgba(${SIGNAL},0.8)`;
    ctx.shadowBlur = 8;
  }
  ctx.stroke();
  ctx.restore();
}

/**
 * The overlay's lines on the canvas (silk, red strings): a point shimmered
 * by low-frequency noise, more the farther it is from the orb (0.5 → 2.5 px,
 * as the UI's lines). Calm: still.
 */
export function shimmerPoint(x: number, y: number, p: AvatarProjection, span: number): [number, number] {
  if (p.still) return [x, y];
  const amp = 0.5 + 2 * Math.min(1, Math.hypot(x - p.ox, y - p.oy) / (span || 1));
  return [x + noise(x, y, p.time) * amp, y + noise(y + 37, x - 11, p.time) * amp];
}

/**
 * The pulse lighting what it passes on an overlay canvas: a signal band
 * around the ring, laid only over what's already drawn (source-atop), so
 * lines light up and empty sky stays empty. Call after the lines, before
 * anything that keeps its own colours.
 */
export function pulseBand(ctx: CanvasRenderingContext2D, p: AvatarProjection, w: number, h: number) {
  if (p.pulseR < 0 || p.still) return;
  const r0 = Math.max(0, p.pulseR - 16), r1 = p.pulseR + 16;
  const g = ctx.createRadialGradient(p.ox, p.oy, r0, p.ox, p.oy, r1);
  g.addColorStop(0, `rgba(${SIGNAL},0)`);
  g.addColorStop(0.5, `rgba(${SIGNAL},0.85)`);
  g.addColorStop(1, `rgba(${SIGNAL},0)`);
  ctx.save();
  ctx.globalCompositeOperation = "source-atop";
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

/** Dropout clock per avatar: every 5–18 s one wing's rim flickers (a stutter, a waver or a fade). */
export interface DropoutClock {
  next: number;
  start: number;
  dur: number;
  kind: FlickerKind;
  wing: number;
}
export const newDropoutClock = (now: number): DropoutClock =>
  ({ next: now + 5 + Math.random() * 13, start: 0, dur: 0, kind: "stutter", wing: -1 });

const NO_DROP = { drop: -1, dropA: 1, dropDx: 0 };

/** The wing flickering at `now` (seconds) and how it looks; advances the clock. */
export function dropoutWing(c: DropoutClock, now: number, still: boolean): { drop: number; dropA: number; dropDx: number } {
  if (still) return NO_DROP;
  if (now >= c.next) {
    const f = pickFlicker();
    c.wing = Math.floor(Math.random() * 4);
    c.kind = f.kind;
    c.start = now;
    c.dur = f.dur / 1000;
    c.next = now + 5 + Math.random() * 13;
  }
  const k = (now - c.start) / (c.dur || 1);
  if (c.wing < 0 || k >= 1) return NO_DROP;
  const { a, dx } = flickerAt(c.kind, k);
  return { drop: c.wing, dropA: a, dropDx: dx };
}

/**
 * Dropouts for the overlay's marks on the canvas (a red string, a star's
 * node): now and then one flickers (a stutter, a waver or a fade; see
 * shared/lib/flicker), like a Frame's side. `id` keeps each mark on its own
 * schedule. Returns the mark's alpha factor (1 = there). Calm: always there.
 */
export function markDropout(id: number, time: number, still: boolean): number {
  if (still) return 1;
  const SLOT = 1.6; // s; the longest flicker fits in one
  const u = time / SLOT + (Math.abs(id) % 11) * 0.09;
  const slot = Math.floor(u);
  const hash = (n: number) => { const h = Math.sin(id * 12.9898 + slot * 78.233 + n) * 43758.5453; return h - Math.floor(h); };
  if (hash(0) > 0.012) return 1; // ~1 slot in 80 per mark
  const { kind, dur } = pickFlicker(hash(1), hash(2));
  return flickerAt(kind, ((u - slot) * SLOT * 1000) / dur).a;
}

/** Trace a circle as a shimmered polyline (the overlay's rings on the canvas). */
export function traceProjectedCircle(
  ctx: CanvasRenderingContext2D, x: number, y: number, r: number, p: AvatarProjection, span: number,
) {
  const n = Math.max(20, Math.min(72, Math.round(r * 0.9)));
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const [px, py] = shimmerPoint(x + Math.cos(a) * r, y + Math.sin(a) * r, p, span);
    if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
  }
  ctx.closePath();
}
