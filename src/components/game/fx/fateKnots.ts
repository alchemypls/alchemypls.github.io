/**
 * Knots tied into the red string of fate.
 *
 * A line between two stars is really two strings, one from each star, that
 * meet somewhere between and are tied together — so every knot is a bend (a
 * knot joining two ends), with the two loose ends left as short tails.
 *
 * Each knot is drawn in its own frame: u runs along the string (left → right
 * on screen), v points away from the sag (up). Tied bends replace a stretch
 * of string (|u| ≤ span); their shapes are tied ahead of time by a rope sim
 * (src/scripts/tie_knots.mjs → src/data/fate_knots.json). Ornaments (span 0:
 * bow, tassel) are drawn as authored over the join.
 *
 * Where strands cross, the one on top is redrawn across the crossing with a
 * dark edge, so the one underneath reads as passing beneath it.
 */

import TIED from "@/data/fate_knots.json";

/** Thread red (shared with the string). */
export const RED = [164, 16, 28] as const;

export type KnotType = "ring" | "flemish" | "carrick" | "bow" | "single" | "triple" | "ribbon" | "droop" | "tassel";
/**
 * The pool strings pick from. The tied bends (ring, flemish, carrick) are out
 * for now: true to the knot, but a lump at this size — the clean, few-stroke
 * ornaments read better.
 */
export const KNOT_TYPES: KnotType[] = ["bow", "single", "triple", "ribbon", "droop", "tassel"];

export interface FateKnot {
  type: KnotType;
  /** Slot along the string, 1 … KNOT_SLOTS − 2 (the end slots sit in the flames). */
  slot: number;
  /** How this string's ornament differs from the authored one (fixed per string). */
  vary?: KnotVariation;
}

export interface KnotVariation {
  /** Flipped left ↔ right. */
  mirror: boolean;
  /** Overall size ×. */
  scale: number;
  /** Loops ×: fuller or tighter. */
  loops: number;
  /** Loose ends ×: shorter or longer. */
  tails: number;
  /** Lean (radians). */
  tilt: number;
}

type P = [number, number];

interface Strand {
  pts: P[];
  /** Fray the last part into loose fibres (tassel ends). */
  fray?: boolean;
  /**
   * Loose end: the points after this index are replaced by a tail of the same
   * length that leaves in its authored direction and falls toward the
   * screen's down (the way the strings sag), swaying a little.
   */
  hangFrom?: number;
}

/** An ornament: drawn as authored, over the join, swaying a little. */
interface Ornament { strands: Strand[] }

// Tied bends (shapes in fate_knots.json):
//   ring     ring bend (water knot): an overhand, followed back through by the other string
//   flemish  Flemish bend: the same with a figure-8
//   carrick  carrick bend, as awaji musubi
const ORNAMENTS: Partial<Record<KnotType, Ornament>> = {
  bow: {
    strands: [
      // Loops (bunny ears) along the string, a little raised
      { pts: [[0, 0], [-0.35, 0.5], [-0.85, 0.75], [-1.1, 0.48], [-0.82, 0.27], [-0.35, 0.18], [0, 0]] },
      { pts: [[0, 0], [0.35, 0.5], [0.85, 0.75], [1.1, 0.48], [0.82, 0.27], [0.35, 0.18], [0, 0]] },
      // Tails hanging down
      { pts: [[0, 0], [-0.3, -0.25], [-0.5, -0.65], [-0.6, -1.05]], hangFrom: 0 },
      { pts: [[0, 0], [0.32, -0.22], [0.55, -0.6], [0.7, -1.15]], hangFrom: 0 },
    ],
  },
  single: {
    strands: [
      // One loop, swept up and back (a half bow)
      { pts: [[0, 0], [-0.3, 0.45], [-0.75, 0.9], [-1.15, 0.85], [-1.15, 0.5], [-0.7, 0.22], [0, 0]] },
      // Tails hanging down, one longer
      { pts: [[0, 0], [-0.25, -0.28], [-0.4, -0.7], [-0.45, -1.0]], hangFrom: 0 },
      { pts: [[0, 0], [0.3, -0.25], [0.55, -0.7], [0.7, -1.3], [0.75, -1.6]], hangFrom: 0 },
    ],
  },
  triple: {
    strands: [
      // A gift bow: ears either side and a third loop standing up
      { pts: [[0, 0], [-0.3, 0.42], [-0.72, 0.62], [-0.95, 0.4], [-0.7, 0.2], [-0.3, 0.14], [0, 0]] },
      { pts: [[0, 0], [0.3, 0.42], [0.72, 0.62], [0.95, 0.4], [0.7, 0.2], [0.3, 0.14], [0, 0]] },
      { pts: [[0, 0], [-0.2, 0.45], [-0.22, 0.88], [0, 1.02], [0.22, 0.88], [0.2, 0.45], [0, 0]] },
      // Tails hanging down
      { pts: [[0, 0], [-0.28, -0.25], [-0.45, -0.65], [-0.55, -1.0]], hangFrom: 0 },
      { pts: [[0, 0], [0.3, -0.22], [0.5, -0.6], [0.62, -1.05]], hangFrom: 0 },
    ],
  },
  ribbon: {
    strands: [
      // Small ears, and long flowing ends that cross below
      { pts: [[0, 0], [-0.28, 0.38], [-0.62, 0.55], [-0.82, 0.36], [-0.6, 0.18], [-0.28, 0.12], [0, 0]] },
      { pts: [[0, 0], [0.28, 0.38], [0.62, 0.55], [0.82, 0.36], [0.6, 0.18], [0.28, 0.12], [0, 0]] },
      // (each swings out, then sweeps back across the other; it hangs free below the cross)
      { pts: [[0, 0], [-0.24, -0.17], [-0.24, -0.45], [0.04, -0.72], [0.3, -0.98], [0.44, -1.3], [0.5, -1.65]], hangFrom: 4 },
      { pts: [[0, 0], [0.24, -0.17], [0.24, -0.45], [-0.04, -0.72], [-0.28, -0.96], [-0.4, -1.27], [-0.44, -1.55]], hangFrom: 4 },
    ],
  },
  droop: {
    strands: [
      // A hanging bow: both loops droop below the string, short ends between
      { pts: [[0, 0], [-0.32, -0.3], [-0.72, -0.72], [-1.0, -0.62], [-0.9, -0.3], [-0.4, -0.08], [0, 0]] },
      { pts: [[0, 0], [0.32, -0.3], [0.72, -0.72], [1.0, -0.62], [0.9, -0.3], [0.4, -0.08], [0, 0]] },
      { pts: [[0, 0], [-0.08, -0.3], [-0.12, -0.6], [-0.14, -0.8]], hangFrom: 0 },
      { pts: [[0, 0], [0.1, -0.3], [0.15, -0.65], [0.18, -0.9]], hangFrom: 0 },
    ],
  },
  tassel: {
    strands: [
      // Two loose ends from a small knot, hanging apart, frayed
      { pts: [[0, 0], [-0.22, -0.32], [-0.75, -0.45], [-0.95, -0.85], [-1.05, -1.25]], fray: true, hangFrom: 0 },
      { pts: [[0, 0], [0.18, -0.36], [0.65, -0.55], [0.85, -1.0], [0.95, -1.45], [1.0, -1.8]], fray: true, hangFrom: 0 },
    ],
  },
};

/** Half the length of string a knot replaces, in knot units. */
export function knotSpan(type: KnotType): number {
  return build(type)?.span ?? 0;
}

/**
 * px per knot unit. A tied bend is drawn so its thread is as thick as the
 * rope it was tied with: strands that jammed against each other in the sim
 * touch on screen too (drawn larger, the thread would look loose in the knot).
 * Ornaments use `ornamentSize`.
 */
export function knotScale(type: KnotType, width: number, ornamentSize: number): number {
  const tied = (TIED as Record<string, TiedKnot>)[type];
  return tied ? width / tied.thick : ornamentSize;
}

/** The knot a string always gets, from a stable key (e.g. its two star ids). */
export function pickKnot(key: string): FateKnot {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  h >>>= 0;
  const h2 = Math.imul(h ^ (h >>> 13), 2654435761) >>> 0;
  // More from the same seed, for the variation
  let r = h2;
  const next = () => { r = (Math.imul(r ^ (r >>> 15), 2246822519) + 0x9e3779b9) >>> 0; return r / 4294967296; };
  const vary: KnotVariation = {
    mirror: next() < 0.5,
    scale: 0.82 + 0.4 * next(),
    loops: 0.8 + 0.45 * next(),
    tails: 0.7 + 0.7 * next(),
    tilt: (next() - 0.5) * 0.5,
  };
  return { type: KNOT_TYPES[h % KNOT_TYPES.length], slot: 1 + (h2 % 8), vary };
}

// ─── Drawing ─────────────────────────────────────────────────────────────────

interface Pt { x: number; y: number }

/** Smooth curve through the points (Catmull-Rom), as a dense polyline. */
function smooth(pts: Pt[], per = 8): Pt[] {
  if (pts.length < 3) return pts;
  const out: Pt[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let j = 0; j < per; j++) {
      const t = j / per, t2 = t * t, t3 = t2 * t;
      const f = (a: number, b: number, c: number, d: number) =>
        0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push({ x: f(p0.x, p1.x, p2.x, p3.x), y: f(p0.y, p1.y, p2.y, p3.y) });
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

interface Crossing { a: number; ia: number; b: number; ib: number; x: number; y: number; over: number }

function segX(p: Pt, q: Pt, r: Pt, s: Pt): [number, number] | null {
  const d = (q.x - p.x) * (s.y - r.y) - (q.y - p.y) * (s.x - r.x);
  if (Math.abs(d) < 1e-9) return null;
  const t = ((r.x - p.x) * (s.y - r.y) - (r.y - p.y) * (s.x - r.x)) / d;
  const u = ((r.x - p.x) * (q.y - p.y) - (r.y - p.y) * (q.x - p.x)) / d;
  return t >= 0 && t < 1 && u >= 0 && u < 1 ? [t, u] : null;
}

/** Every crossing between (and within) strands, with over/under alternating along each strand. */
function crossings(lines: Pt[][]): Crossing[] {
  const out: Crossing[] = [];
  for (let a = 0; a < lines.length; a++) {
    for (let b = a; b < lines.length; b++) {
      const A = lines[a], B = lines[b];
      for (let i = 0; i < A.length - 1; i++) {
        for (let j = a === b ? i + 2 : 0; j < B.length - 1; j++) {
          const hit = segX(A[i], A[i + 1], B[j], B[j + 1]);
          if (!hit) continue;
          const x = A[i].x + (A[i + 1].x - A[i].x) * hit[0], y = A[i].y + (A[i + 1].y - A[i].y) * hit[0];
          out.push({ a, ia: i + hit[0], b, ib: j + hit[1], x, y, over: -1 });
        }
      }
    }
  }
  // Alternate along each strand, starting over
  for (let s = 0; s < lines.length; s++) {
    const along = out
      .flatMap((c) => [c.a === s ? { c, at: c.ia } : null, c.b === s ? { c, at: c.ib } : null])
      .filter((e): e is { c: Crossing; at: number } => e !== null)
      .sort((p, q) => p.at - q.at);
    let wantOver = true;
    for (const { c, at } of along) {
      const meIsA = c.a === s && c.ia === at;
      if (c.over === -1) c.over = wantOver === meIsA ? 0 : 1; // 0: strand a on top, 1: strand b
      const iAmOver = (c.over === 0) === meIsA;
      wantOver = !iAmOver;
    }
  }
  return out;
}

// ─── Tied bends ──────────────────────────────────────────────────────────────

interface Built { lines: Pt[][]; cross: Crossing[]; span: number }
interface TiedKnot { thick: number; span: number; lines: number[][]; cross: number[][] }
const built = new Map<KnotType, Built>();

/** A tied bend from fate_knots.json, unpacked once. */
function build(type: KnotType): Built | null {
  const tied = (TIED as Record<string, TiedKnot>)[type];
  if (!tied) return null;
  let b = built.get(type);
  if (!b) {
    b = {
      span: tied.span,
      lines: tied.lines.map((flat) => {
        const pts: Pt[] = [];
        for (let i = 0; i < flat.length; i += 2) pts.push({ x: flat[i], y: flat[i + 1] });
        return pts;
      }),
      cross: tied.cross.map(([a, ia, bb, ib, over]) => ({ a, ia, b: bb, ib, x: 0, y: 0, over })),
    };
    built.set(type, b);
  }
  return b;
}

const EDGE = "rgba(28,2,6,";
/** Longest a loose end hangs (knot units). */
const MAX_TAIL = 1.1;

export interface KnotPlacement {
  x: number; y: number;
  /** String direction at the knot (unit). */
  tx: number; ty: number;
  /** px per knot unit, thread width (px). */
  size: number; width: number;
  alpha: number; time: number; seed: number;
  /** Where the string was cut for an in-line knot (strand ends snap here). */
  ends: [Pt, Pt] | null;
}

export function drawKnot(ctx: CanvasRenderingContext2D, knot: FateKnot, p: KnotPlacement) {
  const ornament = ORNAMENTS[knot.type];
  const rope = build(knot.type);
  if (!rope && !ornament) return;
  // Frame: u along the string, left → right on screen; v away from the sag
  let tx = p.tx, ty = p.ty;
  let ends = p.ends;
  if (tx < 0) { tx = -tx; ty = -ty; if (ends) ends = [ends[1], ends[0]]; }
  let nx = ty, ny = -tx;
  const vary = ornament ? knot.vary : undefined;
  if (ornament) {
    const f = 0.07 * Math.sin(p.time * 0.8 + p.seed * 5.3) + (vary?.tilt ?? 0);
    const c = Math.cos(f), s = Math.sin(f);
    [tx, ty] = [tx * c - ty * s, tx * s + ty * c];
    [nx, ny] = [nx * c - ny * s, nx * s + ny * c];
  }
  const size = p.size * (vary?.scale ?? 1);
  const toScreen = ([u, v]: P) => ({ x: p.x + (u * tx + v * nx) * size, y: p.y + (u * ty + v * ny) * size });

  const strands = ornament?.strands ?? [];
  const lines = rope ? rope.lines.map((line, k) => {
    // The settled strings, each starting from the cut end on its star's side
    const pts = line.map((q) => toScreen([q.x, q.y]));
    if (ends) pts[0] = { ...ends[k] };
    return pts;
  }) : strands.map((st, si) => {
    // This string's variation: mirrored, loops and loose ends resized
    const k = st.hangFrom !== undefined ? vary?.tails ?? 1 : vary?.loops ?? 1;
    let pts = st.pts.map(([u, v]) => toScreen([(vary?.mirror ? -u : u) * k, v * k]));
    // Loose ends hang: leaving in their own direction, bending down, no longer than MAX_TAIL
    if (st.hangFrom !== undefined) {
      const k = st.hangFrom;
      let len = 0;
      for (let i = k + 1; i < pts.length; i++) len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
      len = Math.min(len, MAX_TAIL * size);
      // Longer ends swing more
      const swing = 0.05 + 0.13 * (len / (MAX_TAIL * size));
      const a = pts[k], b = pts[k + 1];
      let dx = b.x - a.x, dy = b.y - a.y;
      const steps = 10, seg = len / steps;
      const tail: Pt[] = [];
      let x = a.x, y = a.y;
      for (let i = 0; i < steps; i++) {
        const dl = Math.hypot(dx, dy) || 1;
        dx /= dl; dy /= dl;
        // Held still by the knot, freer toward the tip; the swing ripples down the thread
        const along = (i + 1) / steps;
        const t = p.time + p.seed * 3.1 + si * 1.7;
        const sw = swing * along * along * (Math.sin(t * 1.4 - i * 0.55) + 0.5 * Math.sin(t * 0.65 + 1.3));
        const c = Math.cos(sw), sn = Math.sin(sw);
        [dx, dy] = [dx * c - dy * sn, dx * sn + dy * c];
        x += dx * seg; y += dy * seg;
        tail.push({ x, y });
        dy += 0.24; // gravity: screen down
      }
      pts = [...pts.slice(0, k + 1), ...tail];
    }
    return smooth(pts);
  });
  const cross = rope ? rope.cross
    : crossings(lines).filter((c) => Math.hypot(c.x - p.x, c.y - p.y) > p.width * 3);

  const w = p.width, a = p.alpha;
  // A touch dimmer than the string so the knot reads as part of it, not a highlight
  const core = `rgba(${RED[0]},${RED[1]},${RED[2]},${(0.8 * a).toFixed(3)})`;
  const edge = `${EDGE}${(0.9 * a).toFixed(3)})`;
  const path = (pts: Pt[], from = 0, to = pts.length - 1) => {
    ctx.beginPath();
    ctx.moveTo(pts[from].x, pts[from].y);
    for (let i = from + 1; i <= to; i++) ctx.lineTo(pts[i].x, pts[i].y);
  };
  const frayAt = (pts: Pt[]) => Math.floor(pts.length * 0.62);

  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  const pass = (style: string, lw: number) => {
    ctx.strokeStyle = style;
    ctx.lineWidth = lw;
    lines.forEach((pts, i) => {
      path(pts, 0, strands[i]?.fray ? frayAt(pts) : pts.length - 1);
      ctx.stroke();
    });
  };
  // No dark edge along the strands — it would show where the knot meets the
  // plain string. Edges only where a strand crosses over another (below).
  pass(core, w);

  // Crossings: redraw the strand on top across each one
  ctx.lineCap = "butt";
  const reach = Math.max(3, w * 3);
  for (const c of cross) {
    const s = c.over === 0 ? c.a : c.b;
    const at = c.over === 0 ? c.ia : c.ib;
    const pts = lines[s];
    // Walk out from the crossing to ±reach px
    const i0 = Math.floor(at);
    let from = i0, to = i0 + 1, d = 0;
    while (from > 0 && d < reach) { d += Math.hypot(pts[from].x - pts[from - 1].x, pts[from].y - pts[from - 1].y); from--; }
    d = 0;
    while (to < pts.length - 1 && d < reach) { d += Math.hypot(pts[to + 1].x - pts[to].x, pts[to + 1].y - pts[to].y); to++; }
    for (const [style, lw] of [[edge, w + 1.6], [core, w]] as const) {
      ctx.strokeStyle = style;
      ctx.lineWidth = lw;
      path(pts, from, to);
      ctx.stroke();
    }
  }

  // Frayed ends: the last stretch splits into loose fibres
  ctx.lineCap = "round";
  lines.forEach((pts, i) => {
    if (!strands[i]?.fray) return;
    const k = frayAt(pts);
    const base = pts[k], tip = pts[pts.length - 1];
    const dx = tip.x - base.x, dy = tip.y - base.y, len = Math.hypot(dx, dy) || 1;
    const px = -dy / len, py = dx / len;
    ctx.strokeStyle = core;
    ctx.lineWidth = Math.max(0.5, w * 0.45);
    for (let f = -2; f <= 2; f++) {
      const spread = f * 0.07 * len + 0.03 * len * Math.sin(p.time * 1.1 + p.seed * 2 + f * 1.7);
      const reachK = 1 - 0.12 * ((f * 7 + 3) % 3); // uneven lengths
      ctx.beginPath();
      ctx.moveTo(base.x, base.y);
      ctx.quadraticCurveTo(base.x + dx * 0.55, base.y + dy * 0.55,
        base.x + dx * reachK + px * spread, base.y + dy * reachK + py * spread);
      ctx.stroke();
    }
  });

  // The knot's heart (ornaments): a small tight bead where the ends meet
  if (ornament) {
    ctx.fillStyle = core;
    ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1.2, w * 1.3), 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}
