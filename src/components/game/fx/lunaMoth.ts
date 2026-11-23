/**
 * Natural luna moth (Canvas 2D) — the grounded version of the player moth.
 *
 * Smooth curved wings in 3D (same hinges, pose and projection as the origami
 * moth, so both styles fly identically): soft pale green deepening to
 * yellow-green at the base, faint veins, a dark royal-purple leading edge and
 * thin purple margins with a pale inner rim, crescent eyespots, long hindwing tails ending in twisted paddles,
 * a fluffy white body and feathered tan antennae. The whole wing brightens and
 * darkens as it tilts through the beat.
 */

import { MothPose, V2, V3, hinge, lightness, mothProjector, rotY } from "./mothAnimator";
import { catmullRomClosed, rgbaK } from "./util";
import { AVATAR_ART_ALPHA, projectWing, type AvatarProjection } from "./avatarProjection";

// ─── Shape (left side; mirrored for the right). x forward, y outward. ────────

const FORE_HINGE_Y = 0.05;
/** Forewing outline, root → leading edge (costa) → apex → outer margin → back. */
const FORE_OUTLINE: V2[] = [
  [0.1, 0.05], [0.16, 0.3], [0.19, 0.6], [0.18, 0.85], [0.12, 1.02],   // costa to apex
  [0.0, 1.0], [-0.12, 0.88], [-0.2, 0.68], [-0.23, 0.48],             // outer margin
  [-0.17, 0.26], [-0.05, 0.05],                                       // inner margin
];
/** Index range of the costa (leading edge) in FORE_OUTLINE. */
const COSTA_END = 4;
const FORE_EYE: V2 = [0.08, 0.62];

const HIND_HINGE_Y = 0.05;
/** Hindwing outline including the tail; points with x < TAIL_X bend with the tail. */
const HIND_OUTLINE: V2[] = [
  [-0.02, 0.05], [-0.03, 0.42], [-0.1, 0.66], [-0.24, 0.7],           // costa, outer apex
  [-0.37, 0.6], [-0.46, 0.46],                                         // outer margin to tail
  [-0.6, 0.42], [-0.78, 0.4], [-0.9, 0.42], [-1.0, 0.46],              // tail, outer side
  [-1.07, 0.42], [-1.06, 0.34], [-0.98, 0.31],                         // twisted paddle
  [-0.84, 0.32], [-0.64, 0.31], [-0.5, 0.27],                          // tail, inner side
  [-0.36, 0.16], [-0.18, 0.06],                                        // inner margin
];
const TAIL_X = -0.48;
const TAIL_PIVOT: V2 = [-0.48, 0.36];
const HIND_EYE: V2 = [-0.2, 0.42];

// ─── Colours ──────────────────────────────────────────────────────────────────

const GREEN_BASE: V3 = [176, 214, 96];   // yellow-green near the body
const GREEN_MID: V3 = [186, 222, 160];
const GREEN_EDGE: V3 = [212, 232, 196];  // pale toward the margins
/** Plum (palette) for the leading edges and margins. */
const PURPLE = "rgb(56,25,76)";
/** The thin pale rim just inside the purple. */
const PALE_RIM = "rgba(236,242,170,0.85)";
const VEIN = "rgba(96,130,80,0.22)";
const EYE_RIM: V3 = [56, 25, 76]; // plum
const EYE_RING: V3 = [214, 168, 70];
const EYE_WINDOW: V3 = [236, 226, 214];

const smooth = (pts: V2[], per = 4): V2[] => catmullRomClosed(pts, per);
const rgba = rgbaK;

const FORE_SMOOTH = smooth(FORE_OUTLINE);
const HIND_SMOOTH = smooth(HIND_OUTLINE);

/** Bend the tail: rotate points past TAIL_X about the pivot, more toward the tip. */
function bendTail(p: V2, sway: number, side: 1 | -1): [V2, number] {
  if (p[0] >= TAIL_X) return [p, 0];
  const t = Math.min(1, (TAIL_X - p[0]) / 0.6); // 0 at the base … 1 at the tip
  const a = sway * t * side;                     // trail behind a turn
  const dx = p[0] - TAIL_PIVOT[0], dy = p[1] - TAIL_PIVOT[1];
  return [[TAIL_PIVOT[0] + dx * Math.cos(a) - dy * Math.sin(a), TAIL_PIVOT[1] + dx * Math.sin(a) + dy * Math.cos(a)], t];
}

export function drawLunaMoth(
  ctx: CanvasRenderingContext2D, sx: number, sy: number, span: number, pose: MothPose, proj?: AvatarProjection,
) {
  const { S, toScreen } = mothProjector(sx, sy, span, pose, 2.05);

  ctx.save();
  if (proj) ctx.globalAlpha *= AVATAR_ART_ALPHA; // the art under the projection
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  const wing = (
    outline: V2[], hingeY: number, angle: number, side: 1 | -1, lift: number,
    eye: V2, eyeR: number, costaEnd: number, tail: boolean, id: number,
  ) => {
    // 3D points for the outline (tail bends + lifts), then to screen
    const pts3: V3[] = outline.map((p) => {
      let q = p, t = 0;
      if (tail) [q, t] = bendTail(p, pose.tailSway, side);
      const v = hinge(q, hingeY, angle, side);
      return [v[0], v[1], v[2] + lift + t * pose.tailLift];
    });
    const scr = pts3.map(toScreen);

    // Wing lightness from its plane through the beat
    const a3 = hinge([0, 0.5], hingeY, angle, side), b3 = hinge([-0.2, 0.5], hingeY, angle, side), c3 = hinge([0, 0.9], hingeY, angle, side);
    const k = 0.62 + 0.38 * (lightness(rotY(a3, pose.bank), rotY(b3, pose.bank), rotY(c3, pose.bank)) - 0.42) / 0.68;

    ctx.beginPath();
    scr.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.closePath();
    // Yellow-green at the base, paler toward the margins
    const root = toScreen(hinge([outline[0][0], hingeY + 0.01], hingeY, angle, side));
    const grd = ctx.createRadialGradient(root[0], root[1], 0, root[0], root[1], S * 1.05);
    grd.addColorStop(0, rgba(GREEN_BASE, k));
    grd.addColorStop(0.35, rgba(GREEN_MID, k));
    grd.addColorStop(1, rgba(GREEN_EDGE, k));
    ctx.fillStyle = grd;
    ctx.fill();

    // Faint veins from the root to the margin
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = VEIN;
    ctx.lineWidth = Math.max(0.5, S * 0.006);
    for (let i = 2; i < scr.length - 2; i += Math.max(2, Math.floor(scr.length / 9))) {
      ctx.beginPath(); ctx.moveTo(root[0], root[1]); ctx.lineTo(scr[i][0], scr[i][1]); ctx.stroke();
    }
    ctx.restore();

    // Edges: a thin pale rim just inside, then a thin purple margin all round,
    // heavier along the leading edge. (Rebuild the outline — the veins above
    // replaced the current path.)
    const wingPath = () => {
      ctx.beginPath();
      scr.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
      ctx.closePath();
    };
    wingPath();
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = PALE_RIM;
    ctx.lineWidth = Math.max(1.6, S * 0.032); // only the inner half shows
    ctx.stroke();
    ctx.restore();
    wingPath();
    ctx.strokeStyle = PURPLE;
    ctx.lineWidth = Math.max(1, S * 0.019);
    ctx.stroke();
    if (costaEnd > 0) {
      ctx.lineWidth = Math.max(1.8, S * 0.042); // the bold purple leading edge
      ctx.beginPath();
      for (let i = 0; i <= costaEnd * 4; i++) (i === 0 ? ctx.moveTo : ctx.lineTo).call(ctx, scr[i][0], scr[i][1]);
      ctx.stroke();
    }

    // Eyespot: wine rim, ochre ring, pale window with a dark crescent
    const ring = (r: number, sx2 = 1): [number, number][] => Array.from({ length: 16 }, (_, i) => {
      const a = (i / 16) * Math.PI * 2;
      const v = hinge([eye[0] + Math.cos(a) * r * sx2, eye[1] + Math.sin(a) * r], hingeY, angle, side);
      const s = toScreen([v[0], v[1], v[2] + lift + 0.002]);
      return [s[0], s[1]];
    });
    const fillRing = (pts: [number, number][], color: string) => {
      ctx.beginPath(); pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y))); ctx.closePath();
      ctx.fillStyle = color; ctx.fill();
    };
    fillRing(ring(eyeR, 0.8), rgba(EYE_RIM, k, 0.9));
    fillRing(ring(eyeR * 0.78, 0.8), rgba(EYE_RING, k));
    fillRing(ring(eyeR * 0.5, 0.75), rgba(EYE_WINDOW, k));
    const cres = ring(eyeR * 0.42, 0.7).slice(2, 8);
    ctx.strokeStyle = rgba(EYE_RIM, k * 0.8);
    ctx.lineWidth = Math.max(0.6, S * 0.01);
    ctx.beginPath(); cres.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y))); ctx.stroke();

    // The feed's projection over the wing
    if (proj) projectWing(ctx, scr, proj, id);
  };

  // Hindwings under the forewings
  for (const side of [1, -1] as const) wing(HIND_SMOOTH, HIND_HINGE_Y, pose.hind, side, 0, HIND_EYE, 0.07, 0, true, side > 0 ? 0 : 1);
  for (const side of [1, -1] as const) wing(FORE_SMOOTH, FORE_HINGE_Y, pose.fore, side, 0.01, FORE_EYE, 0.05, COSTA_END, false, side > 0 ? 2 : 3);

  // Wine band across the shoulders joining the two leading edges
  const sh1 = toScreen([0.1, 0.06, 0.03]), sh2 = toScreen([0.1, -0.06, 0.03]);
  ctx.strokeStyle = PURPLE;
  ctx.lineWidth = Math.max(1.8, S * 0.042);
  ctx.beginPath(); ctx.moveTo(sh1[0], sh1[1]); ctx.lineTo(sh2[0], sh2[1]); ctx.stroke();

  // Fluffy white body: abdomen, then the furry thorax over it
  const body = (x0: number, x1: number, w: number, z: number, color: string) => {
    const a = toScreen([x0, 0, z]), b = toScreen([x1, 0, z]);
    const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
    const nx = (-dy / len) * w * S, ny = (dx / len) * w * S;
    const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]);
    ctx.quadraticCurveTo(mx + nx * 2, my + ny * 2, b[0], b[1]);
    ctx.quadraticCurveTo(mx - nx * 2, my - ny * 2, a[0], a[1]);
    ctx.fillStyle = color;
    ctx.fill();
  };
  body(-0.06, -0.4, 0.045, 0.04, "rgba(236,232,220,0.95)");
  body(0.2, -0.1, 0.07, 0.06, "rgba(246,244,238,0.98)");
  // Fur: a few soft tufts
  const c = toScreen([0.05, 0, 0.07]);
  const fur = ctx.createRadialGradient(c[0], c[1], 0, c[0], c[1], S * 0.16);
  fur.addColorStop(0, "rgba(255,255,255,0.9)");
  fur.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = fur;
  ctx.beginPath(); ctx.arc(c[0], c[1], S * 0.16, 0, Math.PI * 2); ctx.fill();

  // Feathered tan antennae, lagging behind turns
  for (const side of [1, -1] as const) {
    const a = 0.42 + pose.antenna * side * 0.5;
    const base = toScreen([0.19, 0.02 * side, 0.07]);
    const tip = toScreen([0.19 + Math.cos(a) * 0.24, side * (0.02 + Math.sin(a) * 0.24), 0.1]);
    const dx = tip[0] - base[0], dy = tip[1] - base[1], dl = Math.hypot(dx, dy) || 1;
    const nx = -dy / dl, ny = dx / dl;
    ctx.strokeStyle = "rgba(170,130,70,0.95)";
    ctx.lineWidth = Math.max(0.7, S * 0.008);
    ctx.beginPath(); ctx.moveTo(base[0], base[1]); ctx.lineTo(tip[0], tip[1]); ctx.stroke();
    ctx.lineWidth = Math.max(0.5, S * 0.005);
    for (let i = 1; i <= 7; i++) {
      const f = i / 8, px = base[0] + dx * f, py = base[1] + dy * f;
      const len = Math.sin(f * Math.PI) * S * 0.045;
      ctx.beginPath();
      ctx.moveTo(px - nx * len + dx * 0.04, py - ny * len + dy * 0.04);
      ctx.lineTo(px, py);
      ctx.lineTo(px + nx * len + dx * 0.04, py + ny * len + dy * 0.04);
      ctx.stroke();
    }
  }
  ctx.restore();
}
