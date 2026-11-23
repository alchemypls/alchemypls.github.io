#!/usr/bin/env node
/**
 * Ties the knots on the red strings of fate → src/data/fate_knots.json.
 *
 *   node src/scripts/tie_knots.mjs            # all knots
 *   node src/scripts/tie_knots.mjs ring       # just one (others kept)
 *
 * A line between two stars is two strings, one from each star, tied together
 * where they meet — so each knot is a bend. It starts as a rough drawing of
 * one path through the knot; its crossings alternate (over, under, over … as
 * a real knot is tied). The two strings are laid along that path, loose, and
 * then pulled taut by a rope sim:
 *   - the rope keeps its length and resists bending a little
 *   - it can't pass through itself: every stretch of rope is a capsule
 *     THICK across, and capsules push apart (segment against segment, so
 *     nothing slips between sample points)
 *   - it lies flat (on the sky, as on a table)
 *   - each string is held at its star and drawn in while the rope still
 *     gives, until the knot jams
 *
 * The run checks that no two bits of rope ever got close to passing through
 * each other (the knot is still the knot it was tied as) and fails loudly if
 * they did. The game only draws the result (fx/fateKnots.ts).
 */

import { readFileSync, writeFileSync, existsSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(__dirname, '../data/fate_knots.json');

// ── Rope ─────────────────────────────────────────────────────────────────────
/** Rope sample spacing as laid, knot units. */
const H = 0.08;
/** Rope thickness (closest two stretches of rope can get), knot units. */
const THICK = 0.2;
/** The knot is laid out this much larger than drawn (tied loose), then pulled up. */
const LOOSE = 2.2;
/** Length of each loose end as laid, knot units. */
const TAIL = 0.7;
/** Tension phase, then settling. */
const PULL_ITERS = 5000, SETTLE_ITERS = 800;
/** A pass-through would need two stretches of rope to (nearly) meet. */
const SAFE = 0.45 * THICK;

// ── Knot paths (rough drawings; only the crossings matter) ───────────────────

// Overhand: an open trefoil — the path makes a pretzel loop above the line
function overhand() {
  const pts = [[-1.5, 0], [-0.95, 0]];
  const k = 0.26, d = 0.6;
  for (let i = 0; i <= 24; i++) {
    const t = Math.PI + d + (i / 24) * (2 * Math.PI - 2 * d);
    pts.push([k * (Math.sin(t) + 2 * Math.sin(2 * t)), k * (Math.cos(t) - 2 * Math.cos(2 * t) + 3)]);
  }
  pts.push([0.95, 0], [1.5, 0]);
  return pts;
}

// Figure-8: two lobes either side of a twist
function figure8() {
  return [[-1.6, 0], [-1.05, 0.02], [-0.45, -0.05], [0.25, 0.32], [0.8, 0.3], [0.95, -0.05], [0.65, -0.35],
    [0.1, -0.28], [-0.45, 0.3], [-0.9, 0.3], [-1.0, -0.05], [-0.65, -0.32], [-0.05, -0.12], [0.55, 0.08],
    [1.05, 0.02], [1.6, 0]].map(([u, v]) => [u, v * 2]);
}

// Carrick (awaji musubi): a 3-lead, 4-bight Turk's head, opened at its bottom bight
function carrick() {
  const L = 3, B = 4, A = 0.55, N = 160;
  const at = (t) => { const r = 1 + A * Math.sin((B * t) / L); return [r * Math.cos(t), r * Math.sin(t)]; };
  const tTip = (3 * Math.PI) / 8 + 3 * Math.PI;
  const turn = -Math.PI / 2 - (tTip % (2 * Math.PI));
  const rot = ([x, y]) => [x * Math.cos(turn) - y * Math.sin(turn), x * Math.sin(turn) + y * Math.cos(turn)];
  const tip = rot(at(tTip));
  const k = 0.62, d = 0.42, period = 2 * Math.PI * L;
  let body = [];
  for (let i = 0; i <= N; i++) {
    const [x, y] = rot(at(tTip + d + (i / N) * (period - 2 * d)));
    body.push([k * (x - tip[0]), 0.8 * k * (y - tip[1])]);
  }
  if (body[0][0] < body[body.length - 1][0]) body = body.reverse();
  body.reverse();
  return [[-1.6, 0], [-1.15, 0], ...body.filter((_, i) => i % 4 === 0), [1.15, 0], [1.6, 0]];
}

/**
 * How the two strings follow the path:
 * - retrace: the left string ties the knot in its end and the right string
 *   follows it back through, alongside (ring bend, Flemish bend)
 * - split: the left string runs the first half of the path, the right string
 *   the second, their ends meeting where the path passes the bottom (carrick)
 * `snug`: how far the rope may be drawn in (fraction of its length; default
 * as far as it goes, until the knot jams).
 */
const KNOTS = {
  ring: { path: overhand(), bend: 'retrace' },
  flemish: { path: figure8(), bend: 'retrace' },
  // Dressed snug, not hauled tight: a loaded carrick capsizes into a lump
  carrick: { path: carrick(), bend: 'split', snug: 0.7 },
};

// ── 2D helpers ───────────────────────────────────────────────────────────────

function smooth(pts, per = 8) {
  if (pts.length < 3) return pts;
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let j = 0; j < per; j++) {
      const t = j / per, t2 = t * t, t3 = t2 * t;
      const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push(p0.map((_, k) => f(p0[k], p1[k], p2[k], p3[k])));
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

function resample(pts, h) {
  const out = [pts[0]];
  let carry = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let t = h - carry;
    while (t <= d) { out.push([a[0] + ((b[0] - a[0]) * t) / d, a[1] + ((b[1] - a[1]) * t) / d]); t += h; }
    carry = d - (t - h);
  }
  out.push(pts[pts.length - 1]);
  return out;
}

function segX(p, q, r, s) {
  const d = (q[0] - p[0]) * (s[1] - r[1]) - (q[1] - p[1]) * (s[0] - r[0]);
  if (Math.abs(d) < 1e-12) return null;
  const t = ((r[0] - p[0]) * (s[1] - r[1]) - (r[1] - p[1]) * (s[0] - r[0])) / d;
  const u = ((r[0] - p[0]) * (q[1] - p[1]) - (r[1] - p[1]) * (q[0] - p[0])) / d;
  return t >= 0 && t < 1 && u >= 0 && u < 1 ? [t, u] : null;
}

/** Crossings between (and within) polylines: {a, ia, b, ib} (fractional indices). */
function crossings(lines) {
  const out = [];
  for (let a = 0; a < lines.length; a++) {
    for (let b = a; b < lines.length; b++) {
      const A = lines[a], B = lines[b];
      for (let i = 0; i < A.length - 1; i++) {
        for (let j = a === b ? i + 2 : 0; j < B.length - 1; j++) {
          const hit = segX(A[i], A[i + 1], B[j], B[j + 1]);
          if (hit) out.push({ a, ia: i + hit[0], b, ib: j + hit[1] });
        }
      }
    }
  }
  return out;
}

// ── Laying the strings ───────────────────────────────────────────────────────

/** Two strings [{pts: [x,y,z][], pulled: bool[]}], from the left star and the right. */
function lay({ path, bend }) {
  const line = resample(smooth(path.map(([x, y]) => [x * LOOSE, y * LOOSE])), H);
  const n = line.length;
  // Alternate over/under along the path; lift each over, drop each under
  const cross = crossings([line]).sort((p, q) => p.ia - q.ia);
  const along = cross.flatMap((c) => [{ c, at: c.ia }, { c, at: c.ib }]).sort((p, q) => p.at - q.at);
  let over = true;
  for (const e of along) {
    if (e.c.topAt === undefined) e.c.topAt = over ? e.at : (e.at === e.c.ia ? e.c.ib : e.c.ia);
    over = e.c.topAt !== e.at;
  }
  const z = new Array(n).fill(0);
  const sigma = 7, lift = 0.8 * THICK;
  for (const c of cross) {
    const top = c.topAt, under = c.topAt === c.ia ? c.ib : c.ia;
    for (let i = 0; i < n; i++) z[i] += lift * (Math.exp(-(((i - top) / sigma) ** 2)) - Math.exp(-(((i - under) / sigma) ** 2)));
  }
  const normal = (i) => {
    const a = line[Math.max(0, i - 1)], b = line[Math.min(n - 1, i + 1)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
  };
  const range = (from, to) => {
    const out = [];
    const step = from <= to ? 1 : -1;
    for (let i = from; step > 0 ? i <= to : i >= to; i += step) out.push(i);
    return out;
  };
  const string = (idx, tailFrom, side = 0) => ({
    pts: idx.map((i) => { const nm = normal(i); return [line[i][0] + side * nm[0], line[i][1] + side * nm[1], z[i]]; }),
    pulled: idx.map((_, k) => k < tailFrom),
  });
  const tail = Math.round(TAIL / H);
  if (bend === 'split') {
    let mid = Math.floor(n / 2);
    for (let i = Math.floor(n / 3); i < (2 * n) / 3; i++) if (line[i][1] < line[mid][1]) mid = i;
    return [string(range(0, mid - 1), mid - tail), string(range(n - 1, mid + 1), n - 1 - mid - tail)];
  }
  const bent = (i) => Math.abs(line[i][1]) > 0.05;
  let first = 0, last = n - 1;
  while (first < n - 1 && !bent(first)) first++;
  while (last > 0 && !bent(last)) last--;
  return [
    string(range(0, Math.min(n - 1, last + tail)), last),
    string(range(n - 1, Math.max(0, first - tail)), n - 1 - first, THICK * 1.15),
  ];
}

// ── Rope sim ─────────────────────────────────────────────────────────────────

/** Closest points between segments p1q1 and p2q2 (3D): [s, t]. */
function closest(P, i1, i2) {
  const [x, y, z] = P;
  const d1x = x[i1 + 1] - x[i1], d1y = y[i1 + 1] - y[i1], d1z = z[i1 + 1] - z[i1];
  const d2x = x[i2 + 1] - x[i2], d2y = y[i2 + 1] - y[i2], d2z = z[i2 + 1] - z[i2];
  const rx = x[i1] - x[i2], ry = y[i1] - y[i2], rz = z[i1] - z[i2];
  const a = d1x * d1x + d1y * d1y + d1z * d1z, e = d2x * d2x + d2y * d2y + d2z * d2z;
  const f = d2x * rx + d2y * ry + d2z * rz, c = d1x * rx + d1y * ry + d1z * rz;
  const b = d1x * d2x + d1y * d2y + d1z * d2z, den = a * e - b * b;
  const cl = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  let s = den > 1e-12 ? cl((b * f - c * e) / den) : 0;
  let t = e > 1e-12 ? (b * s + f) / e : 0;
  if (t < 0) { t = 0; s = a > 1e-12 ? cl(-c / a) : 0; } else if (t > 1) { t = 1; s = a > 1e-12 ? cl((b - c) / a) : 0; }
  return [s, t];
}

function tie(name, strings, snug = 0.15) {
  const x = [], y = [], z = [], who = [], pulled = [], s0 = [], s1 = [];
  strings.forEach((st, k) => {
    s0.push(x.length);
    st.pts.forEach((p, i) => { x.push(p[0]); y.push(p[1]); z.push(p[2]); who.push(k); pulled.push(st.pulled[i]); });
    s1.push(x.length);
  });
  const n = x.length, P = [x, y, z];
  const pinned = new Array(n).fill(false);
  for (let k = 0; k < 2; k++) for (let j = 0; j < 3; j++) pinned[s0[k] + j] = true;
  const at0 = x[s0[0]], at1 = x[s0[1]];
  // Segments: i → i+1 within one string
  const segs = [];
  for (let i = 0; i < n - 1; i++) if (who[i + 1] === who[i]) segs.push(i);
  const CELL = 0.4;
  const grid = new Map();
  let rest = H, minGap = Infinity, minStart = Infinity;

  const collide = (track) => {
    const near = Math.ceil(THICK / rest) + 1;
    grid.clear();
    for (const i of segs) {
      const key = Math.floor((x[i] + x[i + 1]) / 2 / CELL) * 4096 + Math.floor((y[i] + y[i + 1]) / 2 / CELL);
      const l = grid.get(key);
      if (l) l.push(i); else grid.set(key, [i]);
    }
    let low = Infinity;
    for (const i of segs) {
      const cx = Math.floor((x[i] + x[i + 1]) / 2 / CELL), cy = Math.floor((y[i] + y[i + 1]) / 2 / CELL);
      for (let gx = cx - 1; gx <= cx + 1; gx++) for (let gy = cy - 1; gy <= cy + 1; gy++) {
        const l = grid.get(gx * 4096 + gy);
        if (!l) continue;
        for (const j of l) {
          if (j <= i || (who[j] === who[i] && j - i <= near)) continue;
          const [s, t] = closest(P, i, j);
          const ax = x[i] + (x[i + 1] - x[i]) * s, ay = y[i] + (y[i + 1] - y[i]) * s, az = z[i] + (z[i + 1] - z[i]) * s;
          const bx = x[j] + (x[j + 1] - x[j]) * t, by = y[j] + (y[j + 1] - y[j]) * t, bz = z[j] + (z[j + 1] - z[j]) * t;
          let dx = bx - ax, dy = by - ay, dz = bz - az;
          const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
          if (d < low) low = d;
          if (d >= THICK) continue;
          const k = (THICK - d) / (d || 1e-9);
          dx *= k; dy *= k; dz *= k;
          const w = [[i, -(1 - s)], [i + 1, -s], [j, 1 - t], [j + 1, t]];
          let den = 0;
          for (const [p, m] of w) if (!pinned[p]) den += m * m;
          if (den < 1e-9) continue;
          for (const [p, m] of w) {
            if (pinned[p]) continue;
            const f = m / den;
            x[p] += dx * f; y[p] += dy * f; z[p] += dz * f;
          }
        }
      }
    }
    if (track) minGap = Math.min(minGap, low);
    return low;
  };

  minStart = collide(false);
  const total = PULL_ITERS + SETTLE_ITERS;
  for (let it = 0; it < total; it++) {
    // Tension: draw the rope in while it still gives; ease off once jammed
    if (it < PULL_ITERS) {
      let len = 0, cnt = 0;
      for (const i of segs) {
        if (!pulled[i]) continue;
        len += Math.hypot(x[i + 1] - x[i], y[i + 1] - y[i], z[i + 1] - z[i]); cnt++;
      }
      rest = Math.max(H * snug, rest * (len < cnt * rest * 1.04 ? 0.9993 : 1.0004));
    }
    // Stiffness (loose ends a little stiffer, so they lie out)
    for (const i of segs) {
      const j = i + 1;
      if (j + 1 >= n || who[j + 1] !== who[j] || pinned[j]) continue;
      const k = pulled[j] ? 0.2 : 0.3;
      x[j] += k * ((x[i] + x[j + 1]) / 2 - x[j]);
      y[j] += k * ((y[i] + y[j + 1]) / 2 - y[j]);
      z[j] += k * ((z[i] + z[j + 1]) / 2 - z[j]);
    }
    // Lies flat; the knot is dressed — all four ends drawn into line with the
    // string (the strings by their stars, the loose ends worked down alongside)
    for (let i = 0; i < n; i++) { z[i] *= 0.995; y[i] *= pulled[i] ? 0.997 : 0.995; }
    // Keeps its length, and can't pass through itself
    for (let pass = 0; pass < 6; pass++) {
      for (const i of segs) {
        const dx = x[i + 1] - x[i], dy = y[i + 1] - y[i], dz = z[i + 1] - z[i];
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-9;
        const wa = pinned[i] ? 0 : 1, wb = pinned[i + 1] ? 0 : 1;
        if (!wa && !wb) continue;
        const k = (d - rest) / d / (wa + wb);
        x[i] += dx * k * wa; y[i] += dy * k * wa; z[i] += dz * k * wa;
        x[i + 1] -= dx * k * wb; y[i + 1] -= dy * k * wb; z[i + 1] -= dz * k * wb;
      }
      if (pass % 2 === 1) collide(it > 50);
    }
    // Each string held at its star, along the line
    for (let j = 0; j < 3; j++) {
      x[s0[0] + j] = at0 + j * rest; y[s0[0] + j] = 0; z[s0[0] + j] = 0;
      x[s0[1] + j] = at1 - j * rest; y[s0[1] + j] = 0; z[s0[1] + j] = 0;
    }
  }

  const ok = minGap > SAFE;
  console.log(`${name.padEnd(8)} ${ok ? 'ok    ' : 'BROKEN'} closest rope ever ${(minGap / THICK).toFixed(2)}×THICK` +
    ` (laid ${(minStart / THICK).toFixed(2)}×), pulled in to ${(rest / H).toFixed(2)} of its length`);
  if (!ok) return null;

  // Trim the straight string off each: the knot starts where the rope leaves the line
  const off = (i) => Math.abs(y[i]) > 0.02 || Math.abs(z[i]) > 0.02;
  const starts = [0, 1].map((k) => {
    let i = s0[k];
    while (i < s1[k] - 2 && !off(i + 1)) i++;
    return Math.max(s0[k], i - 2);
  });
  const mid = (x[starts[0]] + x[starts[1]]) / 2;
  const every = Math.max(1, Math.round(0.05 / rest));
  const lines = [], depths = [];
  for (let k = 0; k < 2; k++) {
    const raw = [];
    for (let i = starts[k]; i < s1[k]; i += every) raw.push([x[i] - mid, y[i], z[i]]);
    if ((s1[k] - 1 - starts[k]) % every) raw.push([x[s1[k] - 1] - mid, y[s1[k] - 1], z[s1[k] - 1]]);
    // The string runs straight into the knot: ease the first stretch onto the line
    const ease = 0.35;
    for (const q of raw) {
      const u = Math.min(1, Math.abs(q[0] - raw[0][0]) / ease);
      q[1] *= u * u * (3 - 2 * u);
    }
    const sm = smooth(raw, 3);
    lines.push(sm.map((p) => [p[0], p[1]]));
    depths.push(sm.map((p) => p[2]));
  }
  const zAt = (k, t) => { const d = depths[k], i = Math.floor(t); return d[i] + (d[Math.min(i + 1, d.length - 1)] - d[i]) * (t - i); };
  const cross = crossings(lines).map((c) => ({ ...c, over: zAt(c.a, c.ia) >= zAt(c.b, c.ib) ? 0 : 1 }));
  const r3 = (v) => Math.round(v * 1000) / 1000;
  return {
    span: r3((x[starts[1]] - x[starts[0]]) / 2),
    lines: lines.map((l) => l.flatMap(([px, py]) => [r3(px), r3(py)])),
    cross: cross.map((c) => [c.a, r3(c.ia), c.b, r3(c.ib), c.over]),
  };
}

// ── Run ──────────────────────────────────────────────────────────────────────

const only = process.argv.slice(2);
const out = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : {};
let failed = false;
for (const [name, knot] of Object.entries(KNOTS)) {
  if (only.length && !only.includes(name)) continue;
  const t = Date.now();
  const result = tie(name, lay(knot), knot.snug);
  console.log(`         ${((Date.now() - t) / 1000).toFixed(1)} s`);
  if (result) out[name] = { thick: THICK, ...result };
  else failed = true;
}
writeFileSync(OUT, JSON.stringify(out) + '\n');
console.log(`wrote ${OUT}`);
if (failed) process.exit(1);
