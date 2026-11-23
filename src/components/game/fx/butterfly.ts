/**
 * The fire butterfly (Canvas 2D) — the one who ignites the stars.
 *
 * Shares the moth's hinge / pose / projection (see mothAnimator.ts), so it
 * uses the same animator — with quicker, flutterier settings, and a perched
 * open-and-close while she's anchored on a star. Embers and smoke are separate
 * particles (see embers.ts).
 */

import { MothPose, V2, V3, hinge, lightness, mothProjector, rotY } from "./mothAnimator";
import { catmullRomClosed, rgbaK } from "./util";
import { AVATAR_ART_ALPHA, projectWing, type AvatarProjection } from "./avatarProjection";

// ─── Shape (left side; mirrored for the right). x forward, y outward. ────────

const FORE_HINGE_Y = 0.04;
const FORE_OUTLINE: V2[] = [
  [0.08, 0.04], [0.14, 0.38], [0.15, 0.74], [0.09, 0.98],      // costa to apex
  [-0.04, 1.0], [-0.19, 0.82], [-0.27, 0.58], [-0.3, 0.42],     // rounded outer margin
  [-0.19, 0.2], [-0.05, 0.04],                                   // inner margin
];

const HIND_HINGE_Y = 0.04;
const HIND_OUTLINE: V2[] = [
  [-0.04, 0.04], [-0.07, 0.44], [-0.15, 0.74], [-0.33, 0.86],  // costa to outer
  [-0.55, 0.74], [-0.67, 0.5], [-0.63, 0.25], [-0.46, 0.08], [-0.2, 0.03],
];

const rgba = rgbaK;
const FORE_SMOOTH = catmullRomClosed(FORE_OUTLINE);
const HIND_SMOOTH = catmullRomClosed(HIND_OUTLINE);
const FORE_ROOT: V2 = [0.0, 0.04];
const HIND_ROOT: V2 = [-0.08, 0.04];

// ─── Look ─────────────────────────────────────────────────────────────────────
//
// Wings glowing yellow at the root through orange to deep red-orange edges,
// darker veins and an inner cell line, a soft glow behind her, and flames
// licking off the outer margins that stream back behind her as she flies.

const FIRE_CORE: V3 = [255, 236, 150];
const FIRE_MID: V3 = [255, 168, 40];
const FIRE_EDGE: V3 = [214, 64, 16];
const FIRE_VEIN = "rgba(170,48,10,0.7)";
const FIRE_RIM = "rgba(150,30,8,0.9)";

/** Outer-margin control-point ranges (where the flames come off). */
const FORE_MARGIN: [number, number] = [3, 8];
const HIND_MARGIN: [number, number] = [2, 7];

export interface FireFx {
  /** Seconds — drives the flicker. */
  time: number;
  /** 0 calm (perched) … 1 normal … ~2 on the firing run. */
  intensity: number;
}

export function drawFireButterfly(
  ctx: CanvasRenderingContext2D, sx: number, sy: number, span: number, pose: MothPose, fx: FireFx, proj?: AvatarProjection,
) {
  const { S, toScreen } = mothProjector(sx, sy, span, pose, 2.0);
  // Flames stream back, away from where she's facing
  const windX = -Math.cos(pose.heading), windY = Math.sin(pose.heading);

  ctx.save();
  if (proj) ctx.globalAlpha *= AVATAR_ART_ALPHA; // the art under the projection
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  // Glow behind her
  const c = toScreen([0, 0, 0]);
  ctx.globalCompositeOperation = "lighter";
  const glowR = S * (0.9 + 0.25 * fx.intensity);
  const glow = ctx.createRadialGradient(c[0], c[1], 0, c[0], c[1], glowR);
  glow.addColorStop(0, `rgba(255,140,40,${0.28 + 0.12 * fx.intensity})`);
  glow.addColorStop(1, "rgba(255,80,20,0)");
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(c[0], c[1], glowR, 0, Math.PI * 2); ctx.fill();
  ctx.globalCompositeOperation = "source-over";

  const path = (pts: [number, number, number][]) => {
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.closePath();
  };

  // Flames are drawn after both wings so they sit on top
  const flameBases: { x: number; y: number; nx: number; ny: number; k: number; i: number }[] = [];

  const wings: { scr: [number, number, number][]; id: number }[] = [];
  const wing = (outline: V2[], hingeY: number, angle: number, side: 1 | -1, lift: number, root: V2, margin: [number, number], id: number) => {
    const P = (p: V2): [number, number, number] => {
      const v = hinge(p, hingeY, angle, side);
      return toScreen([v[0], v[1], v[2] + lift]);
    };
    const scr = outline.map(P);
    const a3 = hinge([0, 0.5], hingeY, angle, side), b3 = hinge([-0.2, 0.5], hingeY, angle, side), c3 = hinge([0, 0.9], hingeY, angle, side);
    const lit = (lightness(rotY(a3, pose.bank), rotY(b3, pose.bank), rotY(c3, pose.bank)) - 0.42) / 0.68;
    const k = 0.85 + 0.25 * lit;

    // Molten fill: yellow core → orange → red-orange edge
    path(scr);
    const r = P(root);
    const grd = ctx.createRadialGradient(r[0], r[1], 0, r[0], r[1], S * 1.0);
    grd.addColorStop(0, rgba(FIRE_CORE, k));
    grd.addColorStop(0.5, rgba(FIRE_MID, k));
    grd.addColorStop(1, rgba(FIRE_EDGE, k));
    ctx.fillStyle = grd;
    ctx.fill();

    // Veins: radial from the root, plus an inner cell line
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = FIRE_VEIN;
    ctx.lineWidth = Math.max(0.6, S * 0.014);
    for (let i = 3; i < scr.length - 3; i += 3) {
      ctx.beginPath(); ctx.moveTo(r[0], r[1]); ctx.lineTo(scr[i][0], scr[i][1]); ctx.stroke();
    }
    const cell = outline.map((p): V2 => [root[0] + (p[0] - root[0]) * 0.62, root[1] + (p[1] - root[1]) * 0.62]).map(P);
    path(cell);
    ctx.stroke();
    ctx.restore();

    path(scr);
    ctx.strokeStyle = FIRE_RIM;
    ctx.lineWidth = Math.max(0.7, S * 0.016);
    ctx.stroke();
    wings.push({ scr, id });

    // Remember flame bases along the outer margin (outward = away from root)
    for (let i = margin[0] * 4; i <= margin[1] * 4; i += 2) {
      const p = scr[i % scr.length];
      let nx = p[0] - r[0], ny = p[1] - r[1];
      const nl = Math.hypot(nx, ny) || 1;
      nx /= nl; ny /= nl;
      flameBases.push({ x: p[0], y: p[1], nx, ny, k, i: i * 7 + (side > 0 ? 0 : 101) + (outline === FORE_SMOOTH ? 0 : 53) });
    }
  };

  for (const side of [1, -1] as const) wing(HIND_SMOOTH, HIND_HINGE_Y, pose.hind, side, 0, HIND_ROOT, HIND_MARGIN, side > 0 ? 0 : 1);
  for (const side of [1, -1] as const) wing(FORE_SMOOTH, FORE_HINGE_Y, pose.fore, side, 0.01, FORE_ROOT, FORE_MARGIN, side > 0 ? 2 : 3);
  // The feed's projection over her wings, under the flames (her own light)
  if (proj) for (const w of wings) projectWing(ctx, w.scr, proj, w.id);

  // Flames: tongues off the outer margins, leaning back into the wind, flickering
  ctx.globalCompositeOperation = "lighter";
  for (const f of flameBases) {
    const fl = 0.55 + 0.45 * Math.sin(fx.time * 11 + f.i * 1.7) * Math.sin(fx.time * 7.3 + f.i * 0.9);
    const L = S * (0.07 + 0.11 * fx.intensity) * (0.6 + 0.6 * Math.max(0, fl));
    if (L < 0.5) continue;
    let dx = f.nx * 0.55 + windX * 0.85, dy = f.ny * 0.55 + windY * 0.85;
    const dl = Math.hypot(dx, dy) || 1;
    dx /= dl; dy /= dl;
    const w = S * 0.035;
    const px = -dy * w, py = dx * w;
    const tx = f.x + dx * L, ty = f.y + dy * L;
    const g = ctx.createLinearGradient(f.x, f.y, tx, ty);
    g.addColorStop(0, `rgba(255,220,120,${0.55 * f.k})`);
    g.addColorStop(0.5, `rgba(255,130,30,${0.4 * f.k})`);
    g.addColorStop(1, "rgba(220,50,10,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(f.x + px, f.y + py);
    ctx.quadraticCurveTo(f.x + dx * L * 0.5 + px * 1.4, f.y + dy * L * 0.5 + py * 1.4, tx, ty);
    ctx.quadraticCurveTo(f.x + dx * L * 0.5 - px * 1.4, f.y + dy * L * 0.5 - py * 1.4, f.x - px, f.y - py);
    ctx.closePath();
    ctx.fill();
  }
  ctx.globalCompositeOperation = "source-over";

  // Ember body and curled antennae
  const a = toScreen([0.14, 0, 0.05]), b = toScreen([-0.42, 0, 0.04]);
  const dxb = b[0] - a[0], dyb = b[1] - a[1], len = Math.hypot(dxb, dyb) || 1;
  const nxb = (-dyb / len) * S * 0.04, nyb = (dxb / len) * S * 0.04;
  const bg = ctx.createLinearGradient(a[0], a[1], b[0], b[1]);
  bg.addColorStop(0, "rgb(255,200,90)");
  bg.addColorStop(1, "rgb(200,70,20)");
  ctx.beginPath();
  ctx.moveTo(a[0], a[1]);
  ctx.quadraticCurveTo((a[0] + b[0]) / 2 + nxb * 2, (a[1] + b[1]) / 2 + nyb * 2, b[0], b[1]);
  ctx.quadraticCurveTo((a[0] + b[0]) / 2 - nxb * 2, (a[1] + b[1]) / 2 - nyb * 2, a[0], a[1]);
  ctx.fillStyle = bg;
  ctx.fill();
  for (const side of [1, -1] as const) {
    const ang = 0.32 + pose.antenna * side * 0.4;
    const base = toScreen([0.14, 0.015 * side, 0.06]);
    const tip = toScreen([0.14 + Math.cos(ang) * 0.5, side * (0.015 + Math.sin(ang) * 0.5), 0.12]);
    ctx.strokeStyle = "rgba(170,50,14,0.95)";
    ctx.lineWidth = Math.max(0.6, S * 0.008);
    ctx.beginPath(); ctx.moveTo(base[0], base[1]); ctx.lineTo(tip[0], tip[1]); ctx.stroke();
    ctx.fillStyle = "rgba(255,190,80,0.95)";
    ctx.beginPath(); ctx.arc(tip[0], tip[1], Math.max(0.9, S * 0.02), 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}
