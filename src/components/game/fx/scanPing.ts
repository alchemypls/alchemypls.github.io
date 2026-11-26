/**
 * The scanner on screen (Index step 2), in the projection's teal like the
 * rest of the feed:
 * - Ping: rings rising off the nearest thing not yet logged, slow and faint
 *   at the edge of range, quicker and brighter as you close in ("warmer").
 * - Scan: in range, a dashed beam from Cori to it and an arc filling round
 *   its scan range.
 * - Logged: one bright ring opening out when the scan completes.
 * Calm: no rings travel; a steady faint circle stands in for the ping.
 */

import type { ScanState } from "../cori/watch";

const SIGNAL = "61,189,180";

export function drawScan(
  ctx: CanvasRenderingContext2D, sc: ScanState,
  X: (x: number) => number, Y: (y: number) => number, R: (r: number) => number,
  cori: { x: number; y: number }, time: number, still: boolean,
) {
  ctx.save();
  ctx.lineWidth = 1;
  const t = sc.target;
  if (t) {
    const x = X(t.at.x), y = Y(t.at.y), r0 = R(t.reach);
    const warm = sc.near; // 0 far … 1 at scan range
    if (sc.progress <= 0) {
      if (still) {
        ctx.strokeStyle = `rgba(${SIGNAL},${(0.12 + 0.3 * warm).toFixed(3)})`;
        ctx.setLineDash([2, 4]);
        ctx.beginPath(); ctx.arc(x, y, r0, 0, Math.PI * 2); ctx.stroke();
      } else {
        // Two rings in flight; the pace quickens as you close in (2.4 s → 0.8 s)
        const period = 2.4 - 1.6 * warm;
        for (let k = 0; k < 2; k++) {
          const ph = ((time / period) + k / 2) % 1;
          const a = (0.08 + 0.4 * warm) * (1 - ph) * (1 - ph);
          if (a < 0.01) continue;
          ctx.strokeStyle = `rgba(${SIGNAL},${a.toFixed(3)})`;
          ctx.beginPath(); ctx.arc(x, y, r0 * (0.35 + 0.9 * ph), 0, Math.PI * 2); ctx.stroke();
        }
      }
    } else {
      // Scanning: Cori's beam and the arc filling
      ctx.strokeStyle = `rgba(${SIGNAL},0.55)`;
      ctx.setLineDash([3, 3]);
      ctx.lineDashOffset = still ? 0 : -time * 30;
      ctx.beginPath(); ctx.moveTo(cori.x, cori.y); ctx.lineTo(x, y); ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = `rgba(${SIGNAL},0.2)`;
      ctx.beginPath(); ctx.arc(x, y, r0, 0, Math.PI * 2); ctx.stroke();
      ctx.lineWidth = 2;
      ctx.strokeStyle = `rgba(${SIGNAL},0.85)`;
      ctx.beginPath(); ctx.arc(x, y, r0, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, sc.progress)); ctx.stroke();
      ctx.lineWidth = 1;
    }
  }
  // Logged: a ring opening out over 0.8 s
  const l = sc.logged;
  if (l) {
    const age = time - l.time;
    if (age >= 0 && age < 0.8) {
      const f = age / 0.8;
      ctx.setLineDash([]);
      ctx.lineWidth = 2;
      ctx.strokeStyle = `rgba(${SIGNAL},${(0.9 * (1 - f)).toFixed(3)})`;
      ctx.beginPath(); ctx.arc(X(l.at.x), Y(l.at.y), R(l.reach) * (1 + (still ? 0 : 0.6 * f)), 0, Math.PI * 2); ctx.stroke();
    }
  }
  ctx.restore();
}
