/**
 * The projection cracking on the game's canvas (Projection, owner's direction
 * 2026-11-24), as on the UI (shared/ui/effects/debris): a red string, a star's
 * node or a wing's rim sometimes breaks; a stretch of it goes, its code
 * spills out (onto the page's debris layer), and the pulse repairs it in two
 * passes: the ring rebuilds the stretch in code (the drawer lays scrambling
 * 0s and 1s along it), the echo right behind restores it.
 *
 * The drawers own the geometry: a crack is just a stretch, t0 … t1 as
 * fractions along the mark, plus where its middle was last drawn (for the
 * ring's timing). Calm: no cracks.
 */

import { crackAllowed, ECHO_MS, echoPulse, noteCrack, onPulse, pulseDelay } from "@/components/shared/lib/projection";
import { binary, drawGlyph, glyphFont, type Glyph } from "@/components/shared/lib/glyphs";
import { spillBits } from "@/components/shared/ui/effects/debris";

export interface CanvasCrack {
  t0: number;
  t1: number;
  color: string; // "r,g,b"
  born: number;
  /** ms timestamps: coded from (1st pass), gone at (2nd pass) — Infinity until a pulse. */
  codedAt: number;
  restoreAt: number;
  /** Its code spilled yet (on the first frame it's drawn). */
  spilled: boolean;
  /** Its middle when last drawn, viewport px. */
  mx: number;
  my: number;
  cells: Glyph[];
}

/** At most this many open on the canvas at once (the UI has its own 3). */
const MAX_OPEN = 3;
const MIN_OPEN_MS = 1500;
const FALLBACK_MS = 15000;

const cracks = new Map<string, CanvasCrack>();
let listening = false;

function listen() {
  if (listening || typeof window === "undefined") return;
  listening = true;
  onPulse(() => {
    const now = performance.now();
    let any = false;
    for (const c of cracks.values()) {
      if (c.codedAt !== Infinity || now - c.born < MIN_OPEN_MS) continue;
      const ms = pulseDelay(c.mx, c.my);
      c.codedAt = now + ms;
      c.restoreAt = now + ms + ECHO_MS;
      any = true;
    }
    if (any || cracks.size) echoPulse();
  });
}

/** Start a crack on mark `id` (a stretch t0 … t1 of it), unless it has one or too many are open. */
export function crackMark(id: string, color: string, t0: number, t1: number, still: boolean): CanvasCrack | null {
  if (still || cracks.has(id) || cracks.size >= MAX_OPEN || !crackAllowed()) return null;
  listen();
  noteCrack(); // the budget, and the pulse that mends it
  const c: CanvasCrack = {
    t0, t1, color, born: performance.now(), codedAt: Infinity, restoreAt: Infinity,
    spilled: false, mx: 0, my: 0, cells: [],
  };
  cracks.set(id, c);
  return c;
}

/** Mark `id`'s crack now, or undefined (ended ones are dropped here). */
export function crackOf(id: string): CanvasCrack | undefined {
  const c = cracks.get(id);
  if (!c) return undefined;
  const now = performance.now();
  if (now >= c.restoreAt || now - c.born > FALLBACK_MS) {
    cracks.delete(id);
    return undefined;
  }
  return c;
}

export const isCoded = (c: CanvasCrack) => performance.now() >= c.codedAt;

/** A random stretch: 12–34% of the mark, clear of its ends. */
export function randomStretch(): [number, number] {
  const len = 0.12 + Math.random() * 0.22;
  const t0 = 0.06 + Math.random() * (0.88 - len);
  return [t0, t0 + len];
}

/**
 * The drawer's half of a crack, each frame: `pts` are the gap's points in
 * viewport px (its stretch, sampled). Spills the code the first time, keeps
 * the middle for the pulse's timing, and once coded lays scrambling bits
 * along the stretch on `ctx`.
 */
export function crackFrame(ctx: CanvasRenderingContext2D, c: CanvasCrack, pts: { x: number; y: number }[]) {
  if (!pts.length) return;
  const mid = pts[Math.floor(pts.length / 2)];
  c.mx = mid.x;
  c.my = mid.y;
  if (!c.spilled) {
    c.spilled = true;
    spillBits(pts, c.color);
  }
  if (!isCoded(c)) return;
  // One bit of code per ~5px of the stretch
  let len = 0;
  for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  const want = Math.max(2, Math.min(40, Math.round(len / 5)));
  while (c.cells.length < want) c.cells.push(binary());
  c.cells.length = want;
  ctx.save();
  ctx.font = glyphFont();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const n = c.cells.length;
  for (let i = 0; i < n; i++) {
    if (Math.random() < 0.25) c.cells[i] = binary();
    const p = pts[Math.min(pts.length - 1, Math.round(((i + 0.5) / n) * (pts.length - 1)))];
    drawGlyph(ctx, c.cells[i], p.x + (Math.random() - 0.5) * 0.6, p.y + (Math.random() - 0.5) * 0.6, 0, c.color, 0.55 + Math.random() * 0.35);
  }
  ctx.restore();
}

// Dev: crack marks on demand from the console (window.__cracks)
if (process.env.NODE_ENV !== "production" && typeof window !== "undefined") {
  Object.assign(window, { __cracks: { crackMark, cracks } });
}
