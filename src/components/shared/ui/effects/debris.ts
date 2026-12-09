"use client";

import { crackAllowed, ECHO_MS, echoPulse, noteCrack, onPulse, pulseDelay } from "@/components/shared/lib/projection";
import { prefersReducedMotion } from "@/components/shared/lib/motion";
import { binary, drawGlyph, glyphFont, isBinary, pickGlyph, type Glyph } from "@/components/shared/lib/glyphs";

/**
 * The projection cracking (Projection, owner's direction 2026-11-24): instead
 * of only flickering, a piece of the overlay sometimes breaks. A stretch of a
 * frame's side, a line (the rail, a leader, C.O.R's pointer, the info rule),
 * a corner tick or a rail moon drops out and its code spills out of the gap
 * (shared/lib/glyphs), in the colour of what broke, tumbling down and fading.
 * The gap stays open until the pulse comes, and the pulse repairs it in two
 * passes: the ring rebuilds the missing shape in code (scrambling 0s and 1s
 * laid along the gap), and a quick echo ring right behind restores it.
 * Text never cracks.
 *
 * One fixed canvas draws it all, sized to what it draws (the open cracks
 * and the falling code, not the whole screen: a still, full-screen canvas
 * cost ~3.5 ms a frame just to composite) and hidden when there's nothing;
 * its loop runs only while something is cracked or still falling. The game spills its own cracks'
 * code here too (`spillBits`). Calm: no cracks.
 */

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

/** A bit of code laid in the gap by the first repair pass: host-relative px, or a path's length fraction. */
interface Cell {
  glyph: Glyph;
  hx: number;
  hy: number;
  s: number;
}

type Side = "Top" | "Right" | "Bottom" | "Left";

interface Crack {
  host: Element;
  /** side: a stretch of the host's border · bar: a stretch of a thin filled
   *  line (drawn here, the element hidden) · path: a stretch of an SVG path
   *  (cut with its dash) · mark: the whole element. */
  kind: "side" | "bar" | "path" | "mark";
  side: Side | null;
  /** The gap: px along the side / bar, or fractions of the path. */
  g0: number;
  g1: number;
  color: string; // "r,g,b"
  lineAlpha: number;
  cells: Cell[];
  state: "open" | "coded";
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
/** While only still cracks are open: what they looked like last drawn, and when their hosts were last checked. */
let stillKey = "";
let shownAt = 0;
/** Where the canvas sits now (viewport px), "" while hidden. */
let placed = "";

/** At most this many cracks open at once; past it, dropouts flicker instead. */
const MAX_OPEN = 3;
/** A crack stays open at least this long (ms) before a pulse may repair it. */
const MIN_OPEN_MS = 1500;
const GRAVITY = 220; // px/s²
const PITCH = 5; // px of line per bit of code
/** Room round what's drawn (a glyph's glow, a splinter), and the grid the canvas's box snaps to (fewer reallocations as code falls). */
const PAD = 12, SNAP = 64;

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
  Object.assign(canvas.style, { position: "fixed", left: "0", top: "0", width: "0", height: "0", display: "none", pointerEvents: "none", zIndex: "45" });
  document.body.appendChild(canvas);
  ctx = canvas.getContext("2d");
  offPulse = onPulse(repairAll);
}

type Box = { x0: number; y0: number; x1: number; y1: number };

/** What this frame draws covers (viewport px), on screen; null if nothing. */
function bounds(rects: Map<Crack, DOMRect>): Box | null {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const take = (l: number, t: number, r: number, b: number) => {
    if (l < x0) x0 = l;
    if (t < y0) y0 = t;
    if (r > x1) x1 = r;
    if (b > y1) y1 = b;
  };
  for (const r of rects.values()) take(r.left, r.top, r.right, r.bottom);
  for (const b of bits) take(b.x, b.y, b.x, b.y);
  const W = window.innerWidth, H = window.innerHeight;
  const snapDown = (v: number) => Math.floor(v / SNAP) * SNAP, snapUp = (v: number) => Math.ceil(v / SNAP) * SNAP;
  const box = {
    x0: Math.max(0, snapDown(x0 - PAD)), y0: Math.max(0, snapDown(y0 - PAD)),
    x1: Math.min(snapUp(W), snapUp(x1 + PAD)), y1: Math.min(snapUp(H), snapUp(y1 + PAD)),
  };
  return box.x1 > box.x0 && box.y1 > box.y0 ? box : null;
}

/** Put the canvas over `box` (null: hide it), its drawing in viewport px. */
function place(box: Box | null) {
  if (!canvas || !ctx) return;
  if (!box) {
    if (placed) canvas.style.display = "none";
    placed = "";
    return;
  }
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = box.x1 - box.x0, h = box.y1 - box.y0;
  const key = `${box.x0},${box.y0},${w},${h},${dpr}`;
  if (key !== placed) {
    const pw = Math.round(w * dpr), ph = Math.round(h * dpr);
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }
    Object.assign(canvas.style, { display: "block", left: `${box.x0}px`, top: `${box.y0}px`, width: `${w}px`, height: `${h}px` });
    placed = key;
  }
  ctx.setTransform(dpr, 0, 0, dpr, -box.x0 * dpr, -box.y0 * dpr);
  ctx.clearRect(box.x0, box.y0, w, h);
}

function run() {
  if (raf) return;
  last = performance.now();
  const step = (now: number) => {
    const dt = Math.max(0, Math.min(0.1, (now - last) / 1000));
    last = now;
    draw(dt);
    raf = cracks.size || bits.length ? requestAnimationFrame(step) : 0;
    if (!raf) place(null);
  };
  raf = requestAnimationFrame(step);
}

// ── Spilling ──────────────────────────────────────────────────────────────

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

/**
 * Spill code from points (viewport px), e.g. the game's cracks: each point
 * sheds one bit, pushed along (nx, ny). `color` is "r,g,b".
 */
export function spillBits(points: { x: number; y: number }[], color: string, nx = 0, ny = 0.3) {
  if (prefersReducedMotion() || !points.length) return;
  ensureLayer();
  for (const p of points) spill(p.x, p.y, nx + (Math.random() - 0.5) * 0.6, ny, color);
  run();
}

// ── Geometry ──────────────────────────────────────────────────────────────

/** A side as a line in viewport px: start, unit direction, length, outward normal. */
function sideLine(r: DOMRect, side: Side) {
  switch (side) {
    case "Top": return { x: r.left, y: r.top + 0.5, dx: 1, dy: 0, len: r.width, nx: 0, ny: -1 };
    case "Bottom": return { x: r.left, y: r.bottom - 0.5, dx: 1, dy: 0, len: r.width, nx: 0, ny: 1 };
    case "Left": return { x: r.left + 0.5, y: r.top, dx: 0, dy: 1, len: r.height, nx: -1, ny: 0 };
    case "Right": return { x: r.right - 0.5, y: r.top, dx: 0, dy: 1, len: r.height, nx: 1, ny: 0 };
  }
}

/** A gap 12–34% of `len` (16–90 px), clear of the ends. */
function gapOn(len: number): [number, number] {
  const glen = Math.min(90, Math.max(16, len * (0.12 + Math.random() * 0.22)));
  const g0 = Math.min(len - glen - 4, 6 + Math.random() * Math.max(0, len - glen - 12));
  return [Math.max(2, g0), Math.max(2, g0) + glen];
}

/** A path's point at length fraction `t`, in viewport px. */
function pathPoint(path: SVGPathElement, t: number): DOMPoint | null {
  const m = path.getScreenCTM();
  if (!m) return null;
  const p = path.getPointAtLength(t * path.getTotalLength());
  return new DOMPoint(p.x, p.y).matrixTransform(m);
}

// ── Cracking ──────────────────────────────────────────────────────────────

const canCrack = () => !prefersReducedMotion() && cracks.size < MAX_OPEN && crackAllowed();
const busy = (el: Element) => [...cracks].some((c) => c.host === el);

function onScreen(r: DOMRect) {
  return r.bottom > 0 && r.right > 0 && r.top < window.innerHeight && r.left < window.innerWidth && (r.width > 0 || r.height > 0);
}

/** What a crack belongs to (a hidden bar or mark is hidden by the crack itself, so its parent). */
const ownerOf = (c: Crack): Element => (c.kind === "bar" || c.kind === "mark" ? c.host.parentElement ?? c.host : c.host);

function shown(el: Element) {
  return (el as HTMLElement).checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) ?? true;
}

/**
 * Crack a stretch of one side of `host`'s border. False when it can't (no
 * line there, round, off screen, too many open), so the caller flickers.
 */
export function crackSide(host: HTMLElement, side: Side): boolean {
  if (!canCrack() || busy(host) || !shown(host)) return false;
  const cs = getComputedStyle(host);
  if (cs[`border${side}Width`] === "0px" || parseFloat(cs.borderTopLeftRadius) > 4) return false;
  const r = host.getBoundingClientRect();
  if (!onScreen(r)) return false;
  const line = sideLine(r, side);
  if (line.len < 40) return false;
  const [g0, g1] = gapOn(line.len);
  const [color, lineAlpha] = rgbOf(cs[`border${side}Color`]);
  const prop = `border${side}Color` as const;
  host.style[prop] = "transparent"; // the canvas draws the side, broken, until it's restored
  const cells: Cell[] = [];
  for (let s = g0 + PITCH / 2; s < g1; s += PITCH) {
    const hx = line.x - r.left + line.dx * s, hy = line.y - r.top + line.dy * s;
    cells.push({ glyph: binary(), hx, hy, s: 0 });
    spill(r.left + hx, r.top + hy, line.nx, line.ny, color);
  }
  add({ host, kind: "side", side, g0, g1, color, lineAlpha, cells, restore: () => (host.style[prop] = "") });
  return true;
}

/**
 * Crack a line: a thin filled element (the rail's line, a stem, the info
 * rule) or an SVG path (a leader, C.O.R's pointer). Short ones break whole.
 */
export function crackLine(el: Element): boolean {
  if (!canCrack() || busy(el) || !shown(el)) return false;
  if (el instanceof SVGPathElement) return crackPath(el);
  const h = el as HTMLElement;
  const r = h.getBoundingClientRect();
  if (!onScreen(r)) return false;
  const along = r.width >= r.height;
  const len = along ? r.width : r.height;
  if (len < 40) return crackMark(h, h);
  const [g0, g1] = gapOn(len);
  const [color, lineAlpha] = rgbOf(getComputedStyle(h).backgroundColor);
  const cells: Cell[] = [];
  for (let s = g0 + PITCH / 2; s < g1; s += PITCH) {
    const hx = along ? s : r.width / 2, hy = along ? r.height / 2 : s;
    cells.push({ glyph: binary(), hx, hy, s: 0 });
    spill(r.left + hx, r.top + hy, along ? 0 : 0.6, along ? 0.4 : 0, color);
  }
  const prev = h.style.visibility;
  h.style.visibility = "hidden"; // the canvas draws it, broken, until it's restored
  add({ host: h, kind: "bar", side: null, g0, g1, color, lineAlpha, cells, restore: () => (h.style.visibility = prev) });
  return true;
}

function crackPath(path: SVGPathElement): boolean {
  const r = path.getBoundingClientRect();
  if (!onScreen(r)) return false;
  const total = path.getTotalLength();
  if (total < 30) return false;
  const [a, b] = gapOn(total);
  const t0 = a / total, t1 = b / total;
  const [color, lineAlpha] = rgbOf(getComputedStyle(path).stroke);
  // Cut the gap with the dash (in the path's own units: pathLength if set)
  const unit = path.hasAttribute("pathLength") ? Number(path.getAttribute("pathLength")) || 1 : total;
  const prevDash = path.style.strokeDasharray, prevOff = path.style.strokeDashoffset;
  path.style.strokeDasharray = `${t0 * unit} ${(t1 - t0) * unit} ${unit * 2}`;
  path.style.strokeDashoffset = "0";
  const cells: Cell[] = [];
  const n = Math.max(2, Math.round((b - a) / PITCH));
  for (let i = 0; i < n; i++) {
    const s = t0 + ((i + 0.5) / n) * (t1 - t0);
    cells.push({ glyph: binary(), hx: 0, hy: 0, s });
    const p = pathPoint(path, s);
    if (p) spill(p.x, p.y, 0, 0.3, color);
  }
  add({
    host: path, kind: "path", side: null, g0: t0, g1: t1, color, lineAlpha, cells,
    restore: () => {
      path.style.strokeDasharray = prevDash;
      path.style.strokeDashoffset = prevOff;
    },
  });
  return true;
}

/** Crack a whole mark (a corner tick, a rail moon, a short line): it vanishes and spills a few bits. */
export function crackMark(host: Element, mark: HTMLElement | SVGElement): boolean {
  // Never while hidden (the shell fades out for play): its code would spill over the game
  if (!canCrack() || busy(mark) || !shown(host) || !shown(mark)) return false;
  const r = mark.getBoundingClientRect(), hr = host.getBoundingClientRect();
  if (!onScreen(r)) return false;
  const cs = getComputedStyle(mark);
  const src = cs.borderTopWidth !== "0px" ? cs.borderTopColor
    : cs.borderLeftWidth !== "0px" ? cs.borderLeftColor
    : cs.backgroundColor !== "rgba(0, 0, 0, 0)" ? cs.backgroundColor : cs.color;
  const [color, lineAlpha] = rgbOf(src);
  // Code fills the mark's box on the first pass, a bit per 5px cell
  const cells: Cell[] = [];
  const cols = Math.max(1, Math.round(r.width / PITCH)), rows = Math.max(1, Math.round(r.height / PITCH));
  for (let i = 0; i < cols; i++)
    for (let j = 0; j < rows; j++)
      cells.push({ glyph: binary(), hx: r.left - hr.left + (i + 0.5) * (r.width / cols), hy: r.top - hr.top + (j + 0.5) * (r.height / rows), s: 0 });
  for (let i = 0, n = Math.max(2, Math.min(6, cells.length + 1)); i < n; i++)
    spill(r.left + Math.random() * r.width, r.top + Math.random() * r.height, (Math.random() - 0.5) * 1.2, -0.3, color);
  const prev = mark.style.visibility;
  mark.style.visibility = "hidden";
  add({ host: mark === host ? mark : host, kind: "mark", side: null, g0: 0, g1: 0, color, lineAlpha, cells, restore: () => (mark.style.visibility = prev) });
  return true;
}

/** Mend every crack on `host` at once (it's unmounting). */
export function healHost(host: Element) {
  for (const c of cracks) if (c.host === host) finish(c);
}

function add(c: Omit<Crack, "state" | "born" | "timers">) {
  ensureLayer();
  const crack: Crack = { ...c, state: "open", born: performance.now(), timers: [] };
  cracks.add(crack);
  noteCrack(); // the budget, and the pulse that mends it
  // No pulse within 15 s (a hidden tab, calm switched on): mend anyway
  crack.timers.push(window.setTimeout(() => finish(crack), 15000));
  run();
}

// ── Repair: the pulse, then its echo ──────────────────────────────────────

/** Where a cell is now, viewport px. */
function cellAt(c: Crack, cell: Cell, r: DOMRect): { x: number; y: number } | null {
  if (c.kind === "path") return pathPoint(c.host as SVGPathElement, cell.s);
  return { x: r.left + cell.hx, y: r.top + cell.hy };
}

function repairAll() {
  if (!cracks.size) return;
  echoPulse(); // something to repair: the pulse makes two passes
  for (const c of cracks) {
    if (c.state !== "open" || performance.now() - c.born < MIN_OPEN_MS) continue;
    const mid = c.cells[Math.floor(c.cells.length / 2)];
    const p = mid ? cellAt(c, mid, c.host.getBoundingClientRect()) : null;
    const ms = p ? pulseDelay(p.x, p.y) : 0;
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
  // Only still, open cracks (nothing falling, nothing being repaired): redraw only
  // when one's surface moves or hides. Redrawing the full-screen canvas every frame
  // for a crack that sat still until the next pulse (up to 12 s) cost ~6 ms a frame.
  const moving = bits.length > 0 || [...cracks].some((c) => c.state !== "open");
  if (!moving) {
    const now = performance.now();
    if (now - shownAt > 250) {
      shownAt = now;
      for (const c of [...cracks]) if (!shown(ownerOf(c))) finish(c);
    }
    const key = `${window.innerWidth}x${window.innerHeight}|` + [...cracks].map((c) => {
      const r = c.host.getBoundingClientRect();
      return `${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.width)},${Math.round(r.height)}`;
    }).join(";");
    if (key === stillKey) return;
    stillKey = key;
  } else stillKey = "";
  if (!ctx) return;
  // What each crack belongs to went away (faded out, hidden for play): mend it now
  // (a hidden bar or mark is hidden by the crack itself, so check its parent)
  const rects = new Map<Crack, DOMRect>();
  for (const c of [...cracks]) {
    if (!shown(ownerOf(c))) finish(c);
    else rects.set(c, c.host.getBoundingClientRect());
  }
  // Falling code moves first, so the canvas's box holds where it is now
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
  }
  place(bounds(rects));
  if (!placed) return;
  const g = ctx;
  g.font = glyphFont();
  g.textAlign = "center";
  g.textBaseline = "middle";

  for (const [c, r] of rects) {
    if (c.kind === "side") drawBrokenSide(c, r);
    else if (c.kind === "bar") drawBrokenBar(c, r);
    // 1st repair pass: the gap rebuilt in code, scrambling as it settles
    if (c.state === "coded") {
      for (const cell of c.cells) {
        if (Math.random() < 0.25) cell.glyph = binary();
        const p = cellAt(c, cell, r);
        if (p) drawGlyph(g, cell.glyph, p.x + jitter(0.6), p.y + jitter(0.6), 0, c.color, 0.55 + Math.random() * 0.35);
      }
    }
  }

  // Falling code: tumbling, a little noisy, fading out
  for (const b of bits) {
    if (isBinary(b.glyph) && Math.random() < 0.04) b.glyph = binary(); // flips as it falls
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

/** A thin filled line with its gap: the two pieces as filled rects. */
function drawBrokenBar(c: Crack, r: DOMRect) {
  const g = ctx!;
  g.save();
  g.fillStyle = `rgba(${c.color},${(c.lineAlpha * 0.9).toFixed(3)})`;
  if (r.width >= r.height) {
    g.fillRect(r.left, r.top, c.g0, r.height);
    g.fillRect(r.left + c.g1, r.top, r.width - c.g1, r.height);
  } else {
    g.fillRect(r.left, r.top, r.width, c.g0);
    g.fillRect(r.left, r.top + c.g1, r.width, r.height - c.g1);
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
  placed = "";
  ctx = null;
}

// Dev: crack things on demand from the console (window.__debris)
if (process.env.NODE_ENV !== "production" && typeof window !== "undefined") {
  Object.assign(window, { __debris: { crackSide, crackMark, crackLine, cracks } });
}
