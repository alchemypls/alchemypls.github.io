/**
 * The moth beaming between the sky and his tank (todo 5, spawn / pause
 * transitions): the feed can't carry him whole, so he goes as code.
 *
 * - Disengage ("home"): he bursts into bits where he was flying; they arc
 *   down into the orb, and he digitizes back in his tank.
 * - Launch ("out"): he bursts out of the tank; the bits stream up to where
 *   he left off, and he digitizes there, row by row in the projection's
 *   3 px scanlines, before he takes the stick.
 *
 * - The finale's jumps ("gone", then "in"): he (or C.O.R) bursts into bits
 *   that scatter and fade where he was; the camera cuts; the bits come in
 *   from round the landing and he digitizes there.
 *
 * The bits are the projection's code (shared/lib/glyphs: mostly 0s and 1s,
 * now and then an element or a metal), in its signal teal. Screen space; the
 * landing point can move (the camera is still settling), so it's passed in
 * each frame. Calm: no bits, he fades out and in.
 */

import { drawGlyph, glyphFont, pickGlyph, type Glyph } from "@/components/shared/lib/glyphs";

const TEAL = "61,189,180";
/** The projection's scanline pitch (px). */
const PITCH = 3;
const BITS = 70;
/** The burst: bits fly out this far (px, at most) before they turn for the landing. */
const BURST_PX = 46;

/** Seconds: the bits' flight, when he starts digitizing, how long that takes. */
export const BEAM_FLIGHT = 0.85;
export const BEAM_BUILD_AT = 0.55;
export const BEAM_BUILD = 0.5;
/** The whole beam, start to the moth whole again. */
export const BEAM_TIME = BEAM_BUILD_AT + BEAM_BUILD;
/** "gone": unbuilt row by row over this long (s), the bits scattering. */
export const BEAM_GONE = 0.5;

interface Bit {
  glyph: Glyph;
  /** Burst direction (unit) and how far along it (0–1 of BURST_PX). */
  dx: number;
  dy: number;
  reach: number;
  /** Start of its trip to the landing (s after the burst), and the trip's sideways bow (px). */
  delay: number;
  bow: number;
  spin: number;
}

export interface Beam {
  kind: "home" | "out" | "gone" | "in";
  /** performance.now() / 1000 at the start. */
  start: number;
  /** Where he burst, viewport px. */
  ax: number;
  ay: number;
  bits: Bit[];
  still: boolean;
}

export function startBeam(kind: Beam["kind"], ax: number, ay: number, now: number, still: boolean): Beam {
  const bits: Bit[] = [];
  if (!still) {
    for (let i = 0; i < BITS; i++) {
      const a = Math.random() * Math.PI * 2;
      bits.push({
        glyph: pickGlyph(),
        dx: Math.cos(a), dy: Math.sin(a),
        reach: 0.3 + 0.7 * Math.sqrt(Math.random()),
        delay: 0.08 + Math.random() * 0.2,
        bow: (Math.random() - 0.5) * 120,
        spin: (Math.random() - 0.5) * 8,
      });
    }
  }
  return { kind, start: now, ax, ay, bits, still };
}

const smooth = (t: number) => { const c = Math.min(1, Math.max(0, t)); return c * c * (3 - 2 * c); };

/** Is the beam still running at `now`? */
export const beamRunning = (b: Beam | null, now: number): b is Beam => !!b && now - b.start < BEAM_TIME;

/** How much of the moth is there at `now`: 0 (all bits) → 1 (whole). */
export function mothBuilt(b: Beam | null, now: number): number {
  if (!b) return 1;
  const t = now - b.start;
  if (b.kind === "gone") return 1 - smooth(t / BEAM_GONE);
  if (b.still) return smooth(t / BEAM_TIME);
  return smooth((t - BEAM_BUILD_AT) / BEAM_BUILD);
}

/** Draw the bits flying from where he burst to (bx, by), the landing now. */
export function drawBeam(ctx: CanvasRenderingContext2D, b: Beam, bx: number, by: number, now: number) {
  const t = now - b.start;
  if (b.still || t > BEAM_FLIGHT + 0.3) return;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.font = glyphFont(8);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  // The landing line, for the bow: perpendicular to the trip
  const lx = bx - b.ax, ly = by - b.ay, ll = Math.hypot(lx, ly) || 1;
  const px = -ly / ll, py = lx / ll;
  for (const bit of b.bits) {
    if (b.kind === "gone") {
      // Out from him and on, fading: there's no landing in sight
      const k = 1 - Math.pow(1 - Math.min(1, t / 0.6), 2);
      const x = b.ax + bit.dx * bit.reach * BURST_PX * 1.6 * k, y = b.ay + bit.dy * bit.reach * BURST_PX * 1.6 * k;
      const a = Math.min(1, t / 0.06) * (1 - smooth((t - 0.2) / 0.45)) * 0.9;
      drawGlyph(ctx, bit.glyph, x, y, bit.spin * t, TEAL, a, 1, false);
      continue;
    }
    // Out from the moth, easing to a stop (in: already scattered round the landing)…
    const arriving = b.kind === "in";
    const burst = arriving ? 1 : 1 - Math.pow(1 - Math.min(1, t / 0.25), 3);
    const ox = arriving ? bx : b.ax, oy = arriving ? by : b.ay;
    const sx = ox + bit.dx * bit.reach * BURST_PX * 1.4 * burst * (arriving ? 1 : 1 / 1.4);
    const sy = oy + bit.dy * bit.reach * BURST_PX * 1.4 * burst * (arriving ? 1 : 1 / 1.4);
    // …then off to the landing on a bow, arriving together-ish
    const trip = smooth((t - bit.delay) / (BEAM_FLIGHT - bit.delay));
    const bowNow = Math.sin(trip * Math.PI) * bit.bow;
    const x = sx + (bx - sx) * trip + px * bowNow;
    const y = sy + (by - sy) * trip + py * bowNow;
    // Bright as it bursts, fading as it lands (it becomes the moth)
    const a = Math.min(1, t / (arriving ? 0.15 : 0.06)) * (1 - smooth((trip - 0.75) / 0.25)) * 0.9;
    drawGlyph(ctx, bit.glyph, x, y, bit.spin * t, TEAL, a, 1, false);
  }
  ctx.restore();
}

// A cheap repeatable hash in 0–1 (which scanlines come in first)
const hash = (n: number) => { const h = Math.sin(n * 127.1 + 311.7) * 43758.5453; return h - Math.floor(h); };

/**
 * Draw the moth (`draw`) only as far as he's built: whole rows of the
 * projection's scanlines, in a scattered order, plus a bright teal line on
 * the rows coming in. `span` = his size on screen (px). Calm: a fade.
 */
export function drawBuilt(
  ctx: CanvasRenderingContext2D, built: number, x: number, y: number, span: number, still: boolean, draw: () => void,
) {
  if (built >= 1) { draw(); return; }
  if (built <= 0) return;
  ctx.save();
  if (still) {
    ctx.globalAlpha = built;
    draw();
    ctx.restore();
    return;
  }
  const half = span * 0.75;
  const y0 = Math.floor((y - half) / PITCH) * PITCH, rows = Math.ceil((2 * half) / PITCH) + 1;
  const clip = new Path2D(), edge = new Path2D();
  for (let i = 0; i < rows; i++) {
    const ry = y0 + i * PITCH, h = hash(Math.round(ry / PITCH));
    if (h < built) clip.rect(x - half, ry, 2 * half, PITCH);
    else if (h < built + 0.12) edge.rect(x - half, ry + 1, 2 * half, 1);
  }
  ctx.save();
  ctx.clip(clip);
  draw();
  ctx.restore();
  // The rows being written: faint teal light across his width
  ctx.globalCompositeOperation = "lighter";
  const g = ctx.createLinearGradient(x - half, 0, x + half, 0);
  g.addColorStop(0, `rgba(${TEAL},0)`);
  g.addColorStop(0.5, `rgba(${TEAL},${(0.5 * (1 - built)).toFixed(3)})`);
  g.addColorStop(1, `rgba(${TEAL},0)`);
  ctx.fillStyle = g;
  ctx.fill(edge);
  ctx.restore();
}
