"use client";

import { onPulse, pulseDelay } from "@/components/shared/lib/projection";
import { prefersReducedMotion } from "@/components/shared/lib/motion";

/**
 * The projection cracking (Projection, owner's direction 2026-11-24): instead
 * of only flickering, a piece of the overlay sometimes breaks. A stretch of a
 * frame's side, a corner tick or a rail moon drops out and its "code" spills
 * out of the gap: 0s and 1s with now and then an alchemical or planetary
 * symbol, in the colour of what broke, tumbling down and fading. The gap
 * stays open until the pulse ring from the orb reaches it; then the code
 * streams back from where it fell, each piece rebuilding its bit of the line.
 * Text never cracks.
 *
 * One fixed canvas over the page draws it all; its loop runs only while
 * something is cracked. Calm: no cracks (Projection doesn't call these).
 */

// ── Glyphs ────────────────────────────────────────────────────────────────

/** Planetary symbols (also the alchemical metals: ☉ gold, ☽ silver, ☿ mercury, ♀ copper, ♂ iron, ♃ tin, ♄ lead), salt, spirit. */
const SYMBOLS = ["☉", "☽", "☿", "♀", "♂", "♃", "♄", "⊕", "⊖", "✶"];
/** The four elements, drawn (fonts rarely carry the alchemical block): fire, water, air, earth. */
type Element = "fire" | "water" | "air" | "earth";
const ELEMENTS: Element[] = ["fire", "water", "air", "earth"];
type Glyph = { text: string } | { element: Element };

function pickGlyph(): Glyph {
  const r = Math.random();
  if (r < 0.72) return { text: Math.random() < 0.5 ? "0" : "1" };
  if (r < 0.86) return { element: ELEMENTS[Math.floor(Math.random() * 4)] };
  return { text: SYMBOLS[Math.floor(Math.random() * SYMBOLS.length)] };
}

// ── State ─────────────────────────────────────────────────────────────────

interface Bit {
  glyph: Glyph;
  /** Where it belongs, relative to the host's top-left (px). */
  hx: number;
  hy: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vr: number;
  age: number;
  life: number;
  /** Rebuilding: flight from (fx, fy) back home. */
  fx: number;
  fy: number;
  back: number; // 0 … 1, −1 while falling
  delay: number; // s before it starts back
  home: boolean;
}

type Side = "Top" | "Right" | "Bottom" | "Left";

interface Crack {
  host: HTMLElement;
  /** A side of the host's border, or a whole mark (a tick, a moon). */
  side: Side | null;
  mark: HTMLElement | null;
  /** The gap along the side (px from its start). */
  g0: number;
  g1: number;
  color: string; // rgb "r,g,b"
  lineAlpha: number;
  bits: Bit[];
  rebuilding: boolean;
  timer: number;
  restore: () => void;
}

const cracks = new Set<Crack>();
let canvas: HTMLCanvasElement | null = null;
let ctx: CanvasRenderingContext2D | null = null;
let raf = 0;
let last = 0;
let offPulse: (() => void) | null = null;
let font = "";

/** At most this many cracks open at once; past it, dropouts flicker instead. */
const MAX_OPEN = 3;
const GRAVITY = 260; // px/s²
const PITCH = 7; // px of line per glyph
const BACK = 0.45; // s for a glyph to fly home

// ── Colour: any CSS colour → "r,g,b" + alpha, via a 1px canvas ─────────────

const colorCache = new Map<string, [string, number]>();
let probe: CanvasRenderingContext2D | null = null;
function rgbOf(css: string): [string, number] {
  const hit = colorCache.get(css);
  if (hit) return hit;
  probe ??= document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  let out: [string, number] = ["61,189,180", 1];
  if (probe) {
    probe.clearRect(0, 0, 1, 1);
    probe.fillStyle = "#000";
    probe.fillStyle = css;
    probe.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = probe.getImageData(0, 0, 1, 1).data;
    if (a > 0) out = [`${r},${g},${b}`, a / 255]; // getImageData is not premultiplied
  }
  colorCache.set(css, out);
  return out;
}

// ── The layer ─────────────────────────────────────────────────────────────

function ensureLayer() {
  if (canvas) return;
  canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  canvas.id = "projection-debris";
  Object.assign(canvas.style, { position: "fixed", inset: "0", width: "100vw", height: "100vh", pointerEvents: "none", zIndex: "45" });
  document.body.appendChild(canvas);
  ctx = canvas.getContext("2d");
  const css = getComputedStyle(document.documentElement);
  const fam = css.getPropertyValue("--font-mono").trim() || css.getPropertyValue("--font-jetbrains-mono").trim() || "monospace";
  font = `10px ${fam}`;
  offPulse = onPulse(rebuildAll);
}

function resize() {
  if (!canvas || !ctx) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.round(window.innerWidth * dpr), h = Math.round(window.innerHeight * dpr);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function run() {
  if (raf) return;
  last = performance.now();
  const step = (now: number) => {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    draw(dt);
    raf = cracks.size ? requestAnimationFrame(step) : 0;
    if (!raf && ctx && canvas) ctx.clearRect(0, 0, canvas.width, canvas.height);
  };
  raf = requestAnimationFrame(step);
}

// ── Geometry of a side ────────────────────────────────────────────────────

/** A side as a line in viewport px: start, unit direction, length, outward normal. */
function sideLine(r: DOMRect, side: Side) {
  switch (side) {
    case "Top": return { x: r.left, y: r.top + 0.5, dx: 1, dy: 0, len: r.width, nx: 0, ny: -1 };
    case "Bottom": return { x: r.left, y: r.bottom - 0.5, dx: 1, dy: 0, len: r.width, nx: 0, ny: 1 };
    case "Left": return { x: r.left + 0.5, y: r.top, dx: 0, dy: 1, len: r.height, nx: -1, ny: 0 };
    case "Right": return { x: r.right - 0.5, y: r.top, dx: 0, dy: 1, len: r.height, nx: 1, ny: 0 };
  }
}

function spill(hx: number, hy: number, nx: number, ny: number): Bit {
  const speed = 20 + Math.random() * 50;
  return {
    glyph: pickGlyph(), hx, hy, x: 0, y: 0,
    vx: nx * speed + (Math.random() - 0.5) * 40,
    vy: ny * speed + (Math.random() - 0.5) * 30 - 10,
    rot: (Math.random() - 0.5) * 0.4, vr: (Math.random() - 0.5) * 3,
    age: 0, life: 1.4 + Math.random() * 1.2,
    fx: 0, fy: 0, back: -1, delay: 0, home: false,
  };
}

// ── Cracking ──────────────────────────────────────────────────────────────

/**
 * Crack a stretch of one side of `host`'s border. False when it can't (no
 * line there, round, off screen), so the caller flickers instead.
 */
export function crackSide(host: HTMLElement, side: Side): boolean {
  if (cracks.size >= MAX_OPEN) return false;
  if (prefersReducedMotion() || [...cracks].some((c) => c.host === host)) return false;
  const cs = getComputedStyle(host);
  if (cs[`border${side}Width`] === "0px" || parseFloat(cs.borderTopLeftRadius) > 4) return false;
  const r = host.getBoundingClientRect();
  if (!onScreen(r)) return false;
  const line = sideLine(r, side);
  if (line.len < 40) return false;
  const glen = Math.min(90, Math.max(16, line.len * (0.12 + Math.random() * 0.22)));
  const g0 = 8 + Math.random() * (line.len - glen - 16), g1 = g0 + glen;
  const [color, lineAlpha] = rgbOf(cs[`border${side}Color`]);
  const prop = `border${side}Color` as const;
  host.style[prop] = "transparent"; // the canvas draws the side, broken, until it's rebuilt
  const bits: Bit[] = [];
  for (let s = g0 + PITCH / 2; s < g1; s += PITCH) {
    const b = spill(line.x - r.left + line.dx * s, line.y - r.top + line.dy * s, line.nx, line.ny);
    bits.push(b);
  }
  add({ host, side, mark: null, g0, g1, color, lineAlpha, bits, rebuilding: false, timer: 0, restore: () => (host.style[prop] = "") });
  return true;
}

/** Crack a whole mark (a corner tick, a rail moon): it vanishes and spills a few bits. */
export function crackMark(host: HTMLElement, mark: HTMLElement): boolean {
  if (cracks.size >= MAX_OPEN) return false;
  if (prefersReducedMotion() || [...cracks].some((c) => c.mark === mark)) return false;
  const r = mark.getBoundingClientRect(), hr = host.getBoundingClientRect();
  if (!onScreen(r) || !r.width) return false;
  const cs = getComputedStyle(mark);
  const src = cs.borderTopWidth !== "0px" ? cs.borderTopColor : cs.borderLeftWidth !== "0px" ? cs.borderLeftColor : cs.color;
  const [color, lineAlpha] = rgbOf(src);
  const n = Math.max(2, Math.min(5, Math.round((r.width + r.height) / 6)));
  const bits: Bit[] = [];
  for (let i = 0; i < n; i++) {
    const hx = r.left - hr.left + Math.random() * r.width, hy = r.top - hr.top + Math.random() * r.height;
    bits.push(spill(hx, hy, (Math.random() - 0.5) * 1.2, -0.3));
  }
  const prev = mark.style.visibility;
  mark.style.visibility = "hidden";
  add({ host, side: null, mark, g0: 0, g1: 0, color, lineAlpha, bits, rebuilding: false, timer: 0, restore: () => (mark.style.visibility = prev) });
  return true;
}

/** Mend every crack on `host` at once (it's unmounting or moving away). */
export function healHost(host: HTMLElement) {
  for (const c of cracks) if (c.host === host) finish(c);
}

function onScreen(r: DOMRect) {
  return r.bottom > 0 && r.right > 0 && r.top < window.innerHeight && r.left < window.innerWidth;
}

function add(c: Crack) {
  ensureLayer();
  const r = c.host.getBoundingClientRect();
  for (const b of c.bits) {
    b.x = r.left + b.hx;
    b.y = r.top + b.hy;
  }
  cracks.add(c);
  // No pulse within 15 s (a hidden tab, calm switched on): mend anyway
  c.timer = window.setTimeout(() => rebuild(c), 15000);
  run();
}

// ── Rebuilding: on the pulse ──────────────────────────────────────────────

function rebuildAll() {
  for (const c of cracks) {
    if (c.rebuilding) continue;
    const r = c.host.getBoundingClientRect();
    const b = c.bits[Math.floor(c.bits.length / 2)];
    const ms = b ? pulseDelay(r.left + b.hx, r.top + b.hy) : 0;
    clearTimeout(c.timer);
    c.timer = window.setTimeout(() => rebuild(c), ms);
  }
}

function rebuild(c: Crack) {
  if (!cracks.has(c) || c.rebuilding) return;
  clearTimeout(c.timer);
  c.rebuilding = true;
  // The bits stream back in order along the gap, from where they fell
  c.bits.forEach((b, i) => {
    b.fx = b.x;
    b.fy = b.y;
    b.back = 0;
    b.delay = (i / Math.max(1, c.bits.length)) * 0.18 + Math.random() * 0.05;
  });
  c.timer = window.setTimeout(() => finish(c), 2000); // safety
}

function finish(c: Crack) {
  clearTimeout(c.timer);
  c.restore();
  cracks.delete(c);
}

// ── Drawing ───────────────────────────────────────────────────────────────

const ease = (t: number) => t * t * (3 - 2 * t);

function draw(dt: number) {
  resize();
  if (!ctx || !canvas) return;
  ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
  ctx.font = font;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const c of [...cracks]) {
    const r = c.host.getBoundingClientRect();
    if (c.side) drawBrokenSide(c, r);
    let allHome = c.rebuilding;
    for (const b of c.bits) {
      const hx = r.left + b.hx, hy = r.top + b.hy;
      let a: number;
      if (!c.rebuilding) {
        // Falling: tumble and fade out
        b.age += dt;
        b.vy += GRAVITY * dt;
        b.vx *= Math.pow(0.6, dt);
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.rot += b.vr * dt;
        a = Math.max(0, 1 - Math.max(0, b.age / b.life - 0.45) / 0.55);
      } else if (!b.home) {
        // Rebuilding: fly home, fading back in
        b.delay -= dt;
        if (b.delay > 0) a = Math.max(0, 1 - Math.max(0, b.age / b.life - 0.45) / 0.55);
        else {
          b.back = Math.min(1, b.back + dt / BACK);
          const k = ease(b.back);
          b.x = b.fx + (hx - b.fx) * k;
          b.y = b.fy + (hy - b.fy) * k;
          b.rot *= 1 - k;
          a = 0.35 + 0.65 * k;
          if (b.back >= 1) b.home = true;
        }
        if (!b.home) allHome = false;
      } else a = 0;
      if (a > 0.01) drawGlyph(ctx, b, c.color, a);
    }
    if (allHome) finish(c);
  }
}

/** The side with its gap: the two ends, jagged where it broke, and the bits already rebuilt. */
function drawBrokenSide(c: Crack, r: DOMRect) {
  const g = ctx!;
  const L = sideLine(r, c.side!);
  const at = (s: number, off = 0) => [L.x + L.dx * s + L.nx * off, L.y + L.dy * s + L.ny * off] as const;
  g.save();
  g.strokeStyle = `rgba(${c.color},${(c.lineAlpha * 0.9).toFixed(3)})`; // under the UI's 90%
  g.lineWidth = 1;
  g.beginPath();
  const seg = (s0: number, s1: number) => {
    if (s1 <= s0) return;
    g.moveTo(...at(s0));
    g.lineTo(...at(s1));
  };
  seg(0, c.g0);
  seg(c.g1, L.len);
  // Jagged ends: a splinter at each break
  g.moveTo(...at(c.g0));
  g.lineTo(...at(c.g0 + 3, 2));
  g.moveTo(...at(c.g1));
  g.lineTo(...at(c.g1 - 3, -2));
  // Rebuilt bits
  for (const b of c.bits) {
    if (!b.home) continue;
    const s = L.dx ? b.hx - (L.x - r.left) : b.hy - (L.y - r.top);
    seg(Math.max(c.g0, s - PITCH / 2), Math.min(c.g1, s + PITCH / 2));
  }
  g.stroke();
  g.restore();
}

function drawGlyph(g: CanvasRenderingContext2D, b: Bit, color: string, a: number) {
  g.save();
  g.translate(b.x, b.y);
  g.rotate(b.rot);
  g.globalAlpha = a * 0.9;
  g.fillStyle = g.strokeStyle = `rgb(${color})`;
  if ("text" in b.glyph) g.fillText(b.glyph.text, 0, 0);
  else {
    // △ fire, ▽ water; air and earth add the bar
    const up = b.glyph.element === "fire" || b.glyph.element === "air";
    const s = 3.6, d = up ? 1 : -1;
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(0, -s * d);
    g.lineTo(s * 0.9, s * 0.75 * d);
    g.lineTo(-s * 0.9, s * 0.75 * d);
    g.closePath();
    if (b.glyph.element === "air" || b.glyph.element === "earth") {
      g.moveTo(-s * 0.85, 0.5 * d);
      g.lineTo(s * 0.85, 0.5 * d);
    }
    g.stroke();
  }
  g.restore();
}

/** Tear the layer down (tests / HMR). */
export function disposeDebris() {
  for (const c of cracks) finish(c);
  cancelAnimationFrame(raf);
  raf = 0;
  offPulse?.();
  offPulse = null;
  canvas?.remove();
  canvas = null;
  ctx = null;
}

// Dev: crack things on demand from the console (window.__debris)
if (process.env.NODE_ENV !== "production" && typeof window !== "undefined") {
  Object.assign(window, { __debris: { crackSide, crackMark, cracks } });
}
