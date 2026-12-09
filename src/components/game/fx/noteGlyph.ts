/**
 * A music note drawn in paths (no font): the scanner's ping and the notes
 * now and then in C.O.R's fire trail. Fill and stroke style are the caller's.
 */

/** Ease out with a little overshoot (0 → 1): a note popping out. */
export const pop = (f: number) => 1 + 2.2 * Math.pow(f - 1, 3) + 1.2 * Math.pow(f - 1, 2);

/** An eighth note (kind 0) or two beamed (kind 1), its head at (0, 0), `h` px tall. */
export function noteGlyph(ctx: CanvasRenderingContext2D, kind: 0 | 1, h: number) {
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
