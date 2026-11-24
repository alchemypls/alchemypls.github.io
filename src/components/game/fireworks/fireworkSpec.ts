/**
 * Chiyogami firework generator — pure data, no rendering.
 *
 * A firework is three pools of cut-paper shapes:
 *   centre  → one medallion (disc / kiku rosette / asanoha star)
 *   rings   → 1–2 rings expanding from the centre (petals, fan blades, dots, …)
 *   accents → a few small pieces scattered around (stars, diamonds, mini bursts)
 * Each piece is filled with one of four traditional patterns (shippo,
 * seigaiha, asanoha, ichimatsu) in one of the colour sets (Effects).
 *
 * There are 18 designs, every centre with every ring shape: a seed picks
 * one and rolls its colour set, gameplay turns it (`rotation`, toward where the knot was tied), and
 * `pickBalancedSeed` keeps a whole constellation from coming out too sparse.
 */

import { hashSeed, mulberry32 } from "../fx/util";
export { hashSeed, mulberry32 };

// ─── Seeded randomness ────────────────────────────────────────────────────────

/** A fresh, unpredictable 32-bit seed (crypto when available). */
export function randomSeed(): number {
  const c = (globalThis as { crypto?: Crypto }).crypto;
  if (c?.getRandomValues) return c.getRandomValues(new Uint32Array(1))[0];
  return (Math.random() * 2 ** 32) >>> 0;
}

type Rng = () => number;
const range = (r: Rng, a: number, b: number) => a + (b - a) * r();
const int = (r: Rng, a: number, b: number) => Math.floor(range(r, a, b + 1));
const pick = <T,>(r: Rng, items: readonly T[]): T => items[Math.floor(r() * items.length)];
function weighted<T>(r: Rng, items: readonly [T, number][]): T {
  const total = items.reduce((s, [, w]) => s + w, 0);
  let x = r() * total;
  for (const [item, w] of items) if ((x -= w) < 0) return item;
  return items[items.length - 1][0];
}

// ─── Palettes & fills ─────────────────────────────────────────────────────────

export interface Palette {
  name: string;
  main: string;  // dominant paper colour
  light: string; // pattern motif on main / highlights
  dark: string;  // contrasting second colour
}

/**
 * The colour sets (Effects): five warm from the site's palette, two cool kept
 * rare. A firework rolls its set at launch, weighted: each warm set 5, each
 * cool set 2 (about 1 in 6 comes out cool).
 */
export const PALETTES: readonly Palette[] = [
  { name: "wine",   main: "#941E43", light: "#FFD03B", dark: "#38194C" },
  { name: "ember",  main: "#E54F29", light: "#FFF4E3", dark: "#941E43" },
  { name: "flame",  main: "#F88F05", light: "#FFF4E3", dark: "#E54F29" },
  { name: "gold",   main: "#FFD03B", light: "#FFF4E3", dark: "#F88F05" },
  { name: "plum",   main: "#6B3A86", light: "#FFD03B", dark: "#941E43" },
  { name: "teal",   main: "#3DBDB4", light: "#FFF4E3", dark: "#1D4F63" },
  { name: "violet", main: "#7C5AA6", light: "#D9C8EE", dark: "#FFD03B" },
];
const PALETTE_WEIGHTS = [5, 5, 5, 5, 5, 2, 2];

export const GOLD = "#FFD03B";

/** Solid only on rays and beads (too thin for a pattern) and the small accents. */
export type PatternKind = "plain" | "shippo" | "seigaiha" | "asanoha" | "ichimatsu";

export interface Fill {
  pattern: PatternKind;
  bg: string;
  fg: string;
  /** Pattern cell size in screen px (the pattern is fixed to the screen). */
  cell: number;
}

// ─── Spec ─────────────────────────────────────────────────────────────────────

export type CenterKind = "disc" | "rosette" | "asanohaStar";
export type RingShape = "petal" | "blade" | "dot" | "ray" | "beads" | "drop";
export type AccentKind = "star6" | "hishi" | "miniBurst" | "dot";

/** How a ring's pieces pick from its fills: solid (all fills[0]) · alternate (0,1,0,1). */
export type FillMode = "solid" | "alternate";

export interface CenterSpec {
  kind: CenterKind;
  radius: number;
  fill: Fill;
  core: string;
}

export interface RingSpec {
  shape: RingShape;
  count: number;
  r0: number;        // inner radius (world units)
  r1: number;        // outer radius at full expansion
  width: number;     // piece width (world units); blades use it as fraction of slot
  angle0: number;    // rotation offset
  fills: Fill[];
  fillMode: FillMode;
  /** Every other piece is this much shorter (stepped fan look). */
  stagger: number;
  delay: number;     // seconds after pop
  dur: number;       // seconds to full expansion
}

export interface AccentSpec {
  kind: AccentKind;
  x: number;         // offset from the firework centre (world units)
  y: number;
  size: number;
  angle: number;
  fill: Fill;
  delay: number;
}

export interface FireworkSpec {
  seed: number;
  /** Which design this is (0 … DESIGN_COUNT − 1). */
  designIndex: number;
  center: CenterSpec;
  rings: RingSpec[];
  accents: AccentSpec[];
  /** Expansion finished; everything holds still from here. */
  settleAt: number;
  /** Non-persistent fireworks: pieces drop out between fadeAt and endAt. */
  fadeAt: number;
  endAt: number;
}

const CENTERS: readonly CenterKind[] = ["disc", "rosette", "asanohaStar"];
const SHAPES: readonly RingShape[] = ["petal", "blade", "dot", "ray", "beads", "drop"];

/**
 * The designs: every centre with every ring shape, 18 in all (design i =
 * centre ⌊i / 6⌋ + ring i mod 6). Each one's layout and patterns are fixed;
 * its colour set is rolled per firework.
 */
export const DESIGN_COUNT = CENTERS.length * SHAPES.length;

export interface FireworkOptions {
  /** Outer radius in world units. */
  size?: number;
  /** Turns the whole firework (e.g. toward where its knot was tied). */
  rotation?: number;
}

const HOLD = 1.1;
const FADE = 0.7;

// ─── Generator ────────────────────────────────────────────────────────────────

const RING_PATTERNS: Record<RingShape, readonly PatternKind[]> = {
  petal:  ["shippo", "asanoha", "seigaiha"],
  blade:  ["ichimatsu", "seigaiha", "asanoha"],
  dot:    ["shippo", "asanoha", "seigaiha"],
  ray:    ["plain"],
  beads:  ["plain"],
  drop:   ["seigaiha", "shippo"],
};
const CENTER_PATTERNS: readonly PatternKind[] = ["shippo", "seigaiha", "asanoha", "ichimatsu"];

function makeFill(r: Rng, p: Palette, kinds: readonly PatternKind[], invert = false): Fill {
  const pattern = pick(r, kinds);
  const bg = invert ? p.light : p.main;
  const fg = pattern === "plain" ? bg : invert ? p.main : r() < 0.7 ? p.light : p.dark;
  return { pattern, bg, fg, cell: Math.round(range(r, 7, 13)) };
}

function makeRing(
  r: Rng, shape: RingShape, p: Palette, r0: number, r1: number, size: number, delay: number,
): RingSpec {
  const count = {
    petal: int(r, 16, 26), blade: int(r, 12, 18), dot: int(r, 12, 20),
    ray: int(r, 24, 40), beads: int(r, 14, 22), drop: int(r, 16, 24),
  }[shape];
  const slot = (2 * Math.PI * r1) / count;
  const width = {
    petal: slot * range(r, 0.45, 0.65),
    blade: range(r, 0.6, 0.8),
    dot: slot * range(r, 0.32, 0.42),
    ray: size * 0.012,
    beads: slot * range(r, 0.22, 0.3),
    drop: slot * range(r, 0.22, 0.3),
  }[shape];
  const fill = makeFill(r, p, RING_PATTERNS[shape]);
  const alternate = r() < 0.35 && shape !== "ray";
  const fills = alternate ? [fill, makeFill(r, p, RING_PATTERNS[shape], true)] : [fill];
  return {
    shape, count, r0, r1, width,
    angle0: range(r, 0, Math.PI * 2),
    fills,
    fillMode: alternate ? "alternate" : "solid",
    stagger: shape === "blade" || shape === "petal" ? (r() < 0.5 ? range(r, 0.15, 0.3) : 0) : 0,
    delay,
    dur: range(r, 0.35, 0.55),
  };
}

/**
 * Build a firework. The seed picks one of the DESIGN_COUNT designs and rolls
 * its colour set; `rotation` (from gameplay) turns it.
 */
export function generateFirework(seed: number, opts: FireworkOptions = {}): FireworkSpec {
  return generateDesign((seed >>> 0) % DESIGN_COUNT, seed, opts);
}

/** A colour set, weighted (warm 5 each, cool 2 each). */
function pickPalette(seed: number): Palette {
  const r = mulberry32(hashSeed(`colour:${seed >>> 0}`));
  return weighted(r, PALETTES.map((p, i) => [p, PALETTE_WEIGHTS[i]] as [Palette, number]));
}

/**
 * Build design `designIndex` (0 … DESIGN_COUNT − 1). The layout and patterns
 * come from the design; the colour set from `seed`.
 */
export function generateDesign(designIndex: number, seed = designIndex, opts: FireworkOptions = {}): FireworkSpec {
  const size = opts.size ?? 7;
  designIndex = ((designIndex % DESIGN_COUNT) + DESIGN_COUNT) % DESIGN_COUNT;
  const r = mulberry32(hashSeed(`design:${designIndex}`));
  const palette = pickPalette(seed);
  const second = palette;

  const centerKind = CENTERS[Math.floor(designIndex / SHAPES.length)];
  const center: CenterSpec = {
    kind: centerKind,
    radius: size * range(r, 0.11, 0.17),
    fill: makeFill(r, second, CENTER_PATTERNS, r() < 0.4),
    core: pick(r, [palette.dark, palette.light, GOLD]),
  };

  const mainShape = SHAPES[designIndex % SHAPES.length];
  const rings: RingSpec[] = [
    makeRing(r, mainShape, palette, center.radius * 1.4, size * range(r, 0.8, 1.0), size, 0.05),
  ];
  if (r() < 0.55) {
    const long = mainShape === "petal" || mainShape === "blade" || mainShape === "ray";
    const shape: RingShape = long ? pick(r, ["dot", "petal", "beads"] as const) : pick(r, ["petal", "ray"] as const);
    const outer = shape === "dot" && long;
    const r0 = outer ? size * 0.85 : center.radius * 1.3;
    const r1 = outer ? size * 1.02 : size * range(r, 0.45, 0.6);
    const ring = makeRing(r, shape, second, r0, r1, size, outer ? 0.14 : 0.0);
    ring.angle0 = rings[0].angle0 + Math.PI / rings[0].count;
    if (outer) ring.count = rings[0].count;
    rings.push(ring);
  }
  if (opts.rotation !== undefined) for (const g of rings) g.angle0 += opts.rotation;

  const accents: AccentSpec[] = [];
  const nAcc = int(r, 1, 4);
  for (let i = 0; i < nAcc; i++) {
    const a = range(r, 0, Math.PI * 2) + (opts.rotation ?? 0);
    const d = size * range(r, 0.75, 1.35);
    const kind = weighted<AccentKind>(r, [["star6", 3], ["hishi", 2], ["miniBurst", 2], ["dot", 2]]);
    const p = r() < 0.5 ? palette : second;
    accents.push({
      kind,
      x: Math.cos(a) * d,
      y: Math.sin(a) * d,
      size: size * (kind === "dot" ? range(r, 0.04, 0.07) : range(r, 0.09, 0.14)),
      angle: range(r, 0, Math.PI),
      fill: { pattern: "plain", bg: kind === "star6" ? p.light : p.main, fg: p.dark, cell: 8 },
      delay: range(r, 0.2, 0.55),
    });
  }

  const settleAt = Math.max(...rings.map((g) => g.delay + g.dur), ...accents.map((a) => a.delay + 0.2));
  return {
    seed, designIndex, center, rings, accents,
    settleAt, fadeAt: settleAt + HOLD, endAt: settleAt + HOLD + FADE,
  };
}

/** Which of a ring's fills piece `i` uses. */
export function ringFillIndex(ring: RingSpec, i: number): number {
  return ring.fillMode === "alternate" ? i % ring.fills.length : 0;
}

// ─── Fullness & constellation balancing ───────────────────────────────────────

/**
 * How full a firework looks: total piece area at full expansion (rings,
 * centre, accents; overlaps ignored) relative to the firework's disc.
 * Rotation doesn't affect it.
 */
export function fireworkFullness(spec: FireworkSpec, size = 7): number {
  let area = 0;
  for (const g of spec.rings) {
    const slot = (Math.PI * 2) / g.count;
    const outer = g.stagger > 0 ? g.r1 * (1 - g.stagger / 2) : g.r1;
    const L = Math.max(0, outer - g.r0);
    const w = g.width;
    const each = {
      petal: L * w * 0.75,
      blade: 0.5 * (outer * outer - g.r0 * g.r0) * slot * w,
      dot: Math.PI * w * w,
      drop: 4.4 * w * w,
      beads: Math.PI * w * w * 1.91,
      ray: L * w * 2.2 + Math.PI * (4 * w) ** 2,
    }[g.shape];
    area += each * g.count;
  }
  const c = spec.center;
  area += Math.PI * c.radius * c.radius * (c.kind === "rosette" ? 0.7 : 1);
  for (const a of spec.accents) area += a.size * a.size * (a.kind === "dot" ? Math.PI : 1.5);
  return area / (Math.PI * size * size);
}

/** Sorted fullness of the designs in play (computed once). */
let fullnessDist: number[] | null = null;
function fullnessDistribution(): number[] {
  if (!fullnessDist) {
    fullnessDist = Array.from({ length: DESIGN_COUNT }, (_, d) => fireworkFullness(generateDesign(d)));
    fullnessDist.sort((a, b) => a - b);
  }
  return fullnessDist;
}

export function fullnessPercentile(pct: number): number {
  const d = fullnessDistribution();
  return d[Math.min(d.length - 1, Math.max(0, Math.round((pct / 100) * (d.length - 1))))];
}

export interface BalanceSlot {
  /** This star's position in the constellation's pop order (0-based). */
  index: number;
  /** Stars in the constellation. */
  count: number;
  /** Fullness of the stars already popped this run. */
  previous: number[];
}

/**
 * Pick a seed for one star so the constellation as a whole isn't too empty.
 *
 * The constellation should average at least the `targetPct` percentile of
 * fullness. A candidate is accepted if, even after taking it, the stars still
 * to come could make up the difference using designs at the `highPct`
 * percentile. So one sparse "less is more" star is fine, but the rest are then
 * pushed fuller (spread over them), and the last star must close the gap.
 *
 * Candidates are tried in a seeded order starting with `baseSeed` itself, so
 * nothing changes unless the budget requires it.
 */
export function pickBalancedSeed(
  baseSeed: number, slot: BalanceSlot, targetPct = 55, highPct = 90,
): { seed: number; fullness: number; attempts: number } {
  const target = fullnessPercentile(targetPct);
  const high = fullnessPercentile(highPct);
  const have = slot.previous.reduce((a, b) => a + b, 0);
  const after = Math.max(0, slot.count - slot.index - 1);
  const need = target * slot.count - have - after * high; // this star must reach this

  let best = { seed: baseSeed, fullness: -1, attempts: 0 };
  for (let attempt = 0; attempt < 64; attempt++) {
    const seed = attempt === 0 ? baseSeed : hashSeed(`${baseSeed}:${attempt}`);
    const fullness = fireworkFullness(generateFirework(seed));
    if (fullness >= need) return { seed, fullness, attempts: attempt + 1 };
    if (fullness > best.fullness) best = { seed, fullness, attempts: attempt + 1 };
  }
  return best; // couldn't meet it: take the fullest we saw
}
