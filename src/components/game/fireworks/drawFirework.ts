/**
 * Canvas 2D renderer for chiyogami fireworks.
 *
 * Look:
 * - Stop-motion: time is stepped at STEP_FPS and pieces "boil" (tiny per-step
 *   jitter), like hand-animated paper cutouts.
 * - Static texturing ("Chowder effect"): every piece's outline is built in its
 *   own moving/rotating frame, then the transform is reset before filling, so
 *   the pattern is laid out in screen space and stays perfectly still while
 *   the shapes grow and move over it.
 * - Gold keylines and a paper-grain overlay on every piece.
 * - Persistent fireworks freeze on their settled frame (no boil, no fade) so a
 *   finished constellation leaves a still art piece behind.
 */

import {
  AccentSpec,
  Fill,
  FireworkSpec,
  GOLD,
  PatternKind,
  RingSpec,
  mulberry32,
  ringFillIndex,
} from "./fireworkSpec";
import { hash01 } from "../fx/util";
import { CALM_FADE, calm } from "../calm";

export const STEP_FPS = 12;
const STEP = 1 / STEP_FPS;

export interface ActiveFirework {
  id: number;
  spec: FireworkSpec;
  x: number;   // world position
  y: number;
  age: number; // seconds since pop
  /** Stays on its settled frame forever instead of fading out. */
  persistent: boolean;
}

export interface WorldToScreen {
  X: (x: number) => number;
  Y: (y: number) => number;
  /** world units → px */
  R: (r: number) => number;
}


/** World radius that contains the whole firework (rings + accents). */
export function fireworkRadius(spec: FireworkSpec): number {
  let r = spec.center.radius;
  for (const g of spec.rings) r = Math.max(r, g.r1 + g.width * 4);
  for (const a of spec.accents) r = Math.max(r, Math.hypot(a.x, a.y) + a.size);
  return r;
}

export function fireworkDone(fw: ActiveFirework): boolean {
  return !fw.persistent && fw.age >= fw.spec.endAt;
}

/** A persistent firework that has stopped changing (safe to cache as an image). */
export function fireworkSettled(fw: ActiveFirework): boolean {
  return fw.persistent && fw.age >= fw.spec.settleAt + STEP;
}

// ─── Pattern tiles (cached) ───────────────────────────────────────────────────

const tileCache = new Map<string, HTMLCanvasElement>();

function makeCanvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

function patternTile(fill: Fill, dpr: number): HTMLCanvasElement {
  const key = `${fill.pattern}|${fill.bg}|${fill.fg}|${fill.cell}|${dpr}`;
  const cached = tileCache.get(key);
  if (cached) return cached;

  const k = fill.cell * dpr;
  const draw = TILE_DRAWERS[fill.pattern];
  const [w, h] = draw.size(k);
  const c = makeCanvas(w, h);
  const g = c.getContext("2d")!;
  g.fillStyle = fill.bg;
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = fill.fg;
  g.strokeStyle = fill.fg;
  draw.paint(g, k, c.width, c.height, fill);
  tileCache.set(key, c);
  return c;
}

type TileDrawer = {
  size: (k: number) => [number, number];
  paint: (g: CanvasRenderingContext2D, k: number, w: number, h: number, fill: Fill) => void;
};

const TILE_DRAWERS: Record<PatternKind, TileDrawer> = {
  plain: {
    size: (k) => [k, k],
    paint: (g, _k, w, h) => {
      // Slight inner mottling so flat paper isn't dead flat
      g.globalAlpha = 0.06;
      g.fillStyle = "#000";
      g.fillRect(0, h / 2, w, h / 2);
      g.globalAlpha = 1;
    },
  },
  ichimatsu: {
    size: (k) => [2 * k, 2 * k],
    paint: (g, k) => {
      g.fillRect(0, 0, k, k);
      g.fillRect(k, k, k, k);
    },
  },
  seigaiha: {
    // Rows of overlapping scales; period 2R wide, R tall
    size: (k) => [2 * k, k],
    paint: (g, k, _w, _h, fill) => {
      const R = k;
      for (let j = -2; j <= 3; j++) {
        const y = j * (R / 2);
        const off = (((j % 2) + 2) % 2) * R;
        for (let i = -1; i <= 2; i++) {
          const x = off + i * 2 * R;
          for (let m = 0; m < 5; m++) {
            g.fillStyle = m % 2 === 0 ? fill.fg : fill.bg;
            g.beginPath();
            g.arc(x, y + R, R * (1 - m * 0.19), Math.PI, 2 * Math.PI);
            g.fill();
          }
        }
      }
    },
  },
  asanoha: {
    // Triangular lattice; each triangle joined to its centroid → hemp-leaf stars
    size: (k) => [2 * k, 2 * k * Math.sqrt(3)],
    paint: (g, k) => {
      const s = 2 * k, h = (s * Math.sqrt(3)) / 2;
      const pt = (i: number, j: number): [number, number] =>
        [i * s + (((j % 2) + 2) % 2) * (s / 2), j * h];
      g.lineWidth = Math.max(1, k * 0.09);
      g.beginPath();
      for (let j = -1; j <= 2; j++) {
        for (let i = -1; i <= 2; i++) {
          const odd = ((j % 2) + 2) % 2 === 1;
          const a = pt(i, j), b = pt(i + 1, j);
          const c = pt(i + (odd ? 1 : 0), j + 1);
          const d = pt(i + (odd ? 0 : -1), j + 1);
          for (const tri of [[a, b, c], [a, c, d]] as [number, number][][]) {
            const cx = (tri[0][0] + tri[1][0] + tri[2][0]) / 3;
            const cy = (tri[0][1] + tri[1][1] + tri[2][1]) / 3;
            for (const [vx, vy] of tri) { g.moveTo(cx, cy); g.lineTo(vx, vy); }
            g.moveTo(tri[0][0], tri[0][1]);
            g.lineTo(tri[1][0], tri[1][1]);
            g.lineTo(tri[2][0], tri[2][1]);
            g.closePath();
          }
        }
      }
      g.stroke();
    },
  },
  shippo: {
    // Circles on a 45° grid; overlaps build the four-petal lenses
    size: (k) => [2 * k, 2 * k],
    paint: (g, k) => {
      g.globalAlpha = 0.5;
      for (let i = -1; i <= 2; i++) {
        for (let j = -1; j <= 2; j++) {
          if ((i + j) % 2 !== 0) continue;
          g.beginPath();
          g.arc(i * k, j * k, k, 0, Math.PI * 2);
          g.fill();
        }
      }
      g.globalAlpha = 1;
      g.lineWidth = Math.max(1, k * 0.07);
      for (let i = -1; i <= 2; i++) {
        for (let j = -1; j <= 2; j++) {
          if ((i + j) % 2 !== 0) continue;
          g.beginPath();
          g.arc(i * k, j * k, k, 0, Math.PI * 2);
          g.stroke();
        }
      }
    },
  },
};

/** Static paper grain: dark/light specks + a few fibres. */
let grainTile: HTMLCanvasElement | null = null;
function getGrainTile(): HTMLCanvasElement {
  if (grainTile) return grainTile;
  const c = makeCanvas(160, 160);
  const g = c.getContext("2d")!;
  const r = mulberry32(7);
  for (let i = 0; i < 1400; i++) {
    g.fillStyle = r() < 0.5 ? "rgba(0,0,0,0.5)" : "rgba(255,255,255,0.35)";
    g.fillRect(r() * 160, r() * 160, 1 + r(), 1 + r());
  }
  g.strokeStyle = "rgba(255,255,255,0.25)";
  for (let i = 0; i < 10; i++) {
    const x = r() * 160, y = r() * 160, a = r() * Math.PI;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * 10, y + Math.sin(a) * 10);
    g.stroke();
  }
  grainTile = c;
  return c;
}

/** Dark washi background tile (grain + scratches), for the scene behind. */
let washiTile: HTMLCanvasElement | null = null;
export function getWashiTile(): HTMLCanvasElement {
  if (washiTile) return washiTile;
  const S = 512;
  const c = makeCanvas(S, S);
  const g = c.getContext("2d")!;
  g.fillStyle = "#121014";
  g.fillRect(0, 0, S, S);
  const r = mulberry32(42);
  for (let i = 0; i < 9000; i++) {
    const v = r();
    g.fillStyle = v < 0.5 ? `rgba(0,0,0,${0.25 * r()})` : `rgba(255,240,220,${0.05 * r()})`;
    g.fillRect(r() * S, r() * S, 1 + r() * 2, 1 + r() * 2);
  }
  // Soft blotches
  for (let i = 0; i < 14; i++) {
    const x = r() * S, y = r() * S, rad = 30 + r() * 90;
    const grd = g.createRadialGradient(x, y, 0, x, y, rad);
    grd.addColorStop(0, `rgba(255,240,220,${0.03 * r()})`);
    grd.addColorStop(1, "rgba(255,240,220,0)");
    g.fillStyle = grd;
    g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  // Scratches
  for (let i = 0; i < 18; i++) {
    const x = r() * S, y = r() * S, a = -0.6 + r() * 0.5, len = 20 + r() * 80;
    g.strokeStyle = `rgba(255,245,230,${0.04 + r() * 0.06})`;
    g.lineWidth = 0.5 + r();
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
    g.stroke();
  }
  washiTile = c;
  return c;
}

// ─── Drawing ──────────────────────────────────────────────────────────────────

const patternCache = new WeakMap<CanvasRenderingContext2D, Map<string, CanvasPattern>>();

/**
 * Where the context's (0, 0) sits on screen, CSS px: (0, 0) for the overlay,
 * the sprite's corner while a step is drawn into one (drawFirework), so the
 * patterns stay laid out in screen space either way.
 */
let patternOrigin = { x: 0, y: 0 };
const originMatrix = (dpr: number) =>
  new DOMMatrix().translateSelf(-patternOrigin.x, -patternOrigin.y).scaleSelf(1 / dpr);

function screenPattern(ctx: CanvasRenderingContext2D, fill: Fill): CanvasPattern {
  const dpr = ctx.getTransform().a || 1;
  let m = patternCache.get(ctx);
  if (!m) { m = new Map(); patternCache.set(ctx, m); }
  const key = `${fill.pattern}|${fill.bg}|${fill.fg}|${fill.cell}|${dpr}`;
  let p = m.get(key);
  if (!p) {
    p = ctx.createPattern(patternTile(fill, dpr), "repeat")!;
    m.set(key, p);
  }
  // Tile is drawn at device resolution; undo the context's dpr scale.
  // The angle is a fixed screen orientation — it never follows a piece.
  p.setTransform(originMatrix(dpr));
  return p;
}

function grainPattern(ctx: CanvasRenderingContext2D): CanvasPattern {
  let m = patternCache.get(ctx);
  if (!m) { m = new Map(); patternCache.set(ctx, m); }
  let p = m.get("__grain");
  if (!p) { p = ctx.createPattern(getGrainTile(), "repeat")!; m.set("__grain", p); }
  p.setTransform(new DOMMatrix().translateSelf(-patternOrigin.x, -patternOrigin.y));
  return p;
}

/**
 * Build a path in a local frame (origin, rotation, world→px scale), then fill
 * it in screen space so the pattern doesn't move with the piece.
 */
function piece(
  ctx: CanvasRenderingContext2D,
  sx: number, sy: number, angle: number, scale: number,
  build: (c: CanvasRenderingContext2D) => void,
  fill: Fill | null,
  outline = true,
) {
  ctx.beginPath();
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(-angle); // world y is up, screen y is down
  ctx.scale(scale, scale);
  build(ctx);
  ctx.restore();
  if (fill) {
    ctx.fillStyle = screenPattern(ctx, fill);
    ctx.fill();
    const a0 = ctx.globalAlpha; // a calm fade-in may be under way
    ctx.globalAlpha = a0 * 0.18;
    ctx.fillStyle = grainPattern(ctx);
    ctx.fill();
    ctx.globalAlpha = a0;
  }
  if (outline) {
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 1.1;
    ctx.stroke();
  }
}

// Local-frame shape builders (piece points along +x)

/** One paper petal along +x from r0 to r1, w wide (also the UI press burst). */
export function petalPath(c: CanvasRenderingContext2D, r0: number, r1: number, w: number) {
  const wt = w, wb = w * 0.45;
  const tip = Math.max(r0 + wt * 0.5, r1 - wt / 2);
  c.moveTo(r0, -wb / 2);
  c.lineTo(tip, -wt / 2);
  c.arc(tip, 0, wt / 2, -Math.PI / 2, Math.PI / 2);
  c.lineTo(r0, wb / 2);
  c.closePath();
}

function bladePath(c: CanvasRenderingContext2D, r0: number, r1: number, halfAngle: number) {
  const t = Math.tan(halfAngle);
  c.moveTo(r0, -r0 * t);
  c.lineTo(r1, -r1 * t);
  c.lineTo(r1, r1 * t);
  c.lineTo(r0, r0 * t);
  c.closePath();
}



function circlePath(c: CanvasRenderingContext2D, x: number, r: number) {
  c.moveTo(x + r, 0);
  c.arc(x, 0, r, 0, Math.PI * 2);
}

function dropPath(c: CanvasRenderingContext2D, x: number, r: number) {
  c.moveTo(x - r * 2.6, 0);
  c.quadraticCurveTo(x - r * 0.6, -r * 1.05, x, -r);
  c.arc(x, 0, r, -Math.PI / 2, Math.PI / 2);
  c.quadraticCurveTo(x - r * 0.6, r * 1.05, x - r * 2.6, 0);
  c.closePath();
}

function starPath(c: CanvasRenderingContext2D, points: number, outer: number, inner: number) {
  for (let i = 0; i < points * 2; i++) {
    const a = (i / (points * 2)) * Math.PI * 2;
    const rr = i % 2 === 0 ? outer : inner;
    if (i === 0) c.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
    else c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  c.closePath();
}

const easeOut = (t: number) => 1 - (1 - t) * (1 - t);
const clamp01 = (t: number) => Math.max(0, Math.min(1, t));


/**
 * Each firework's current step, drawn once into a sprite: a step lasts 1/12 s
 * (stop-motion) but the overlay draws 60 times a second, and every piece is
 * two pattern fills and a stroke (in the show, 8–17 fireworks at once cost
 * ~20–30 ms a frame). Redrawn when the step changes (at the zoom of that
 * moment); between steps the sprite is scaled with the zoom, which the show's
 * camera changes every frame.
 */
interface StepSprite { c: HTMLCanvasElement; g: CanvasRenderingContext2D; step: number; px: number; dpr: number; half: number }
const sprites = new WeakMap<ActiveFirework, StepSprite>();
/** Past this many device px across, draw directly (a firework filling a zoomed-in screen). */
const SPRITE_MAX = 2048;

export function drawFirework(
  ctx: CanvasRenderingContext2D, fw: ActiveFirework, v: WorldToScreen,
) {
  const { spec } = fw;
  // Calm: it appears already open, fading in, then plays on from there
  const still = calm();
  let step = Math.floor((still ? Math.max(fw.age, spec.settleAt) : fw.age) / STEP);
  // Persistent: freeze on the settled frame (boil included) for good
  if (fw.persistent) step = Math.min(step, Math.ceil(spec.settleAt / STEP));
  const t = step * STEP; // stop-motion time
  if (!fw.persistent && t >= spec.endAt) return;
  const fade = still ? clamp01(fw.age / CALM_FADE) : 1;
  const cx = v.X(fw.x), cy = v.Y(fw.y), px = v.R(1);
  const dpr = ctx.getTransform().a || 1;
  // Room for the pieces, their boil and pop, and the keylines
  const half = Math.ceil(fireworkRadius(spec) * px * 1.2 + 4);
  if (half * 2 * dpr > SPRITE_MAX) {
    drawLayers(ctx, fade, () => drawPieces(ctx, fw, v, step, t));
    return;
  }
  let sp = sprites.get(fw);
  if (!sp || sp.step !== step || sp.dpr !== dpr || Math.abs(sp.px / px - 1) > 0.25) {
    if (!sp || sp.half < half || sp.dpr !== dpr) {
      // With headroom, so a zoom-in doesn't resize it every step
      const room = Math.min(Math.floor(SPRITE_MAX / 2 / dpr), Math.ceil(half * 1.25));
      const c = sp?.c ?? document.createElement("canvas");
      c.width = c.height = Math.ceil(room * 2 * dpr);
      sp = { c, g: c.getContext("2d")!, step, px, dpr, half: room };
      sprites.set(fw, sp);
    }
    Object.assign(sp, { step, px });
    const g = sp.g, h = sp.half;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, sp.c.width, sp.c.height);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    // The firework centred in the sprite; the patterns keep their screen place
    const local: WorldToScreen = { X: (x) => h + v.X(x) - cx, Y: (y) => h + v.Y(y) - cy, R: v.R };
    patternOrigin = { x: cx - h, y: cy - h };
    try { drawPieces(g, fw, local, step, t); } finally { patternOrigin = { x: 0, y: 0 }; }
  }
  const { c } = sp, h = sp.half * (px / sp.px);
  drawLayers(ctx, fade, () => ctx.drawImage(c, cx - h, cy - h, 2 * h, 2 * h));
}

function drawLayers(ctx: CanvasRenderingContext2D, fade: number, draw: () => void) {
  if (fade < 1) {
    ctx.save();
    ctx.globalAlpha *= fade;
    draw();
    ctx.restore();
  } else draw();
}

function drawPieces(ctx: CanvasRenderingContext2D, fw: ActiveFirework, v: WorldToScreen, step: number, t: number) {
  const { spec } = fw;

  const cx = v.X(fw.x), cy = v.Y(fw.y);
  const px = v.R(1);
  // Boil: tiny per-step wobble so it reads as hand-animated
  const boil = (a: number, b: number) => (hash01(spec.seed + step, a, b) - 0.5);
  // Pieces drop out one by one during the fade
  const alive = (a: number, b: number, last = false) => {
    if (fw.persistent || t < spec.fadeAt) return true;
    const dieAt = last ? spec.endAt - STEP : spec.fadeAt + hash01(spec.seed, a, b) * (spec.endAt - spec.fadeAt - STEP);
    return t < dieAt;
  };


  // ── Rings (outermost first so inner pieces sit on top) ────────────────────
  for (let gi = spec.rings.length - 1; gi >= 0; gi--) {
    const ring = spec.rings[gi];
    const p = clamp01((t - ring.delay) / ring.dur);
    if (p <= 0) continue;
    drawRing(ctx, ring, gi, easeOut(p), cx, cy, px, boil, alive);
  }

  // ── Centre ────────────────────────────────────────────────────────────────
  if (alive(99, 0, true)) {
    const c = spec.center;
    const pop = step === 0 ? 0.55 : step === 1 ? 1.18 : 1;
    const rad = c.radius * pop;
    drawCenter(ctx, c, cx, cy, px, rad, boil(98, 0) * 0.05);
  }

  // ── Accents ───────────────────────────────────────────────────────────────
  spec.accents.forEach((a, i) => {
    if (t < a.delay || !alive(200 + i, 0)) return;
    const age = t - a.delay;
    const pop = age < STEP ? 1.35 : 1;
    drawAccent(ctx, a, cx + v.R(a.x), cy - v.R(a.y), px, pop, boil(200 + i, 1) * 0.15);
  });
}

function drawCenter(
  ctx: CanvasRenderingContext2D, c: FireworkSpec["center"], cx: number, cy: number, px: number, rad: number, rot: number,
) {
  if (c.kind === "disc") {
    piece(ctx, cx, cy, rot, px, (g) => circlePath(g, 0, rad), c.fill);
    piece(ctx, cx, cy, rot, px, (g) => circlePath(g, 0, rad * 0.42), { ...c.fill, pattern: "plain", bg: c.core });
  } else if (c.kind === "rosette") {
    const n = 12;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rot;
      piece(ctx, cx, cy, a, px, (g) => petalPath(g, rad * 0.3, rad, rad * 0.42), c.fill);
    }
    piece(ctx, cx, cy, 0, px, (g) => circlePath(g, 0, rad * 0.34), { ...c.fill, pattern: "plain", bg: c.core });
  } else {
    piece(ctx, cx, cy, rot + Math.PI / 6, px, (g) => starPath(g, 6, rad, rad * 0.55), c.fill);
    piece(ctx, cx, cy, rot + Math.PI / 6, px, (g) => {
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        g.moveTo(0, 0);
        g.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
      }
    }, null);
  }
}

function drawRing(
  ctx: CanvasRenderingContext2D, ring: RingSpec, gi: number, p: number,
  cx: number, cy: number, px: number,
  boil: (a: number, b: number) => number,
  alive: (a: number, b: number) => boolean,
) {
  const slot = (Math.PI * 2) / ring.count;
  for (let i = 0; i < ring.count; i++) {
    if (!alive(gi, i)) continue;
    const a = ring.angle0 + i * slot + boil(gi, i) * 0.04;
    const fill = ring.fills[ringFillIndex(ring, i)];
    const short = ring.stagger > 0 && i % 2 === 1 ? 1 - ring.stagger : 1;
    const r1 = ring.r0 + (ring.r1 * short - ring.r0) * p;
    const jitter = 1 + boil(gi, i + 500) * 0.04;
    const draw = (build: (g: CanvasRenderingContext2D) => void, f: Fill | null = fill, outline = true) =>
      piece(ctx, cx, cy, a, px, build, f, outline);

    switch (ring.shape) {
      case "petal":
        draw((g) => petalPath(g, ring.r0, r1 * jitter, ring.width * (0.4 + 0.6 * p)));
        break;
      case "blade":
        draw((g) => bladePath(g, ring.r0, r1 * jitter, (slot * ring.width) / 2));
        break;
      case "dot":
        draw((g) => circlePath(g, r1 * jitter, ring.width * (0.5 + 0.5 * p)));
        break;
      case "drop":
        draw((g) => dropPath(g, r1 * jitter, ring.width));
        break;
      case "beads":
        draw((g) => {
          for (const [f, s] of [[0.55, 0.55], [0.78, 0.78], [1, 1]]) circlePath(g, r1 * f * jitter, ring.width * s);
        });
        break;
      case "ray": {
        // Thin coloured stroke with a tip dot
        ctx.beginPath();
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(-a);
        ctx.scale(px, px);
        ctx.moveTo(ring.r0, 0);
        ctx.lineTo(r1 * jitter, 0);
        ctx.restore();
        ctx.strokeStyle = fill.bg;
        ctx.lineWidth = Math.max(1.5, ring.width * px * 2.2);
        ctx.lineCap = "round";
        ctx.stroke();
        ctx.lineCap = "butt";
        draw((g) => circlePath(g, r1 * jitter, ring.width * 4),
          { ...fill, bg: fill.fg === fill.bg ? GOLD : fill.fg, pattern: "plain" });
        break;
      }
    }
  }
}

function drawAccent(
  ctx: CanvasRenderingContext2D, a: AccentSpec, sx: number, sy: number, px: number, pop: number, wob: number,
) {
  const s = a.size * pop;
  switch (a.kind) {
    case "star6":
      piece(ctx, sx, sy, a.angle + wob, px, (g) => starPath(g, 6, s, s * 0.5), a.fill);
      piece(ctx, sx, sy, a.angle + wob, px, (g) => {
        for (let i = 0; i < 6; i++) {
          const ang = (i / 6) * Math.PI * 2;
          g.moveTo(0, 0);
          g.lineTo(Math.cos(ang) * s, Math.sin(ang) * s);
        }
      }, null);
      break;
    case "hishi":
      piece(ctx, sx, sy, a.angle + wob, px, (g) => {
        g.moveTo(s, 0); g.lineTo(0, s * 0.8); g.lineTo(-s, 0); g.lineTo(0, -s * 0.8); g.closePath();
      }, a.fill);
      piece(ctx, sx, sy, a.angle + wob, px, (g) => {
        g.moveTo(-s, 0); g.lineTo(s, 0); g.moveTo(0, -s * 0.8); g.lineTo(0, s * 0.8);
      }, null);
      break;
    case "miniBurst":
      for (let i = 0; i < 8; i++) {
        const ang = a.angle + wob + (i / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(-ang);
        ctx.scale(px, px);
        ctx.moveTo(s * 0.25, 0);
        ctx.lineTo(s, 0);
        ctx.restore();
        ctx.strokeStyle = i % 2 ? a.fill.bg : a.fill.fg;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      piece(ctx, sx, sy, 0, px, (g) => circlePath(g, 0, s * 0.18), { ...a.fill, pattern: "plain", bg: GOLD }, false);
      break;
    case "dot":
      piece(ctx, sx, sy, 0, px, (g) => circlePath(g, 0, s), a.fill);
      break;
  }
}
