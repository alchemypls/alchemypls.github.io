"use client";

import { ECHO_MS, echoPulse, onPulse, pulseDelay } from "@/components/shared/lib/projection";
import { prefersReducedMotion } from "@/components/shared/lib/motion";

/**
 * The projection cracking (Projection, owner's direction 2026-11-24): instead
 * of only flickering, a piece of the overlay sometimes breaks. A stretch of a
 * frame's side, a corner tick or a rail moon drops out and its "code" spills
 * out of the gap: small, soft, noisy 0s and 1s with now and then an
 * alchemical or planetary symbol, in the colour of what broke, tumbling down
 * and fading out. The gap stays open until the pulse comes, and the pulse
 * repairs it in two passes: the ring rebuilds the missing shape in code
 * (scrambling 0s and 1s laid along the gap), and a quick echo ring right
 * behind it restores the line. Text never cracks.
 *
 * One fixed canvas over the page draws it all; its loop runs only while
 * something is cracked or still falling. Calm: no cracks (Projection doesn't
 * call these).
 */

// ── Glyphs ────────────────────────────────────────────────────────────────

/** Planetary symbols (also the alchemical metals: ☉ gold, ☽ silver, ☿ mercury, ♀ copper, ♂ iron, ♃ tin, ♄ lead), salt, spirit. */
const SYMBOLS = ["☉", "☽", "☿", "♀", "♂", "♃", "♄", "⊕", "⊖", "✶"];
/** The four elements, drawn (fonts rarely carry the alchemical block): fire, water, air, earth. */
type Element = "fire" | "water" | "air" | "earth";
const ELEMENTS: Element[] = ["fire", "water", "air", "earth"];
type Glyph = { text: string } | { element: Element };

const binary = (): Glyph => ({ text: Math.random() < 0.5 ? "0" : "1" });
function pickGlyph(): Glyph {
  const r = Math.random();
  if (r < 0.72) return binary();
  if (r < 0.86) return { element: ELEMENTS[Math.floor(Math.random() * 4)] };
  return { text: SYMBOLS[Math.floor(Math.random() * SYMBOLS.length)] };
}

// ── State ─────────────────────────────────────────────────────────────────

/** A falling bit of code (viewport px). */
interface Bit {
  glyph: Glyph;
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vr: number;
  age: number;
  life: number;
  color: string;
}

/** A bit of code laid in the gap by the first repair pass (host-relative px). */
interface Cell {
  glyph: Glyph;
  hx: number;
  hy: number;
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
  color: string; // "r,g,b"
  lineAlpha: number;
  /** Where the code goes when it's rebuilt (host-relative px). */
  cells: Cell[];
  /** open → coded (the first pass rebuilt it in code) → restored by the echo. */
  state: "open" | "coded";
  /** When it broke (ms): a pulse right after doesn't repair it, so the gap is seen. */
  born: number;
  timers: number[];
  restore: () => void;
}

const cracks = new Set<Crack>();
const bits: Bit[] = [];
let canvas: HTMLCanvasElement | null = null;
let ctx: CanvasRenderingContext2D | null = null;
let raf = 0;
let last = 0;
let offPulse: (() => void) | null = null;
let font = "";

/** At most this many cracks open at once; past it, dropouts flicker instead. */
const MAX_OPEN = 3;
/** A crack stays open at least this long (ms) before a pulse may repair it. */
const MIN_OPEN_MS = 1500;
const GRAVITY = 220; // px/s²
const PITCH = 5; // px of line per bit of code
const GLYPH_PX = 7;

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
  font = `${GLYPH_PX}px ${fam}`;
  offPulse = onPulse(repairAll);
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
    const dt = Math.max(0, Math.min(0.1, (now - last) / 1000));
    last = now;
    draw(dt);
    raf = cracks.size || bits.length ? requestAnimationFrame(step) : 0;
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

function spill(x: number, y: number, nx: number, ny: number, color: string) {
  const speed = 15 + Math.random() * 40;
  bits.push({
    glyph: pickGlyph(), x, y,
    vx: nx * speed + (Math.random() - 0.5) * 34,
    vy: ny * speed + (Math.random() - 0.5) * 24 - 8,
    rot: (Math.random() - 0.5) * 0.4, vr: (Math.random() - 0.5) * 3,
    age: 0, life: 1.1 + Math.random() * 1.1, color,
  });
}

// ── Cracking ──────────────────────────────────────────────────────────────

/**
 * Crack a stretch of one side of `host`'s border. False when it can't (no
 * line there, round, off screen, too many open), so the caller flickers.
 */
export function crackSide(host: HTMLElement, side: Side): boolean {
  if (!canCrack() || [...cracks].some((c) => c.host === host)) return false;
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
  host.style[prop] = "transparent"; // the canvas draws the side, broken, until it's restored
  const cells: Cell[] = [];
  for (let s = g0 + PITCH / 2; s < g1; s += PITCH) {
    const hx = line.x - r.left + line.dx * s, hy = line.y - r.top + line.dy * s;
    cells.push({ glyph: binary(), hx, hy });
    spill(r.left + hx, r.top + hy, line.nx, line.ny, color);
  }
  add({ host, side, mark: null, g0, g1, color, lineAlpha, cells, state: "open", born: performance.now(), timers: [], restore: () => (host.style[prop] = "") });
  return true;
}

/** Crack a whole mark (a corner tick, a rail moon): it vanishes and spills a few bits. */
export function crackMark(host: HTMLElement, mark: HTMLElement): boolean {
  if (!canCrack() || [...cracks].some((c) => c.mark === mark)) return false;
  const r = mark.getBoundingClientRect(), hr = host.getBoundingClientRect();
  if (!onScreen(r) || !r.width) return false;
  const cs = getComputedStyle(mark);
  const src = cs.borderTopWidth !== "0px" ? cs.borderTopColor : cs.borderLeftWidth !== "0px" ? cs.borderLeftColor : cs.color;
  const [color, lineAlpha] = rgbOf(src);
  // Code fills the mark's box on the first pass, a bit per 5px cell
  const cells: Cell[] = [];
  const cols = Math.max(1, Math.round(r.width / PITCH)), rows = Math.max(1, Math.round(r.height / PITCH));
  for (let i = 0; i < cols; i++)
    for (let j = 0; j < rows; j++)
      cells.push({ glyph: binary(), hx: r.left - hr.left + (i + 0.5) * (r.width / cols), hy: r.top - hr.top + (j + 0.5) * (r.height / rows) });
  for (let i = 0, n = Math.max(2, Math.min(6, cells.length + 1)); i < n; i++)
    spill(r.left + Math.random() * r.width, r.top + Math.random() * r.height, (Math.random() - 0.5) * 1.2, -0.3, color);
  const prev = mark.style.visibility;
  mark.style.visibility = "hidden";
  add({ host, side: null, mark, g0: 0, g1: 0, color, lineAlpha, cells, state: "open", born: performance.now(), timers: [], restore: () => (mark.style.visibility = prev) });
  return true;
}

/** Mend every crack on `host` at once (it's unmounting). */
export function healHost(host: HTMLElement) {
  for (const c of cracks) if (c.host === host) finish(c);
}

const canCrack = () => !prefersReducedMotion() && cracks.size < MAX_OPEN;

function onScreen(r: DOMRect) {
  return r.bottom > 0 && r.right > 0 && r.top < window.innerHeight && r.left < window.innerWidth;
}

function add(c: Crack) {
  ensureLayer();
  cracks.add(c);
  // No pulse within 15 s (a hidden tab, calm switched on): mend anyway
  c.timers.push(window.setTimeout(() => finish(c), 15000));
  run();
}

// ── Repair: the pulse, then its echo ──────────────────────────────────────

function repairAll() {
  if (!cracks.size) return;
  echoPulse(); // something to repair: the pulse makes two passes
  for (const c of cracks) {
    if (c.state !== "open" || performance.now() - c.born < MIN_OPEN_MS) continue;
    const r = c.host.getBoundingClientRect();
    const mid = c.cells[Math.floor(c.cells.length / 2)];
    const ms = mid ? pulseDelay(r.left + mid.hx, r.top + mid.hy) : 0;
    c.timers.push(window.setTimeout(() => (c.state = "coded"), ms)); // 1st pass: the shape, in code
    c.timers.push(window.setTimeout(() => finish(c), ms + ECHO_MS)); // 2nd: restored
  }
}

function finish(c: Crack) {
  c.timers.forEach(clearTimeout);
  if (!cracks.delete(c)) return;
  c.restore();
}

// ── Drawing ───────────────────────────────────────────────────────────────

const jitter = (amp: number) => (Math.random() - 0.5) * amp;

function draw(dt: number) {
  resize();
  if (!ctx) return;
  const g = ctx;
  g.clearRect(0, 0, window.innerWidth, window.innerHeight);
  g.font = font;
  g.textAlign = "center";
  g.textBaseline = "middle";

  for (const c of cracks) {
    const r = c.host.getBoundingClientRect();
    if (c.side) drawBrokenSide(c, r);
    // 1st repair pass: the gap rebuilt in code, scrambling as it settles
    if (c.state === "coded") {
      for (const cell of c.cells) {
        if (Math.random() < 0.25) cell.glyph = binary();
        drawGlyph(g, cell.glyph, r.left + cell.hx + jitter(0.6), r.top + cell.hy + jitter(0.6), 0, c.color, 0.55 + Math.random() * 0.35);
      }
    }
  }

  // Falling code: tumbling, a little noisy, fading out
  for (let i = bits.length - 1; i >= 0; i--) {
    const b = bits[i];
    b.age += dt;
    if (b.age >= b.life) {
      bits.splice(i, 1);
      continue;
    }
    b.vy += GRAVITY * dt;
    b.vx *= Math.pow(0.6, dt);
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.rot += b.vr * dt;
    // Binary flips now and then as it falls (the symbols stay what they are)
    if ("text" in b.glyph && (b.glyph.text === "0" || b.glyph.text === "1") && Math.random() < 0.04) b.glyph = binary();
    const fade = 1 - Math.max(0, b.age / b.life - 0.35) / 0.65;
    drawGlyph(g, b.glyph, b.x + jitter(0.8), b.y + jitter(0.8), b.rot, b.color, fade * (0.6 + Math.random() * 0.35));
  }
}

/** The side with its gap: the two ends, splintered where it broke. */
function drawBrokenSide(c: Crack, r: DOMRect) {
  const g = ctx!;
  const L = sideLine(r, c.side!);
  const at = (s: number, off = 0) => [L.x + L.dx * s + L.nx * off, L.y + L.dy * s + L.ny * off] as const;
  g.save();
  g.strokeStyle = `rgba(${c.color},${(c.lineAlpha * 0.9).toFixed(3)})`; // under the UI's 90%
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(...at(0));
  g.lineTo(...at(c.g0));
  g.lineTo(...at(c.g0 + 2.5, 1.5));
  g.moveTo(...at(c.g1 - 2.5, -1.5));
  g.lineTo(...at(c.g1));
  g.lineTo(...at(L.len));
  g.stroke();
  g.restore();
}

/** One glyph, soft: a faint glow under it, slightly see-through. */
function drawGlyph(g: CanvasRenderingContext2D, glyph: Glyph, x: number, y: number, rot: number, color: string, a: number) {
  if (a <= 0.01) return;
  g.save();
  g.translate(x, y);
  if (rot) g.rotate(rot);
  g.globalAlpha = a;
  g.fillStyle = g.strokeStyle = `rgb(${color})`;
  g.shadowColor = `rgba(${color},0.7)`;
  g.shadowBlur = 3;
  if ("text" in glyph) g.fillText(glyph.text, 0, 0);
  else {
    // △ fire, ▽ water; air and earth add the bar
    const up = glyph.element === "fire" || glyph.element === "air";
    const s = 2.4, d = up ? 1 : -1;
    g.lineWidth = 0.8;
    g.beginPath();
    g.moveTo(0, -s * d);
    g.lineTo(s * 0.9, s * 0.75 * d);
    g.lineTo(-s * 0.9, s * 0.75 * d);
    g.closePath();
    if (glyph.element === "air" || glyph.element === "earth") {
      g.moveTo(-s * 0.85, 0.4 * d);
      g.lineTo(s * 0.85, 0.4 * d);
    }
    g.stroke();
  }
  g.restore();
}

/** Tear the layer down (tests / HMR). */
export function disposeDebris() {
  for (const c of [...cracks]) finish(c);
  bits.length = 0;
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
