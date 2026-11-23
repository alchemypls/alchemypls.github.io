/**
 * Taut silk model — pure TypeScript, no React / Three / store.
 *
 * The silk is a taut line that hugs circular stars:
 *
 *   anchor ─ frozen (knotted loops) ─ pin ─ [wrap₀ … wrapₙ] ─ moth
 *
 * - `pin` is where the live rope starts: the butterfly's anchor point, or the
 *   most recent knot.
 * - Each wrap is a star the live rope is bent around. Consecutive wraps are
 *   joined by exact circle-to-circle tangent lines, so the arc drawn on a star
 *   is exactly where the silk is.
 * - The free span (last tangent point → moth) adds a wrap when it cuts through
 *   a star, and the last wrap peels off when its arc unwinds below zero.
 * - A knot ties when the free span crosses the silk coming into that star
 *   (or, on the butterfly's own star, when the silk passes back over her).
 *   Everything up to the knot is frozen and the knot becomes the new pin.
 */

// ─── Types ────────────────────────────────────────────────────────────────────

export interface Vec {
  x: number;
  y: number;
}

export interface SilkStar {
  id: string;
  x: number;
  y: number;
  r: number;
  /**
   * Constellation the star belongs to. The silk wraps any star, but only the
   * stars of the constellation it landed in tie knots and count toward
   * completing it. Leave unset when all stars are one constellation.
   */
  group?: string;
}

export type Dir = 1 | -1; // +1 = silk travels counter-clockwise around the star

export interface Wrap {
  star: number;
  dir: Dir;
  /** Radians of silk lying on the star surface (≥ 0 while attached). */
  arc: number;
  entry: Vec;
  exit: Vec;
  entryAngle: number;
  exitAngle: number;
}

export interface Knot {
  star: number;
  x: number;
  y: number;
  /** Distance along the frozen silk where this knot sits (for the firing run). */
  at: number;
  /** Which way the silk was wrapping the star when the knot tied. */
  dir: Dir;
}

/**
 * follow   — patrolling around the moth, not carrying the silk
 * fetch    — flying to the moth to take the silk (hold to keep going)
 * flying   — carrying the silk out to the target star (hold until she latches)
 * anchored — latched on a star
 * firing   — running the finished silk, popping stars
 */
export type SilkPhase = "follow" | "fetch" | "flying" | "anchored" | "firing";

export type SilkEvent =
  | { type: "release"; star: number }
  | { type: "miss"; star: number }
  | { type: "land"; star: number }
  | { type: "wrap"; star: number; dir: Dir }
  | { type: "unwrap"; star: number }
  | { type: "knot"; star: number }
  | { type: "complete"; group: string | null }
  | { type: "pop"; star: number; knot: Knot }
  | { type: "recall" }
  | { type: "drop" };

export interface SilkState {
  phase: SilkPhase;
  butterfly: Vec;
  /** Butterfly velocity (patrol steering), patrol clock, and time spent fetching. */
  bvel: Vec;
  patrolT: number;
  fetchT: number;
  /** Where the butterfly landed (start of the silk). */
  anchor: Vec;
  targetStar: number;
  /** Constellation being tied (the group of the star she landed on); null before landing. */
  group: string | null;

  pin: Vec;
  /** Star the pin sits on the surface of, or -1 if it's a free point (a knot in space). */
  pinStar: number;
  frozen: Vec[];
  frozenLength: number;
  wraps: Wrap[];

  knots: Knot[];
  popped: number[];
  fireDist: number;

  /**
   * The star currently being tied and its anchor point (the butterfly, or
   * where the silk first touched that star). Null while searching for the
   * next star — no tension or length limit applies then.
   */
  tie: TieAnchor | null;

  /** Hold button state (mixed tension) and seconds since it was let go. */
  hold: boolean;
  releasedFor: number;
  /** Tension behaviour that acted this step (resolves "mixed"). */
  activeTension: ActiveTension;
  /** Swing rail radius (around the tied star's centre), and which star it's locked to. */
  swingRadius: number;
  swingStar: number;

  /** Silk pull on the moth from the most recent step (for debug readouts). */
  tension: TensionReadout;

  /**
   * Stars whose constellation is already finished (set by the caller). They
   * never tie knots — wrapping one winds up a slingshot instead (see
   * `slingshotTier`).
   */
  finished: number[];

  /** Events emitted during the most recent step (cleared each step). */
  events: SilkEvent[];
}

export interface TieAnchor {
  star: number;
  x: number;
  y: number;
}

export interface TensionReadout {
  /** Acceleration the silk applied to the moth (units/sec²). */
  ax: number;
  ay: number;
  /** Straight-line distance from the tie anchor, and how far past rest it is. */
  dist: number;
  stretch: number;
}

/**
 * How the silk pulls on the moth while tying a star, driven by the hold
 * button (nothing applies while searching for the next star):
 * - held → "elastic": a bungee past `restLength` (`stiffness` per unit of
 *   stretch; `damping` bleeds outward speed) — go wide, loop other stars;
 * - let go → "reel": a constant `reelForce` pull toward the tie anchor,
 *   stopping within `reelMinDist`;
 * - let go for `swingDelay` s → "swing": rigid at the distance the moth was
 *   at when it kicked in ("on rails"), outward speed turned sideways.
 * "none" = not tying.
 */
export type ActiveTension = "none" | "elastic" | "reel" | "swing";

export interface SilkConfig {
  /** Butterfly flight speed to her anchor star (units/sec). */
  butterflySpeed: number;
  /** Butterfly speed along the silk when firing (units/sec), at the first star. */
  fireSpeed: number;
  /** Firing run speeds up ×this at every star she pops, up to `fireSpeedMax`. */
  fireRamp: number;
  fireSpeedMax: number;
  /**
   * While tying: max distance from the tie anchor; 0 = unlimited. Hitting it
   * turns outward speed sideways (speed kept). Released while searching.
   */
  maxLength: number;

  /** Distance from the tie anchor at which elastic tension starts. */
  restLength: number;
  /** Elastic: acceleration per unit of stretch. */
  stiffness: number;
  /** Elastic: per-second bleed of outward speed while stretched. */
  damping: number;
  /** Reel: constant pull (units/sec²). */
  reelForce: number;
  /** Reel: stops pulling once this close to the tie anchor (no grinding into the star). */
  reelMinDist: number;
  /** Mixed: seconds after letting go before reel becomes swing. */
  swingDelay: number;
  /**
   * Clearance beyond the tied star's surface: the swing rail never locks
   * closer than this, and pulls stop pushing the moth into the star here.
   */
  starBuffer: number;
  /**
   * How far the butterfly can carry the silk from the moth. She must reach the
   * star within this distance to latch; otherwise she misses and comes back.
   * 0 = unlimited.
   */
  latchRange: number;
  /** Patrol: how far she cruises from the moth, how fast she can fly, how fast she circles (rad/s). */
  patrolRadius: number;
  patrolSpeed: number;
  patrolOrbit: number;
}

export const DEFAULT_SILK_CONFIG: SilkConfig = {
  butterflySpeed: 21,
  fireSpeed: 32,
  fireRamp: 1.15,
  fireSpeedMax: 200,
  maxLength: 10,
  restLength: 5,
  stiffness: 6,
  damping: 1.5,
  reelForce: 10,
  reelMinDist: 2.5,
  swingDelay: 0.6,
  starBuffer: 1,
  latchRange: 8,
  patrolRadius: 2.2,
  patrolSpeed: 9,
  patrolOrbit: 0.7,
};

const TAU = Math.PI * 2;
/** Longest the butterfly takes to fetch the silk before carrying it out (s). */
const FETCH_MAX = 0.35;
const ARC_STEP = Math.PI / 24; // render resolution for arcs
const SURFACE_EPS = 1e-3;      // surface pins sit this far outside the star
const HIT_SHRINK = 0.995;      // free span must cut this deep to count as a wrap

// ─── Small math helpers ───────────────────────────────────────────────────────

function wrapPi(a: number): number {
  a %= TAU;
  if (a > Math.PI) a -= TAU;
  else if (a <= -Math.PI) a += TAU;
  return a;
}

function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(bx - ax, by - ay);
}

/**
 * Tangent line that leaves circle A (wound `da`) and arrives at circle B
 * (wound `db`). A point is a circle with r = 0 (its `d` is ignored).
 * Writes the two tangent points into `outA` / `outB`.
 *
 * Derivation: with unit normal w of the line, the touching normals are
 * nA = -da·w and nB = -db·w, and the line condition is D·w = rb·db − ra·da.
 */
export function tangentLine(
  ax: number, ay: number, ra: number, da: Dir,
  bx: number, by: number, rb: number, db: Dir,
  outA: Vec, outB: Vec,
): void {
  const dx = bx - ax, dy = by - ay;
  const d = Math.hypot(dx, dy);
  if (d < 1e-9) {
    outA.x = ax; outA.y = ay;
    outB.x = bx; outB.y = by;
    return;
  }
  const k = rb * db - ra * da;
  const c = Math.max(-1, Math.min(1, k / d));
  const psi = Math.atan2(dy, dx) + Math.acos(c);
  const wx = Math.cos(psi), wy = Math.sin(psi);
  outA.x = ax - ra * da * wx;
  outA.y = ay - ra * da * wy;
  outB.x = bx - rb * db * wx;
  outB.y = by - rb * db * wy;
}

/**
 * First star the open segment P→Q cuts through, as `{ star, t }` along the
 * segment, or null. Stars in `skip`, and any star containing Q (no tangent
 * exists from inside), are ignored.
 */
function firstHit(
  px: number, py: number, qx: number, qy: number,
  stars: SilkStar[], skip: ReadonlySet<number>,
): { star: number; t: number } | null {
  const ux = qx - px, uy = qy - py;
  const len2 = ux * ux + uy * uy;
  if (len2 < 1e-12) return null;
  let best: { star: number; t: number } | null = null;
  for (let i = 0; i < stars.length; i++) {
    if (skip.has(i)) continue;
    const s = stars[i];
    if ((qx - s.x) ** 2 + (qy - s.y) ** 2 <= s.r * s.r) continue;
    const t = Math.max(0, Math.min(1, ((s.x - px) * ux + (s.y - py) * uy) / len2));
    const cx = px + ux * t, cy = py + uy * t;
    const rr = s.r * HIT_SHRINK;
    if ((cx - s.x) ** 2 + (cy - s.y) ** 2 >= rr * rr) continue;
    if (!best || t < best.t) best = { star: i, t };
  }
  return best;
}

function pushArc(out: Vec[], star: SilkStar, from: number, arc: number, dir: Dir) {
  const n = Math.max(1, Math.ceil(Math.abs(arc) / ARC_STEP));
  for (let i = 1; i < n; i++) {
    const a = from + dir * arc * (i / n);
    out.push({ x: star.x + Math.cos(a) * star.r, y: star.y + Math.sin(a) * star.r });
  }
}

function polylineLength(pts: Vec[]): number {
  let L = 0;
  for (let i = 1; i < pts.length; i++) L += dist(pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y);
  return L;
}

// ─── State ────────────────────────────────────────────────────────────────────

export function createSilk(moth: Vec): SilkState {
  return {
    phase: "follow",
    butterfly: { x: moth.x, y: moth.y },
    bvel: { x: 0, y: 0 },
    patrolT: 0,
    fetchT: 0,
    anchor: { x: moth.x, y: moth.y },
    targetStar: -1,
    group: null,
    pin: { x: moth.x, y: moth.y },
    pinStar: -1,
    frozen: [],
    frozenLength: 0,
    wraps: [],
    knots: [],
    popped: [],
    fireDist: 0,
    tie: null,
    hold: false,
    releasedFor: 0,
    activeTension: "none",
    swingRadius: 0,
    swingStar: -1,
    tension: { ax: 0, ay: 0, dist: 0, stretch: 0 },
    finished: [],
    events: [],
  };
}

/**
 * The un-knotted star whose surface is closest to `from` (the moth), and how
 * far away that surface is. -1 if none left.
 */
/** Full turns of silk needed per slingshot tier, and the top tier. */
export const SLINGSHOT_MAX_TIER = 3;

/**
 * Slingshot wind-up while anchored on a finished star: `tier` = full 360°
 * turns of silk laid on it (0–3), `progress` = how far toward the next tier.
 */
export function slingshotTier(s: SilkState): { tier: number; progress: number; star: number } {
  if (s.phase !== "anchored" || s.pinStar < 0 || !s.finished.includes(s.pinStar)) {
    return { tier: 0, progress: 0, star: -1 };
  }
  const w = s.wraps.find((wr) => wr.star === s.pinStar);
  const turns = w ? Math.max(0, w.arc) / (Math.PI * 2) : 0;
  const tier = Math.min(SLINGSHOT_MAX_TIER, Math.floor(turns));
  return { tier, progress: tier >= SLINGSHOT_MAX_TIER ? 1 : turns - tier, star: s.pinStar };
}

export function nearestStar(s: SilkState, stars: SilkStar[], from: Vec): { star: number; gap: number } {
  const knotted = new Set(s.knots.map((k) => k.star));
  let star = -1, gap = Infinity;
  for (let i = 0; i < stars.length; i++) {
    if (knotted.has(i) || s.popped.includes(i)) continue;
    const g = dist(from.x, from.y, stars[i].x, stars[i].y) - stars[i].r;
    if (g < gap) { gap = g; star = i; }
  }
  return { star, gap };
}

/**
 * Send the butterfly to the star nearest the moth. She latches only if she
 * reaches it within `latchRange` of the moth (see stepSilk "flying"), on the
 * side facing the moth at the moment she arrives — so the player times it.
 */
export function releaseButterfly(s: SilkState, stars: SilkStar[], moth: Vec): boolean {
  if (s.phase !== "follow") return false;
  const { star } = nearestStar(s, stars, moth);
  if (star < 0) return false;
  s.phase = "fetch"; // fly to the moth for the silk, then carry it out
  s.fetchT = 0;
  s.targetStar = star;
  s.events.push({ type: "release", star });
  return true;
}

/** Drop the silk and bring the butterfly back to the moth. */
export function recallButterfly(s: SilkState, moth: Vec) {
  resetSilk(s, moth);
  s.events.push({ type: "recall" });
}

/** Is star `i` in the constellation being tied? */
export function inGroup(s: SilkState, stars: SilkStar[], i: number): boolean {
  return (stars[i]?.group ?? null) === s.group;
}

/** Back to patrolling with no silk — she keeps where she is and her patrol. */
function resetSilk(s: SilkState, moth: Vec) {
  const { events, butterfly, bvel, patrolT, finished } = s;
  Object.assign(s, createSilk(moth));
  Object.assign(s, { events, butterfly: { ...butterfly }, bvel: { ...bvel }, patrolT, finished });
}

// ─── Live geometry ────────────────────────────────────────────────────────────

const _a: Vec = { x: 0, y: 0 };
const _b: Vec = { x: 0, y: 0 };

/** Recompute every wrap's tangent points and arc (arc tracked continuously). */
function updateGeometry(s: SilkState, stars: SilkStar[], moth: Vec) {
  const w = s.wraps;
  for (let i = 0; i < w.length; i++) {
    const cur = stars[w[i].star];
    // Entry: tangent from previous body (pin point or previous wrapped star)
    if (i === 0) {
      tangentLine(s.pin.x, s.pin.y, 0, 1, cur.x, cur.y, cur.r, w[i].dir, _a, _b);
    } else {
      const prev = stars[w[i - 1].star];
      tangentLine(prev.x, prev.y, prev.r, w[i - 1].dir, cur.x, cur.y, cur.r, w[i].dir, _a, _b);
      w[i - 1].exit.x = _a.x; w[i - 1].exit.y = _a.y;
    }
    w[i].entry.x = _b.x; w[i].entry.y = _b.y;
  }
  if (w.length > 0) {
    const last = w[w.length - 1];
    const cur = stars[last.star];
    tangentLine(cur.x, cur.y, cur.r, last.dir, moth.x, moth.y, 0, 1, _a, _b);
    last.exit.x = _a.x; last.exit.y = _a.y;
  }
  for (const wr of w) {
    const st = stars[wr.star];
    wr.entryAngle = Math.atan2(wr.entry.y - st.y, wr.entry.x - st.x);
    wr.exitAngle = Math.atan2(wr.exit.y - st.y, wr.exit.x - st.x);
    const raw = (wr.exitAngle - wr.entryAngle) * wr.dir;
    wr.arc += wrapPi(raw - wr.arc);
  }
}

function freeSpanStart(s: SilkState): Vec {
  return s.wraps.length > 0 ? s.wraps[s.wraps.length - 1].exit : s.pin;
}

/** Live silk as a polyline: pin → wraps (with arcs) → moth. */
function livePath(s: SilkState, stars: SilkStar[], moth: Vec | null, out: Vec[]) {
  out.push({ ...s.pin });
  for (const w of s.wraps) {
    out.push({ ...w.entry });
    pushArc(out, stars[w.star], w.entryAngle, w.arc, w.dir);
    out.push({ ...w.exit });
  }
  if (moth) out.push({ x: moth.x, y: moth.y });
}

/** Whole silk as a polyline, for rendering and length. */
export function silkPath(s: SilkState, stars: SilkStar[], moth: Vec): Vec[] {
  const out: Vec[] = [];
  switch (s.phase) {
    case "follow":
    case "fetch":
      break; // she isn't carrying the silk
    case "flying":
      out.push({ ...s.butterfly }, { x: moth.x, y: moth.y });
      break;
    case "anchored":
      out.push(...s.frozen);
      livePath(s, stars, moth, out);
      break;
    case "firing":
      out.push(...s.frozen);
      break;
  }
  return out;
}

export function silkLength(s: SilkState, stars: SilkStar[], moth: Vec): number {
  return polylineLength(silkPath(s, stars, moth));
}

// ─── Step ─────────────────────────────────────────────────────────────────────

function tieKnot(s: SilkState, stars: SilkStar[], at: Vec, onPinStar: boolean) {
  const last = s.wraps[s.wraps.length - 1];
  const seg: Vec[] = [];
  livePath(s, stars, null, seg);
  seg.push({ x: at.x, y: at.y });
  // Drop the duplicate pin when appending to an existing frozen run
  const add = s.frozen.length > 0 ? seg.slice(1) : seg;
  s.frozen.push(...add);
  s.frozenLength = polylineLength(s.frozen);

  s.knots.push({ star: last.star, x: at.x, y: at.y, at: s.frozenLength, dir: last.dir });
  s.pin = { x: at.x, y: at.y };
  s.pinStar = onPinStar ? last.star : -1;
  s.wraps = [];
  s.events.push({ type: "knot", star: last.star });
}

/**
 * A knot ties when the silk comes all the way round (360°) to where it first
 * touched the star; the knot sits on the star at that point.
 */
function checkKnot(s: SilkState, stars: SilkStar[]): boolean {
  const n = s.wraps.length;
  if (n === 0) return false;
  const last = s.wraps[n - 1];
  if (!inGroup(s, stars, last.star)) return false; // another constellation: the silk just bends round it
  if (s.knots.some((k) => k.star === last.star)) return false;
  if (s.finished.includes(last.star)) return false; // finished stars are slingshots

  // The butterfly's own star (or any star the pin sits on): the silk overlaps
  // its start once it has gone all the way around.
  const startsOnThisStar = n === 1 && s.pinStar === last.star;
  if (startsOnThisStar) {
    if (last.arc >= TAU) {
      tieKnot(s, stars, s.pin, true);
      return true;
    }
    return false;
  }

  if (last.arc >= TAU) {
    const st = stars[last.star];
    const a = last.entryAngle, r = st.r + SURFACE_EPS;
    tieKnot(s, stars, { x: st.x + Math.cos(a) * r, y: st.y + Math.sin(a) * r }, true);
    return true;
  }
  return false;
}

/**
 * Which star is being tied, and its anchor point:
 * - the most recent wrap, if that star isn't knotted yet (anchor = where the
 *   silk first touched it), else
 * - the star the pin sits on, if it isn't knotted (just landed: the butterfly).
 * Otherwise null — the last star is tied and we're searching for the next.
 */
function findTie(s: SilkState): TieAnchor | null {
  const knotted = new Set(s.knots.map((k) => k.star));
  const last = s.wraps[s.wraps.length - 1];
  if (last) {
    if (knotted.has(last.star)) return null;
    const onPin = s.wraps.length === 1 && s.pinStar === last.star;
    const p = onPin ? s.pin : last.entry;
    return { star: last.star, x: p.x, y: p.y };
  }
  if (s.pinStar >= 0 && !knotted.has(s.pinStar)) {
    return { star: s.pinStar, x: s.pin.x, y: s.pin.y };
  }
  return null;
}

/**
 * Hold the moth within `limit` of `anchor`: pull it back onto the circle and
 * turn its outward speed sideways, keeping its speed (a pendulum swing).
 */
function rigidLimit(moth: Vec, vel: Vec, ax: number, ay: number, limit: number): boolean {
  const dx = moth.x - ax, dy = moth.y - ay;
  const d = Math.hypot(dx, dy);
  if (d <= limit || d < 1e-6) return false;
  const ox = dx / d, oy = dy / d;
  moth.x = ax + ox * limit;
  moth.y = ay + oy * limit;
  const vOut = vel.x * ox + vel.y * oy;
  if (vOut > 0) {
    const speed = Math.hypot(vel.x, vel.y);
    vel.x -= vOut * ox;
    vel.y -= vOut * oy;
    const tang = Math.hypot(vel.x, vel.y);
    if (tang > 1e-6) { vel.x *= speed / tang; vel.y *= speed / tang; }
  }
  return true;
}

function resolveTension(s: SilkState, cfg: SilkConfig): ActiveTension {
  if (s.hold) return "elastic";
  return s.releasedFor < cfg.swingDelay ? "reel" : "swing";
}

/**
 * Silk pull on the moth while tying (see `ActiveTension`). Mutates moth / vel.
 *
 * Elastic/reel pull toward the tie anchor point. Rigid limits keep clear of
 * the tied star: the swing rail circles the star's centre (a circle around
 * the anchor would cut through the star) and never locks inside the star's
 * buffer, and the max length never gets short enough to block the far side.
 */
function applyTension(
  s: SilkState, stars: SilkStar[], moth: Vec, vel: Vec, dt: number, cfg: SilkConfig,
) {
  const t = s.tension;
  t.ax = 0; t.ay = 0; t.dist = 0; t.stretch = 0;
  const tie = s.tie;
  const prevMode = s.activeTension;
  s.activeTension = tie ? resolveTension(s, cfg) : "none";
  if (!tie) return;

  const star = stars[tie.star];
  const minRail = star.r + cfg.starBuffer;

  const dx = tie.x - moth.x, dy = tie.y - moth.y;
  const d = Math.hypot(dx, dy);
  t.dist = d;
  if (d < 1e-6) return;
  const nx = dx / d, ny = dy / d;
  const vOut = -(vel.x * nx + vel.y * ny); // speed moving away from the anchor

  let ax = 0, ay = 0;
  switch (s.activeTension) {
    case "elastic": {
      t.stretch = Math.max(0, d - cfg.restLength);
      if (t.stretch <= 0) break;
      let a = cfg.stiffness * t.stretch;
      // Damping only resists stretching further, so the release still whips
      if (vOut > 0) a += cfg.damping * vOut;
      ax = nx * a; ay = ny * a;
      break;
    }
    case "reel": {
      if (d <= cfg.reelMinDist) break;
      ax = nx * cfg.reelForce; ay = ny * cfg.reelForce;
      break;
    }
    case "swing": {
      // Rail around the star's centre, locked at the radius we're at when
      // swing engages (or the tied star changes)
      const cx = moth.x - star.x, cy = moth.y - star.y;
      const dc = Math.hypot(cx, cy);
      if (prevMode !== "swing" || s.swingStar !== tie.star) {
        s.swingRadius = cfg.maxLength > 0 ? Math.min(dc, cfg.maxLength) : dc;
        s.swingStar = tie.star;
      }
      const radius = Math.max(s.swingRadius, minRail);
      s.swingRadius = radius;
      t.dist = dc;
      t.stretch = Math.max(0, dc - radius);
      if (rigidLimit(moth, vel, star.x, star.y, radius)) {
        // Report the centripetal pull it took, for the readout
        const sp = Math.hypot(vel.x, vel.y);
        const a = (sp * sp) / radius;
        t.ax = (-cx / dc) * a; t.ay = (-cy / dc) * a;
      }
      break;
    }
  }

  if (ax !== 0 || ay !== 0) {
    // Inside the buffer, drop any pull aimed into the star (no grinding)
    const cx = moth.x - star.x, cy = moth.y - star.y;
    const dc = Math.hypot(cx, cy);
    if (dc < minRail && dc > 1e-6) {
      const ox = cx / dc, oy = cy / dc;
      const into = -(ax * ox + ay * oy);
      if (into > 0) { ax += into * ox; ay += into * oy; }
    }
    t.ax = ax; t.ay = ay;
    vel.x += ax * dt;
    vel.y += ay * dt;
  }

  // Max length never shorter than reaching round the far side of the buffer
  if (cfg.maxLength > 0) {
    rigidLimit(moth, vel, tie.x, tie.y, Math.max(cfg.maxLength, star.r + minRail));
  }
}

/**
 * Advance the silk by `dt`. While tying a star, `moth` / `mothVel` may be
 * adjusted by silk tension and the max length. `hold` is the hold button
 * (drives "mixed" tension).
 */
export function stepSilk(
  s: SilkState,
  stars: SilkStar[],
  moth: Vec,
  mothVel: Vec,
  dt: number,
  cfg: SilkConfig = DEFAULT_SILK_CONFIG,
  hold = false,
) {
  s.events = [];
  s.hold = hold;
  s.releasedFor = hold ? 0 : s.releasedFor + dt;
  if (s.phase !== "anchored") s.activeTension = "none";
  s.tension.ax = 0; s.tension.ay = 0; s.tension.stretch = 0; s.tension.dist = 0;
  s.tie = null;

  switch (s.phase) {
    case "follow": {
      // Patrol: cruise around the moth on a wandering orbit — the radius
      // breathes and the pace varies — steering toward it so she flows
      // alongside rather than being towed
      s.patrolT += dt;
      const t = s.patrolT;
      const ang = t * cfg.patrolOrbit + 0.9 * Math.sin(t * 0.37) + 0.5 * Math.sin(t * 0.83 + 1.3);
      const rad = cfg.patrolRadius * (0.85 + 0.25 * Math.sin(t * 0.53 + 0.7) + 0.1 * Math.sin(t * 1.31));
      // Steer relative to the moth (match its velocity, patrol on top) so she
      // keeps circling however fast it flies
      steerButterfly(s, moth.x + Math.cos(ang) * rad, moth.y + Math.sin(ang) * rad, cfg.patrolSpeed, dt, 2.2, mothVel);
      return;
    }

    case "fetch": {
      // Fly to the moth for the silk; let go and she gives up. She steers
      // relative to the moth's own velocity so she catches it in flight, and
      // never takes longer than FETCH_MAX — a press should never feel dead.
      if (!hold) { dropSilk(s); return; }
      s.fetchT += dt;
      {
        // Dart straight at the moth at full speed, on top of its own velocity
        const dx = moth.x - s.butterfly.x, dy = moth.y - s.butterfly.y;
        const d = Math.hypot(dx, dy) || 1;
        const sp = Math.min(cfg.butterflySpeed, d / dt); // don't overshoot
        s.bvel = { x: mothVel.x + (dx / d) * sp, y: mothVel.y + (dy / d) * sp };
        s.butterfly.x += s.bvel.x * dt;
        s.butterfly.y += s.bvel.y * dt;
      }
      const grab = 0.6 + 0.04 * Math.hypot(mothVel.x, mothVel.y);
      if (dist(s.butterfly.x, s.butterfly.y, moth.x, moth.y) < grab || s.fetchT >= FETCH_MAX) s.phase = "flying";
      return;
    }

    case "flying": {
      // Carrying the silk out: let go before she latches and she drops it
      if (!hold) { dropSilk(s); return; }
      const st = stars[s.targetStar];
      // Land on the side of the star facing the moth
      const ox = moth.x - st.x, oy = moth.y - st.y;
      const od = Math.hypot(ox, oy) || 1;
      const lx = st.x + (ox / od) * (st.r + SURFACE_EPS);
      const ly = st.y + (oy / od) * (st.r + SURFACE_EPS);
      const dx = lx - s.butterfly.x, dy = ly - s.butterfly.y;
      const d = Math.hypot(dx, dy);
      const step = cfg.butterflySpeed * dt;
      if (d <= step) {
        s.butterfly = { x: lx, y: ly };
        s.anchor = { x: lx, y: ly };
        s.pin = { x: lx, y: ly };
        s.pinStar = s.targetStar;
        s.group = st.group ?? null;
        s.frozen = [];
        s.frozenLength = 0;
        s.wraps = [];
        s.phase = "anchored";
        s.events.push({ type: "land", star: s.targetStar });
      } else {
        s.butterfly.x += (dx / d) * step;
        s.butterfly.y += (dy / d) * step;
        s.bvel = { x: (dx / d) * cfg.butterflySpeed, y: (dy / d) * cfg.butterflySpeed };
        // Out of silk before reaching the star: miss, she flies back
        if (cfg.latchRange > 0 && dist(s.butterfly.x, s.butterfly.y, moth.x, moth.y) > cfg.latchRange) {
          s.phase = "follow";
          s.events.push({ type: "miss", star: s.targetStar });
          s.targetStar = -1;
        }
      }
      return;
    }

    case "anchored": {
      // Stars peeled this step can't re-wrap until next step (no thrashing)
      const peeled = new Set<number>();
      for (let iter = 0; iter < 8; iter++) {
        updateGeometry(s, stars, moth);

        // Peel off the last wrap if it has unwound
        const last = s.wraps[s.wraps.length - 1];
        if (last && last.arc < 0) {
          s.wraps.pop();
          peeled.add(last.star);
          s.events.push({ type: "unwrap", star: last.star });
          continue;
        }

        if (checkKnot(s, stars)) continue;

        // Bend around any star the free span now cuts through
        const from = freeSpanStart(s);
        const skip = new Set(peeled);
        if (last) skip.add(last.star);
        const hit = firstHit(from.x, from.y, moth.x, moth.y, stars, skip);
        if (!hit) break;
        const st = stars[hit.star];
        const ux = moth.x - from.x, uy = moth.y - from.y;
        const cross = ux * (st.y - from.y) - uy * (st.x - from.x);
        const dir: Dir = cross >= 0 ? 1 : -1;
        s.wraps.push({
          star: hit.star, dir, arc: 0,
          entry: { x: 0, y: 0 }, exit: { x: 0, y: 0 },
          entryAngle: 0, exitAngle: 0,
        });
        s.events.push({ type: "wrap", star: hit.star, dir });
      }

      s.tie = findTie(s);
      applyTension(s, stars, moth, mothVel, dt, cfg);

      // Constellation complete → butterfly runs the silk
      const knotted = new Set(s.knots.map((k) => k.star));
      if (stars.length > 0 && stars.every((_, i) => knotted.has(i) || !inGroup(s, stars, i))) {
        s.phase = "firing";
        s.fireDist = 0;
        s.wraps = [];
        s.events.push({ type: "complete", group: s.group });
      }
      return;
    }

    case "firing": {
      // Starts at fireSpeed and picks up pace at each star, so big
      // constellations don't drag and the fireworks overlap
      const speed = Math.min(cfg.fireSpeedMax, cfg.fireSpeed * Math.pow(cfg.fireRamp, s.popped.length));
      s.fireDist = Math.min(s.frozenLength, s.fireDist + speed * dt);
      s.butterfly = pointAlong(s.frozen, s.fireDist);
      for (const k of s.knots) {
        if (k.at <= s.fireDist && !s.popped.includes(k.star)) {
          s.popped.push(k.star);
          s.events.push({ type: "pop", star: k.star, knot: { ...k } });
        }
      }
      if (s.fireDist >= s.frozenLength) resetSilk(s, moth);
      return;
    }
  }
}

/**
 * Steer the butterfly toward (tx, ty): her velocity eases toward a desired
 * velocity (arrive-style, capped at `maxSpeed`), so she swoops rather than snaps.
 */
function steerButterfly(
  s: SilkState, tx: number, ty: number, maxSpeed: number, dt: number, response = 2.2, base?: Vec,
) {
  const dx = tx - s.butterfly.x, dy = ty - s.butterfly.y;
  const d = Math.hypot(dx, dy);
  const want = Math.min(maxSpeed, d * 2.4);
  // `base`: the frame she's moving in (e.g. the moth's velocity)
  const vx = (d > 1e-6 ? (dx / d) * want : 0) + (base?.x ?? 0);
  const vy = (d > 1e-6 ? (dy / d) * want : 0) + (base?.y ?? 0);
  const k = 1 - Math.exp(-dt * response);
  s.bvel.x += (vx - s.bvel.x) * k;
  s.bvel.y += (vy - s.bvel.y) * k;
  s.butterfly.x += s.bvel.x * dt;
  s.butterfly.y += s.bvel.y * dt;
}

/** She lets go of the silk before latching and goes back to patrolling. */
function dropSilk(s: SilkState) {
  s.phase = "follow";
  s.events.push({ type: "drop" });
  s.targetStar = -1;
}

function pointAlong(pts: Vec[], d: number): Vec {
  if (pts.length === 0) return { x: 0, y: 0 };
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const seg = dist(pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y);
    if (acc + seg >= d) {
      const f = seg > 0 ? (d - acc) / seg : 0;
      return {
        x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * f,
        y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * f,
      };
    }
    acc += seg;
  }
  return { ...pts[pts.length - 1] };
}
