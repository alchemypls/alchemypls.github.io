/**
 * Nearby (Index step 4, from C.O.R's menu): for a few seconds she rings every
 * star and sight within about a screen and a half: a solid faint ring for
 * what's already logged, a bright dashed ring for what's new. Things off
 * screen get a small arrow at the edge pointing to them (filled = new).
 * And the LOGGED stamps that rise off the moth when something goes in the
 * log. All in the projection's teal.
 */

import { glyphFont } from "@/components/shared/lib/glyphs";

const SIGNAL = "61,189,180";

export interface NearbyThing {
  x: number;
  y: number;
  /** Radius (sim units). */
  r: number;
  logged: boolean;
}

/** Edge arrows sit this far in from the screen edge (px). */
const EDGE = 28;

/**
 * `things` in sim units; `X`/`Y`/`R` to screen; `w`/`h` the screen; `alpha`
 * the fade (0–1); `time` (s) turns the dashes unless `still`. `picked` (one
 * of `things`, from the slider on C.O.R's arc) gets corner brackets round its
 * ring, or a bigger arrow on the edge.
 */
export function drawNearby(
  ctx: CanvasRenderingContext2D, things: readonly NearbyThing[],
  X: (x: number) => number, Y: (y: number) => number, R: (r: number) => number,
  w: number, h: number, alpha: number, time: number, still: boolean,
  picked: NearbyThing | null = null,
) {
  if (alpha <= 0) return;
  ctx.save();
  const cx = w / 2, cy = h / 2;
  for (const t of things) {
    const x = X(t.x), y = Y(t.y), r = R(t.r) + 7;
    const on = x > -r && x < w + r && y > -r && y < h + r;
    if (t === picked) {
      ctx.strokeStyle = ctx.fillStyle = `rgba(${SIGNAL},${alpha.toFixed(3)})`;
      ctx.setLineDash([]);
      ctx.lineWidth = 1.5;
      if (on) {
        // Corner brackets, a little out from the ring
        const q = r + 6, l = Math.max(5, q * 0.4);
        ctx.beginPath();
        for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
          ctx.moveTo(x + sx * q, y + sy * (q - l));
          ctx.lineTo(x + sx * q, y + sy * q);
          ctx.lineTo(x + sx * (q - l), y + sy * q);
        }
        ctx.stroke();
      }
    }
    ctx.strokeStyle = ctx.fillStyle = `rgba(${SIGNAL},${((t.logged ? 0.45 : 0.95) * alpha).toFixed(3)})`;
    if (on) {
      ctx.lineWidth = t.logged ? 1 : 1.5;
      ctx.setLineDash(t.logged ? [] : [4, 4]);
      ctx.lineDashOffset = still || t.logged ? 0 : -time * 12;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
      continue;
    }
    // Off screen: an arrow on the edge, on the line from the centre to it
    const dx = x - cx, dy = y - cy;
    const k = Math.min((cx - EDGE) / Math.abs(dx || 1e-6), (cy - EDGE) / Math.abs(dy || 1e-6));
    const ax = cx + dx * k, ay = cy + dy * k, a = Math.atan2(dy, dx), z = t === picked ? 1.8 : 1;
    ctx.setLineDash([]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(ax + Math.cos(a) * 7 * z, ay + Math.sin(a) * 7 * z);
    ctx.lineTo(ax + Math.cos(a + 2.5) * 6 * z, ay + Math.sin(a + 2.5) * 6 * z);
    ctx.lineTo(ax + Math.cos(a - 2.5) * 6 * z, ay + Math.sin(a - 2.5) * 6 * z);
    ctx.closePath();
    if (t.logged) ctx.stroke(); else ctx.fill();
  }
  ctx.restore();
}

/** Nearby's fade over its `ms` life: in over 0.3 s, out over the last second. */
export function nearbyAlpha(age: number, ms: number): number {
  if (age < 0 || age > ms) return 0;
  return Math.min(1, age / 300, (ms - age) / 1000);
}

/**
 * LOGGED stamps rising from the moth at (`mx`, `my`) px: each rises about 34 px
 * over `life` s and fades (calm: no rise). Newer ones sit above older.
 */
export function drawStamps(
  ctx: CanvasRenderingContext2D, stamps: readonly { text: string; time: number }[],
  mx: number, my: number, now: number, life: number, still: boolean,
) {
  const live = stamps.filter((s) => now - s.time >= 0 && now - s.time < life);
  if (!live.length) return;
  ctx.save();
  ctx.font = `600 ${glyphFont(11)}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "bottom";
  live.forEach((s, i) => {
    const f = (now - s.time) / life;
    const rise = still ? 0 : 34 * (1 - (1 - f) * (1 - f));
    const a = f < 0.15 ? f / 0.15 : 1 - Math.max(0, (f - 0.6) / 0.4);
    const y = my - 26 - rise - (live.length - 1 - i) * 14;
    ctx.fillStyle = `rgba(${SIGNAL},${(0.95 * a).toFixed(3)})`;
    ctx.shadowColor = `rgba(${SIGNAL},${(0.6 * a).toFixed(3)})`;
    ctx.shadowBlur = 6;
    // Letter-spaced, like the UI's mono labels
    ctx.fillText(s.text.toUpperCase().split("").join(" "), mx, y);
  });
  ctx.restore();
}
