/**
 * Draws the game — shared by the sandbox and the live game.
 *
 * Everything is Canvas 2D in screen px from a `View` (world point at the
 * centre + px per world unit), plus two WebGL helpers: the star flames
 * (on their own canvas between the 2D layers, or offscreen and composited
 * in) and the warp layer (background art bent by the moth, on its own canvas
 * underneath). Call the layers in order:
 * guides → strings → silk → live fireworks → flames → swarm → moth.
 */

import { drawFirework, fireworkRadius, fireworkSettled, getWashiTile } from "../fireworks/drawFirework";
import { hashSeed } from "../fireworks/fireworkSpec";
import { drawFireButterfly } from "../fx/butterfly";
import { drawEmbers } from "../fx/embers";
import { drawFateString } from "../fx/fateString";
import { FlameLayer } from "../fx/flameLayer";
import { drawGlitter } from "../fx/glitter";
import { drawSpeedStreaks } from "../fx/speedStreaks";
import { hexToRgb } from "../fx/util";
import { drawLunaMoth } from "../fx/lunaMoth";
import { calm } from "../calm";
import { markDrop, shimmerPoint, traceProjectedCircle, type AvatarProjection } from "../fx/avatarProjection";
import { crackFrame } from "../fx/canvasCracks";
import { mothPose } from "../fx/mothAnimator";
import { FLAME_COLORS, SpectralClass, flameState } from "../fx/starFlame";
import { bendHalfWidth, rushOf, sampleStrength, speedFactor, tailTaper } from "../fx/wake";
import { MAX_WAKE, WarpLayer } from "../fx/warpLayer";
import { Vec, inGroup, nearestStar, silkPath, slingshotTier } from "../silk/silkRope";
import { isStarDone, revealTime } from "../sim/run";
import { World, knottedStars } from "../sim/world";
import { GameTuning } from "../tuning";
import { FxState, wakeLength } from "./fx";
import { gameDpr } from "./pixelRatio";

// ── Canvas text: the site's tokens (Type, Color) ────────────────────────────
// Every piece of text the game draws is JetBrains Mono, read once from the
// --font-mono token (next/font's family on <html>), with a plain fallback.
let monoFamily = "";
function mono(px: number): string {
  if (!monoFamily) {
    const css = typeof document !== "undefined" ? getComputedStyle(document.documentElement) : null;
    monoFamily = css?.getPropertyValue("--font-mono").trim() || css?.getPropertyValue("--font-jetbrains-mono").trim() || "monospace";
  }
  return `${px}px ${monoFamily}`;
}
/** Palette as canvas rgba (globals.css @theme). */
const GOLD = "255,208,59", TEXT = "255,244,227", FAINT = "161,143,170", MUTED = "201,184,196";

/** Camera: world point at the screen centre, px per world unit, screen size (CSS px). */
export interface View {
  scale: number;
  cx: number;
  cy: number;
  w: number;
  h: number;
}

export type ToScreen = { X: (x: number) => number; Y: (y: number) => number; R: (r: number) => number };

/** World → screen (y up in the world, down on screen). */
export function toScreen(v: View): ToScreen {
  return {
    X: (x) => (x - v.cx) * v.scale + v.w / 2,
    Y: (y) => -(y - v.cy) * v.scale + v.h / 2,
    R: (r) => r * v.scale,
  };
}

/** Is a world circle (x, y, r) at least partly on screen? */
export function onScreen(v: View, x: number, y: number, r: number): boolean {
  const hw = v.w / 2 / v.scale + r, hh = v.h / 2 / v.scale + r;
  return Math.abs(x - v.cx) <= hw && Math.abs(y - v.cy) <= hh;
}

/** Is a segment (with `pad` px of slack, e.g. its droop) possibly on screen? */
function segmentOnScreen(v: View, a: Vec, b: Vec, pad: number): boolean {
  const p = pad / v.scale;
  const minX = Math.min(a.x, b.x) - p, maxX = Math.max(a.x, b.x) + p;
  const minY = Math.min(a.y, b.y) - p, maxY = Math.max(a.y, b.y) + p;
  const hw = v.w / 2 / v.scale, hh = v.h / 2 / v.scale;
  return maxX >= v.cx - hw && minX <= v.cx + hw && maxY >= v.cy - hh && minY <= v.cy + hh;
}

/** Everything a frame needs. */
export interface RenderScene {
  world: World;
  fx: FxState;
  tuning: GameTuning;
  view: View;
  /** Flame colour per star (index-aligned with `world.stars`). */
  starClass: ArrayLike<SpectralClass>;
  /** WebGL helpers; null when WebGL isn't available (no flames / no warp). */
  flames: FlameLayer | null;
  warp: WarpLayer | null;
  /**
   * Moth / butterfly size multiplier, default 1. The game passes zoom ÷ its
   * default zoom, so they're mothSpan / bflySpan px at the default zoom and
   * keep their size relative to the stars when zoomed.
   */
  spriteScale?: number;
  /** The moth's own size multiplier when it differs (in his tank on the site). */
  mothScale?: number;
  /** The feed's projection on the moth and the butterfly (Avatars); none in the sandboxes. */
  proj?: { moth: AvatarProjection; bfly: AvatarProjection; line: AvatarProjection };
  /** The constellations' red strings, 0–1 (default 1): the finale's tour dims them under its own. */
  strings?: number;
}

function frame(s: RenderScene) {
  const v = s.view;
  return { w: s.world, f: s.world.flight, v, ...toScreen(v) };
}

/** Pale luna-green halo behind the moth. */
/** The moth is overlay (Story): his halo is signal; the projection treatment comes with Avatars. */
const MOTH_GLOW = [61, 189, 180] as const;
/**
 * The fast-flight ghost (owner's answer, 2026-11-25; built 2026-12-09): past
 * cruise, a faint copy of the moth a fixed GHOST_PX behind him on screen,
 * whatever the speed, fading in with the rush (cruise → thruster top).
 */
const GHOST_PX = 9, GHOST_ALPHA = 0.35;

/**
 * The background image: washi (or transparent, over the starfield) + settled
 * persistent fireworks. Built offscreen and only rebuilt when it changes — a
 * piece settles, art is cleared, the view moves. It's then drawn through the
 * warp shader. With nothing to show (no washi, no settled pieces — the live
 * game) there's no image and the warp canvas is just left blank.
 */
export interface ArtLayer {
  canvas: HTMLCanvasElement | null;
  key: string;
  /** Rebuilt since last uploaded to the warp layer. */
  fresh: boolean;
  /** The warp canvas has been blanked since the art went empty. */
  blank: boolean;
}

export const createArtLayer = (): ArtLayer => ({ canvas: null, key: "", fresh: false, blank: false });

export function updateArt(bg: ArtLayer, s: RenderScene) {
  const v = toScreen(s.view);
  const w = s.world;
  const dpr = gameDpr();
  const view = s.view;
  const t = s.tuning;
  const settled = w.run.fireworks.filter(fireworkSettled);
  if (!t.washi && settled.length === 0) {
    bg.canvas = null;
    bg.key = "";
    return;
  }
  bg.blank = false;

  const key = [
    settled.map((f) => f.id).join(","), t.washi,
    view.w, view.h, view.scale, view.cx, view.cy, dpr,
  ].join("|");
  if (bg.key === key && bg.canvas) return;
  bg.key = key;
  bg.fresh = true;

  const c = bg.canvas ?? document.createElement("canvas");
  bg.canvas = c;
  c.width = Math.round(view.w * dpr);
  c.height = Math.round(view.h * dpr);
  const g = c.getContext("2d")!;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (t.washi) {
    g.fillStyle = g.createPattern(getWashiTile(), "repeat")!;
    g.fillRect(0, 0, view.w, view.h);
  } else {
    g.clearRect(0, 0, view.w, view.h);
  }

  for (const fw of settled) {
    if (onScreen(view, fw.x, fw.y, fireworkRadius(fw.spec))) drawFirework(g, fw, v);
  }
}

const wakeBuf = new Float32Array(MAX_WAKE * 4);

/** Background art through the warp shader (call after `updateArt`). */
export function renderWarp(bg: ArtLayer, s: RenderScene) {
  const w = s.world, f = w.flight;
  const v = s.view;
  if (!s.warp) return;
  if (!bg.canvas) {
    if (!bg.blank) { s.warp.clear(); bg.blank = true; }
    return;
  }
  if (bg.fresh) { s.warp.setSource(bg.canvas); bg.fresh = false; }

  const X = (x: number) => (x - v.cx) * v.scale + v.w / 2;
  const Y = (y: number) => -(y - v.cy) * v.scale + v.h / 2;
  const t = s.tuning;
  const sp = Math.hypot(f.vel.x, f.vel.y);
  const on = t.warp && !calm(); // calm: the art holds still

  const len = wakeLength(s.fx, t);
  // Newest samples last; keep the most recent MAX_WAKE
  const samples = s.fx.wake.samples.slice(-MAX_WAKE);
  samples.forEach((sm, i) => {
    wakeBuf[i * 4] = X(sm.x);
    wakeBuf[i * 4 + 1] = Y(sm.y);
    wakeBuf[i * 4 + 2] = on ? sampleStrength(sm, w.time, len) : 0;
    wakeBuf[i * 4 + 3] = bendHalfWidth(sm, tailTaper(sm, w.time, len));
  });

  s.warp.render({
    width: v.w, height: v.h, dpr: gameDpr(),
    mothX: X(f.moth.x), mothY: Y(f.moth.y),
    dirX: sp > 1e-6 ? f.vel.x / sp : 0, dirY: sp > 1e-6 ? -f.vel.y / sp : -1,
    speed: on ? speedFactor(sp, t.boostMaxSpeed) : 1,
    strength: on ? t.warpStrength * (1 + 1.5 * s.fx.rush * s.fx.rush) : 0, // bigger past cruise
    time: w.time,
    wake: wakeBuf,
    wakeCount: samples.length,
  });
}

/**
 * Gameplay guides: the butterfly's reach around the moth, and a ring on the
 * star she'd go to (bright when it's in reach).
 */
export function drawGuides(ctx: CanvasRenderingContext2D, s: RenderScene) {
  const { w, f, X, Y, R } = frame(s);
  const silk = w.silk;
  let target = -1;
  let inReach = true;
  const latchRange = s.tuning.silk.latchRange;
  if (silk.phase === "follow") {
    const n = nearestStar(silk, w.stars, f.moth);
    target = n.star;
    inReach = latchRange <= 0 || n.gap <= latchRange;
  } else if (silk.phase === "flying" || silk.phase === "fetch") {
    target = silk.targetStar;
  }

  // Overlay, projected from the orb: the rings shimmer (and the pulse lights them)
  const ring = projectedRing(ctx, s);

  if (silk.phase === "follow" && latchRange > 0) {
    ctx.setLineDash([3, 5]);
    ctx.strokeStyle = inReach ? "rgba(255,170,80,0.35)" : "rgba(255,255,255,0.12)";
    ctx.lineWidth = 1;
    ring(X(f.moth.x), Y(f.moth.y), R(latchRange)); ctx.stroke();
    ctx.setLineDash([]);
  }

  const st = w.stars[target];
  if (st) {
    ctx.setLineDash([4, 5]);
    ctx.strokeStyle = inReach ? "rgba(255,170,80,0.75)" : "rgba(255,170,80,0.25)";
    ctx.lineWidth = 1.5;
    ring(X(st.x), Y(st.y), nodeRadius(R(st.r))); ctx.stroke();
    ctx.setLineDash([]);
  }
}

/** A star's node ring sits just outside the star (the star is real; the ring is overlay). */
const nodeRadius = (r: number) => r * 1.15 + 3;

/** Path a ring: shimmered when the scene is projected (the game), a plain arc otherwise (sandboxes). */
function projectedRing(ctx: CanvasRenderingContext2D, s: RenderScene) {
  const pl = s.proj?.line, span = Math.hypot(s.view.w, s.view.h);
  return (x: number, y: number, r: number, gap?: [number, number]): { x: number; y: number }[] => {
    if (pl) return traceProjectedCircle(ctx, x, y, r, pl, span, gap);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    return [];
  };
}

/**
 * How a star not lit yet asks for attention, read from the moth and the tie:
 * `prox` 0–1 warms as the moth nears (the stars the tie still needs stay at
 * least 0.6), `muted` marks another constellation's star while tying — the
 * silk only bends round it, so it must not pass for a target. Null once the
 * star is knotted, popped or finished.
 */
function starCue(s: RenderScene, i: number, knotted: Set<number>): { prox: number; muted: boolean } | null {
  const { w, f } = frame(s);
  const st = w.stars[i], silk = w.silk;
  if (knotted.has(i) || isStarDone(w.run, st, i)) return null;
  if (silk.phase === "anchored" && !inGroup(silk, w.stars, i)) return { prox: 0, muted: true };
  const near = s.tuning.silk.latchRange * 2.5;
  const gap = Math.max(0, Math.hypot(f.moth.x - st.x, f.moth.y - st.y) - st.r);
  const k = Math.max(0, 1 - gap / near);
  const needed = silk.phase === "anchored" ? 0.6 : 0;
  return { prox: Math.max(k * k * (3 - 2 * k), needed), muted: false };
}

/**
 * The star nodes (overlay, projected from the orb): a thin ring around each
 * star not lit yet. The star is real sky and stays untouched; the node asks
 * for attention. Faint and pale far off, it brightens and takes the star's
 * colour as the moth nears; while tying, other constellations' stars get a
 * faint grey dashed ring that never warms up. Shimmers, lights with the
 * pulse, and now and then drops out like the UI's lines.
 */
export function drawNodes(ctx: CanvasRenderingContext2D, s: RenderScene) {
  const { w, v, X, Y, R } = frame(s);
  const knotted = knottedStars(w);
  const ring = projectedRing(ctx, s);
  const pl = s.proj?.line;
  ctx.save();
  ctx.lineWidth = 1;
  w.stars.forEach((st, i) => {
    const r = nodeRadius(R(st.r));
    if (!onScreen(v, st.x, st.y, st.r * 1.5)) return;
    const cue = starCue(s, i, knotted);
    if (!cue) return;
    const [cr, cg, cb] = hexToRgb(FLAME_COLORS[s.starClass[i] ?? "G"][1]);
    const mix = (c: number) => Math.round(220 + (c - 220) * cue.prox);
    const rgb = cue.muted ? "200,200,210" : `${mix(cr)},${mix(cg)},${mix(cb)}`;
    // Dropouts: mostly a crack (a stretch of the ring goes, its code spills), else a flicker
    const drop = pl ? markDrop(`node:${i}`, 1000 + i, pl.time, pl.still, rgb) : { a: 1, crack: null };
    if (drop.a <= 0.01) return;
    ctx.globalAlpha = drop.a;
    const gap = drop.crack ? ([drop.crack.t0, drop.crack.t1] as [number, number]) : undefined;
    let pts: { x: number; y: number }[];
    if (cue.muted) {
      ctx.setLineDash([2, 4]);
      ctx.strokeStyle = `rgba(${rgb},0.16)`;
      pts = ring(X(st.x), Y(st.y), r, gap); ctx.stroke();
      ctx.setLineDash([]);
    } else {
      ctx.strokeStyle = `rgba(${rgb},${((0.14 + 0.5 * cue.prox) * 0.9).toFixed(3)})`;
      pts = ring(X(st.x), Y(st.y), r, gap); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    if (drop.crack) crackFrame(ctx, drop.crack, pts);
  });
  ctx.restore();
}

/**
 * While tying: how many of the constellation's stars are knotted, and a
 * marker at the screen edge toward each one still needed that's off screen,
 * and a label on any other constellation's star the silk is bent round.
 */
export function drawTieProgress(ctx: CanvasRenderingContext2D, s: RenderScene, names: Record<string, string> = {}) {
  const { w, v, X, Y, R } = frame(s);
  const silk = w.silk;
  if (silk.phase !== "anchored") return;
  // Latched on a finished star: that's a slingshot, not a tie — nothing to count
  if (silk.finished.includes(silk.targetStar)) return;
  const knotted = knottedStars(w);
  const group: number[] = [];
  w.stars.forEach((_, i) => { if (inGroup(silk, w.stars, i)) group.push(i); });
  const done = group.filter((i) => knotted.has(i)).length;

  const m = 26;
  for (const i of group) {
    const st = w.stars[i];
    if (knotted.has(i) || onScreen(v, st.x, st.y, 0)) continue;
    const dx = X(st.x) - v.w / 2, dy = Y(st.y) - v.h / 2;
    const t = Math.min((v.w / 2 - m) / Math.max(1e-6, Math.abs(dx)), (v.h / 2 - m) / Math.max(1e-6, Math.abs(dy)));
    ctx.save();
    ctx.translate(v.w / 2 + dx * t, v.h / 2 + dy * t);
    ctx.rotate(Math.atan2(dy, dx));
    const [r, g, b] = hexToRgb(FLAME_COLORS[s.starClass[i] ?? "G"][1]);
    ctx.strokeStyle = `rgba(${r},${g},${b},0.75)`;
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(-5, -6); ctx.lineTo(3, 0); ctx.lineTo(-5, 6); ctx.stroke();
    ctx.restore();
  }

  // Silk bent round another constellation's star: say whose it is, so a
  // loop that won't knot isn't a mystery
  ctx.save();
  ctx.font = mono(10);
  ctx.textAlign = "center";
  ctx.fillStyle = `rgba(${FAINT},0.95)`;
  for (const wr of silk.wraps) {
    const st = w.stars[wr.star];
    if (!st || inGroup(silk, w.stars, wr.star) || !onScreen(v, st.x, st.y, st.r)) continue;
    const g = st.group ?? "";
    ctx.fillText(`${(names[g] ?? g).toUpperCase()} · won't knot`, X(st.x), Y(st.y) - R(st.r) - 10);
  }
  ctx.restore();

  const name = silk.group ? names[silk.group] ?? silk.group : "";
  ctx.save();
  ctx.font = mono(10);
  ctx.textAlign = "center";
  ctx.fillStyle = done === group.length ? `rgba(${GOLD},0.95)` : `rgba(${MUTED},0.95)`;
  ctx.fillText(`${name.toUpperCase()}  ${done} / ${group.length} knotted`, v.w / 2, v.h - 76);
  ctx.restore();
}

/** The red string's colour (fateKnots RED #A4101C), for its spilled code. */
const STRING_RGB = "164,16,28";

/** Constellation lines — red string of fate, per constellation. */
export function drawStrings(ctx: CanvasRenderingContext2D, s: RenderScene) {
  const { w, v, X, Y, R } = frame(s);
  // Constellation lines — red string of fate. A faint hint until the
  // constellation is tied; once its fireworks fade they fade in.
  {
    // Projected from the orb: the red thread shimmers like the UI's lines
    const pl = s.proj?.line, span = Math.hypot(v.w, v.h);
    const jitter = pl ? (x: number, y: number) => shimmerPoint(x, y, pl, span) : undefined;
    // Strings run to each star's centre — the flame sits on top of the tie
    const width = Math.max(1.2, R(0.07));
    w.lines.forEach(({ a: i, b: j, group }, k) => {
      const at = revealTime(w.run, group);
      const reveal = at === null ? 0 : Math.max(0, Math.min(1, (w.time - at) / 1.2));
      const ease = reveal * reveal * (3 - 2 * reveal);
      // Projected: 90% like the UI's overlay, and now and then one drops out
      // (mostly a crack: a stretch goes and its code spills; else a flicker)
      const drop = pl ? markDrop(`string:${k}`, k, pl.time, pl.still, STRING_RGB) : { a: 1, crack: null };
      const alpha = (s.tuning.lineHint + (1 - s.tuning.lineHint) * ease) * (pl ? 0.9 * drop.a : 1) * (s.strings ?? 1);
      if (alpha <= 0.002) return;
      const a = w.stars[i], b = w.stars[j];
      if (!a || !b || !segmentOnScreen(v, a, b, R(Math.hypot(b.x - a.x, b.y - a.y)) * s.tuning.lineSag)) return;
      // End just inside each flame's bright core so the star sits on top
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
      const ea = a.r * 0.25, eb = b.r * 0.25;
      // No knots (owner, 2026-12-02: "take off all the knots")
      drawFateString(ctx,
        X(a.x + (dx / d) * ea), Y(a.y + (dy / d) * ea), X(b.x - (dx / d) * eb), Y(b.y - (dy / d) * eb),
        alpha, w.time, k, s.tuning.lineSag, width,
        null, 0, 0, jitter,
        drop.crack ? { t0: drop.crack.t0, t1: drop.crack.t1, frame: (pts) => crackFrame(ctx, drop.crack!, pts) } : undefined);
    });
  }
}

/** The silk (live, frozen, or burning on the firing run) and its knots. */
export function drawSilk(ctx: CanvasRenderingContext2D, s: RenderScene) {
  const { w, f } = frame(s);
  // Projected from the orb: her silk shimmers like the UI's lines
  const { X: X0, Y: Y0 } = frame(s);
  const span = Math.hypot(s.view.w, s.view.h);
  const pl = s.proj?.line;
  const XY = (x: number, y: number): [number, number] => pl ? shimmerPoint(X0(x), Y0(y), pl, span) : [X0(x), Y0(y)];
  const X = (x: number, y = 0) => XY(x, y)[0], Y = (y: number, x = 0) => XY(x, y)[1];
  const silk = w.silk;
  // Silk
  const path = silkPath(silk, w.stars, f.moth);
  const frozenN = silk.phase === "anchored" ? silk.frozen.length : silk.phase === "firing" ? path.length : 0;
  const stroke = (from: number, to: number, color: string, width: number) => {
    if (to - from < 2) return;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(X(path[from].x, path[from].y), Y(path[from].y, path[from].x));
    for (let i = from + 1; i < to; i++) ctx.lineTo(X(path[i].x, path[i].y), Y(path[i].y, path[i].x));
    ctx.stroke();
  };
  if (silk.phase === "firing") {
    // The silk burns up behind the butterfly as she runs it: gold ahead of
    // her, a short glowing burn front right behind, nothing after that
    const pts = silk.frozen;
    const cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
    const at = silk.fireDist;
    let k = cum.findIndex((c) => c >= at);
    if (k < 0) k = pts.length - 1;
    const b = silk.butterfly;
    // Unburnt silk ahead
    ctx.strokeStyle = "rgba(255,200,90,0.9)";
    ctx.lineWidth = 2;
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(X(b.x, b.y), Y(b.y, b.x));
    for (let i = k; i < pts.length; i++) ctx.lineTo(X(pts[i].x, pts[i].y), Y(pts[i].y, pts[i].x));
    ctx.stroke();
    // Burn front: the last stretch behind her glows and fades out
    const BURN = 2.2;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.lineCap = "round";
    let prev = { x: b.x, y: b.y }, travelled = 0;
    for (let i = k - 1; i >= 0 && travelled < BURN; i--) {
      const p = pts[i];
      const seg = Math.hypot(prev.x - p.x, prev.y - p.y);
      const f0 = travelled / BURN, f1 = Math.min(1, (travelled + seg) / BURN);
      const heat = 1 - (f0 + f1) / 2;
      ctx.strokeStyle = `rgba(255,${(120 + 110 * heat) | 0},${(40 + 120 * heat * heat) | 0},${(0.85 * heat).toFixed(3)})`;
      ctx.lineWidth = 1 + 2.2 * heat;
      ctx.beginPath(); ctx.moveTo(X(prev.x, prev.y), Y(prev.y, prev.x)); ctx.lineTo(X(p.x, p.y), Y(p.y, p.x)); ctx.stroke();
      travelled += seg;
      prev = p;
    }
    ctx.restore();
  } else if (silk.phase === "follow") {
    stroke(0, path.length, "rgba(255,120,140,0.25)", 1);
  } else {
    stroke(0, frozenN, "rgba(255,200,90,0.9)", 2);
    const taut = Math.min(1, silk.tension.stretch / Math.max(1, s.tuning.silk.restLength * 0.5));
    const g = Math.round(80 + 140 * taut), b = Math.round(110 + 110 * taut);
    stroke(Math.max(0, frozenN - 1), path.length, `rgba(255,${g},${b},0.95)`, 2 - taut);
  }

  // Knots
  for (const k of silk.knots) {
    ctx.strokeStyle = "rgba(255,220,120,1)";
    ctx.lineWidth = 1.5;
    for (const o of [-1, 1]) {
      ctx.beginPath(); ctx.arc(X(k.x, k.y) + o * 5, Y(k.y, k.x), 4.5, 0, Math.PI * 2); ctx.stroke();
    }
  }
}

/** Fireworks still playing (settled persistent ones live in the art layer). */
export function drawLiveFireworks(ctx: CanvasRenderingContext2D, s: RenderScene) {
  const { w, X, Y, R } = frame(s);
  // Fireworks still playing (settled persistent ones live in the art layer)
  for (const fw of w.run.fireworks)
    if (!fireworkSettled(fw) && onScreen(s.view, fw.x, fw.y, fireworkRadius(fw.spec))) drawFirework(ctx, fw, { X, Y, R });
}

/** The stars: one plasma flame each (WebGL, composited in). */
export function drawFlames(ctx: CanvasRenderingContext2D, s: RenderScene) {
  const { w, v, X, Y, R } = frame(s);
  const silk = w.silk;
  const knotted = knottedStars(w);
  // Star suns — the grounded look: continuous plasma (no stop-motion).
  // A quiet ball that wakes as the tie completes; a flare + swell on the chain
  // pop; finished stars (a firework in the art) stay active. Drawn above the
  // fireworks so the swell shows over the burst, under the butterfly / moth.
  // Needs WebGL; without it the stars are just their nodes (drawNodes).
  // The star is real sky: the overlay's cues (near, muted) are on its node, not on it.
  if (!s.flames) return;
  {
    const flames = s.flames;
    const progress = w.stars.map(() => 0);
    for (const w of silk.wraps) progress[w.star] = Math.max(progress[w.star], w.arc / (Math.PI * 2));
    flames.begin(v.w, v.h, gameDpr());
    // Sim time since last frame (0 while paused); each flame's clock advances
    // at its own speed — slow churn at rest, quick during the pop
    const dtFlame = Math.max(0, w.time - s.fx.flameLastT);
    s.fx.flameLastT = w.time;
    w.stars.forEach((st, i) => {
      // Finished = popped this run, charted before or kept in the art; knotted = tied, not yet popped
      const finished = isStarDone(w.run, st, i);
      const popped = w.run.popAt.get(i);
      const knotAt = w.run.knotAt.get(i);
      const state = flameState({
        progress: progress[i],
        // Knotted this run: hold as plasma filling the circle until the chain
        sinceKnot: knotted.has(i) ? (knotAt === undefined ? 1e6 : w.time - knotAt) : undefined,
        sincePop: popped === undefined ? undefined : w.time - popped,
        finished,
        blaze: s.tuning.tiedBlaze,
      });
      s.fx.flameClock[i] = (s.fx.flameClock[i] ?? 0) + dtFlame * state.speed;
      if (!onScreen(v, st.x, st.y, st.r * 3)) return;
      const cls = s.starClass[i] ?? "G";
      const seed = hashSeed(st.id);
      flames.draw({
        x: X(st.x), y: Y(st.y), radius: R(st.r), cls, state, seed: (seed % 1000) / 10, time: s.fx.flameClock[i],
      });
    });
    if (!flames.direct) ctx.drawImage(flames.canvas, 0, 0, v.w, v.h);
  }
}

/** The live game's speed warp: projection streaks along the wake (fx/speedStreaks). */
export function drawStreaks(ctx: CanvasRenderingContext2D, s: RenderScene) {
  if (!s.tuning.streaks) return;
  const { w, X, Y } = frame(s);
  drawSpeedStreaks(ctx, s.fx.wake.samples, X, Y, w.time, wakeLength(s.fx, s.tuning), s.tuning.streakStrength, w.time, calm());
}

/** Glitter trail, embers and the fire butterfly. */
export function drawSwarm(ctx: CanvasRenderingContext2D, s: RenderScene) {
  const { w, X, Y, R } = frame(s);
  const silk = w.silk;
  // Glitter along the wake (crisp, above the warped background)
  drawGlitter(ctx, s.fx.glitter, X, Y, w.time);

  // Butterfly (embers / smoke under her)
  drawEmbers(ctx, s.fx.embers, X, Y, R);
  const b = silk.butterfly;
  drawFireButterfly(ctx, X(b.x), Y(b.y), s.tuning.bflySpan * (s.spriteScale ?? 1), mothPose(s.fx.bflyAnim), { time: w.time, intensity: s.fx.bflyFire }, s.proj?.bfly);
}

/** The moth and its glow. */
export function drawMoth(ctx: CanvasRenderingContext2D, s: RenderScene) {
  const { f, X, Y } = frame(s);
  // Moth glow: a soft cool halo behind the moth, a little brighter with
  // speed so it swells on the thruster
  if (s.tuning.mothGlow > 0) {
    const tint = MOTH_GLOW;
    const sf = speedFactor(Math.hypot(f.vel.x, f.vel.y), s.tuning.boostMaxSpeed);
    const gr = s.tuning.mothSpan * (s.mothScale ?? s.spriteScale ?? 1) * (1.0 + 0.4 * sf);
    const gx = X(f.moth.x), gy = Y(f.moth.y);
    const peak = (0.22 + 0.14 * sf) * s.tuning.mothGlow;
    // Bell-curve falloff (many stops) so there's no visible rim, just a haze
    const glow = ctx.createRadialGradient(gx, gy, 0, gx, gy, gr);
    for (let i = 0; i <= 10; i++) {
      const f = i / 10;
      const a = peak * Math.exp(-f * f * 4.5) * (1 - f * f * f); // gaussian, pinned to 0 at the edge
      glow.addColorStop(f, `rgba(${tint[0]},${tint[1]},${tint[2]},${a.toFixed(4)})`);
    }
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(gx, gy, gr, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }


  const mx = X(f.moth.x), my = Y(f.moth.y);
  const span = s.tuning.mothSpan * (s.mothScale ?? s.spriteScale ?? 1), pose = mothPose(s.fx.mothAnim);

  // The ghost, behind him (calm: none). Plain art: the projection's own state isn't stepped twice
  const sp = Math.hypot(f.vel.x, f.vel.y);
  const rush = rushOf(sp, s.tuning.maxSpeed, s.tuning.boostMaxSpeed);
  if (rush > 0.02 && !calm()) {
    const bx = X(f.moth.x - f.vel.x / sp) - mx, by = Y(f.moth.y - f.vel.y / sp) - my;
    const bl = Math.hypot(bx, by) || 1;
    ctx.save();
    ctx.globalAlpha *= GHOST_ALPHA * Math.pow(rush, 1.4);
    drawLunaMoth(ctx, mx + (bx / bl) * GHOST_PX, my + (by / bl) * GHOST_PX, span, pose);
    ctx.restore();
  }

  // Moth
  drawLunaMoth(ctx, mx, my, span, pose, s.proj?.moth);
}

/**
 * Slingshot wind-up (HUD), bottom-centre, while the silk holds a finished
 * star: three pips, the next one filling as a ring. Sits where the
 * old thruster bar did (the bar is gone: the trail shows boost).
 */
export function drawSlingshot(ctx: CanvasRenderingContext2D, s: RenderScene) {
  const sl = slingshotTier(s.world.silk);
  if (sl.star < 0) return;
  const v = s.view;
  const bw = 220, h = 7;
  const x = (v.w - bw) / 2, y = v.h - 52;
  for (let i = 0; i < 3; i++) {
    const px = x + bw + 18 + i * 16, py = y + h / 2;
    ctx.beginPath(); ctx.arc(px, py, 5, 0, Math.PI * 2);
    ctx.fillStyle = i < sl.tier ? `rgba(${GOLD},0.95)` : `rgba(${TEXT},0.12)`;
    ctx.fill();
    if (i === sl.tier && sl.tier < 3) {
      ctx.beginPath(); ctx.arc(px, py, 7, -Math.PI / 2, -Math.PI / 2 + sl.progress * Math.PI * 2);
      ctx.strokeStyle = `rgba(${GOLD},0.8)`; ctx.lineWidth = 1.5; ctx.stroke();
    }
  }
  ctx.font = mono(10);
  ctx.fillStyle = sl.tier > 0 ? `rgba(${GOLD},0.95)` : `rgba(${MUTED},0.95)`;
  ctx.fillText(sl.tier > 0 ? "SLINGSHOT — let go to launch" : "SLINGSHOT — wrap to wind up", x + bw + 10, y - 6);
}
