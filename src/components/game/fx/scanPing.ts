/**
 * The scanner on screen (Index step 2), in the projection's teal like the
 * rest of the feed:
 * - Ping: music notes popping out of the nearest thing not yet logged, one
 *   or two at a time, light: slow and faint at the edge of range, quicker
 *   and brighter as you close in ("warmer"). (Owner, 2026-12-08: notes, not
 *   the pulsing rings.)
 * - Scan: in range, a dashed beam from Cori to it and an arc filling round
 *   its scan range.
 * - Logged: one bright ring opening out when the scan completes.
 * Calm: nothing travels; one still note stands in for the ping.
 */

import type { Vec2 } from "../cori/types";
import type { ScanState } from "../cori/watch";

const SIGNAL = "61,189,180";

/** A note's life (s), and the gap between notes (s): far → close. At most two are out at once. */
const NOTE_LIFE = 1.4, NOTE_GAP_FAR = 1.8, NOTE_GAP_NEAR = 0.7;
/** How far a note travels, in the target's scan reach. */
const NOTE_REACH = 1.15;

interface Note { at: Vec2; reach: number; born: number; ang: number; kind: 0 | 1; tilt: number; bright: number }
/** The notes in flight and when the next one pops, per scanner. */
const flight = new WeakMap<ScanState, { notes: Note[]; next: number; count: number }>();

/** Ease out with a little overshoot: the pop. */
const pop = (f: number) => 1 + 2.2 * Math.pow(f - 1, 3) + 1.2 * Math.pow(f - 1, 2);

/** An eighth note (kind 0) or two beamed (kind 1), its head at (0, 0), `h` px tall. */
function noteGlyph(ctx: CanvasRenderingContext2D, kind: 0 | 1, h: number) {
  const hr = h * 0.2, stem = h * 0.85, sx = hr * 0.95;
  const head = (dx: number) => {
    ctx.beginPath();
    ctx.ellipse(dx, 0, hr * 1.25, hr * 0.85, -0.45, 0, Math.PI * 2);
    ctx.fill();
  };
  ctx.lineWidth = Math.max(1, h * 0.08);
  if (kind === 0) {
    head(0);
    ctx.beginPath();
    ctx.moveTo(sx, -hr * 0.2); ctx.lineTo(sx, -stem);
    ctx.quadraticCurveTo(sx + h * 0.4, -stem + h * 0.3, sx + h * 0.28, -stem + h * 0.6);
    ctx.stroke();
  } else {
    const w = h * 0.6;
    head(0); head(w);
    ctx.beginPath();
    ctx.moveTo(sx, -hr * 0.2); ctx.lineTo(sx, -stem);
    ctx.moveTo(sx + w, -hr * 0.2); ctx.lineTo(sx + w, -stem + h * 0.08);
    ctx.stroke();
    ctx.lineWidth = Math.max(1.5, h * 0.16);
    ctx.beginPath(); ctx.moveTo(sx, -stem); ctx.lineTo(sx + w, -stem + h * 0.08); ctx.stroke();
  }
}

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
        // One note, still, over its centre
        ctx.fillStyle = ctx.strokeStyle = `rgba(${SIGNAL},${(0.15 + 0.4 * warm).toFixed(3)})`;
        ctx.save(); ctx.translate(x - 4, y + 4); noteGlyph(ctx, 0, 13); ctx.restore();
      } else {
        // A note pops out of the centre every gap (quicker as you close in)
        let f = flight.get(sc);
        if (!f) flight.set(sc, (f = { notes: [], next: time, count: 0 }));
        if (time >= f.next) {
          const n = f.count++;
          f.notes.push({
            at: t.at, reach: t.reach, born: time, kind: Math.random() < 0.35 ? 1 : 0,
            // Mostly up and out, each away from the last
            ang: -Math.PI / 2 + (n % 2 ? 1 : -1) * (0.3 + Math.random() * 0.9),
            tilt: (Math.random() - 0.5) * 0.5, bright: 0.28 + 0.45 * warm,
          });
          f.next = time + NOTE_GAP_FAR - (NOTE_GAP_FAR - NOTE_GAP_NEAR) * warm;
        }
      }
    } else {
      // Scanning: Cori's beam and the arc filling (the notes give way to it)
      flight.delete(sc);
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
  // The notes in flight (they finish even once you've turned away)
  const f = flight.get(sc);
  if (f && !still) {
    f.notes = f.notes.filter((n) => time - n.born < NOTE_LIFE);
    for (const n of f.notes) {
      const k = (time - n.born) / NOTE_LIFE;
      const d = R(n.reach) * NOTE_REACH * (1 - Math.pow(1 - k, 2));
      const sway = Math.sin(k * Math.PI * 2 + n.born) * 3;
      const a = n.bright * Math.min(1, k * 6) * (1 - k * k);
      if (a < 0.01) continue;
      const size = 13 * (0.4 + 0.6 * pop(Math.min(1, k * 3)));
      ctx.save();
      ctx.translate(X(n.at.x) + Math.cos(n.ang) * d + sway, Y(n.at.y) + Math.sin(n.ang) * d);
      ctx.rotate(n.tilt + sway * 0.03);
      ctx.fillStyle = ctx.strokeStyle = `rgba(${SIGNAL},${a.toFixed(3)})`;
      noteGlyph(ctx, n.kind, size);
      ctx.restore();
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
