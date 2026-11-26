/**
 * A constellation run — pure sim, no rendering or storage.
 *
 * Tracks which stars have knotted and popped this run, the fireworks they
 * burst into (balanced so a constellation is never too sparse), when the red
 * strings fade in, and the player's art: every persistent firework kept,
 * rebuilt exactly from its seed. Finished stars (a firework in the art) are
 * slingshots, not knots.
 *
 * Saving the art is the caller's job: `artDirty` is set whenever it changes.
 */

import { fullnessPercentile, generateFirework, hashSeed, pickBalancedSeed, randomSeed } from "../fireworks/fireworkSpec";
import { ActiveFirework, fireworkDone } from "../fireworks/drawFirework";
import { SilkStar } from "../silk/silkRope";
import { loadJson, saveJson } from "../io";

/** Everything needed to rebuild a firework exactly — the spec is regenerated. */
export interface ArtPiece {
  seed: number;
  x: number;
  y: number;
  size: number;
  rotation: number;
}

export interface Art {
  /** This player's seed — random per person, so no two players' art match. */
  playerSeed: number;
  /** Constellations finished so far; mixed into seeds so every run differs. */
  runs: number;
  pieces: ArtPiece[];
}

export interface RunTuning {
  /** Firework outer radius (world units). */
  fireworkSize: number;
  /** Fireworks stay as a finished art piece instead of fading. */
  persistent: boolean;
  /** Constellations must average at least this fullness percentile. */
  fullnessTarget: number;
}

export interface RunState {
  /** Sim time each star was popped (flame swell) / its knot tied (flame fill). */
  popAt: Map<number, number>;
  knotAt: Map<number, number>;
  /** When each constellation's red strings fade in (after its fireworks fade), by group key. */
  revealAt: Map<string, number>;
  fireworks: ActiveFirework[];
  /** Fullness of this run's pops so far, for constellation balancing. */
  balance: { run: number; previous: number[] };
  art: Art;
  /** Set when the art changes and should be saved. */
  artDirty: boolean;
  /** Scheduled test pops: sim time → star index. */
  chain: { at: number; star: number }[];
  /**
   * Constellations charted in earlier visits (group keys; the caller fills it
   * from the survey log). They come back lit: their stars finished (so
   * slingshots) and their red strings showing. Kept by `resetRun`; cleared
   * with the art.
   */
  charted: Set<string>;
}

export function emptyArt(playerSeed = randomSeed()): Art {
  return { playerSeed, runs: 0, pieces: [] };
}

/** The player's art saved under `key`, or fresh art if there's none (or it's unreadable). */
export function loadArt(key: string): Art {
  const a = loadJson(key) as Partial<Art> | null;
  return a && typeof a.playerSeed === "number" && Array.isArray(a.pieces) ? (a as Art) : emptyArt();
}

export function saveArt(key: string, art: Art) {
  saveJson(key, art);
}

export function createRun(art: Art = emptyArt()): RunState {
  return {
    popAt: new Map(),
    knotAt: new Map(),
    revealAt: new Map(),
    fireworks: [],
    balance: { run: -1, previous: [] },
    art,
    artDirty: false,
    charted: new Set(),
    chain: [],
  };
}

/** New constellation: forget this run's progress; finished art stays. */
export function resetRun(run: RunState) {
  run.popAt.clear();
  run.knotAt.clear();
  run.revealAt.clear();
  run.fireworks = run.fireworks.filter((fw) => fw.persistent);
  run.chain = [];
}

let fireworkIds = 0;

export function pieceToFirework(p: ArtPiece, age: number): ActiveFirework {
  return {
    id: ++fireworkIds,
    spec: generateFirework(p.seed, { size: p.size, rotation: p.rotation }),
    x: p.x, y: p.y, age, persistent: true,
  };
}

/** Load saved art: already-finished pieces appear on their settled frame. */
export function restoreArt(run: RunState, art: Art) {
  run.art = art;
  run.fireworks = art.pieces.map((p) => pieceToFirework(p, 1e6));
}

/** Key for a star's constellation ("" when stars aren't grouped). */
export const groupKey = (st: SilkStar | undefined) => st?.group ?? "";

/** Indices of the stars in the same constellation as star `i`. */
export function groupOf(stars: SilkStar[], i: number): number[] {
  const g = groupKey(stars[i]);
  const out: number[] = [];
  stars.forEach((st, j) => { if (groupKey(st) === g) out.push(j); });
  return out;
}

/** When a constellation's red strings start to fade in, or null if not yet. */
export function revealTime(run: RunState, group = ""): number | null {
  return run.revealAt.get(group) ?? (run.charted.has(group) ? -Infinity : null);
}

/** A star is finished when its firework is kept in the art. */
export function isFinished(art: Art, st: SilkStar): boolean {
  return art.pieces.some((p) => Math.abs(p.x - st.x) < 1e-3 && Math.abs(p.y - st.y) < 1e-3);
}

/** Star `i` is done: popped by a chain this session, charted in an earlier visit, or kept in the art. */
export function isStarDone(run: RunState, st: SilkStar, i: number): boolean {
  return run.popAt.has(i) || run.charted.has(groupKey(st)) || isFinished(run.art, st);
}

/**
 * Indices of the finished stars (see `isStarDone`). They're slingshots, not
 * knots.
 */
export function finishedStars(run: RunState, stars: SilkStar[]): number[] {
  const out: number[] = [];
  stars.forEach((st, i) => { if (isStarDone(run, st, i)) out.push(i); });
  return out;
}

/** Where a fullness value sits in the design catalogue's distribution (0–100). */
export function percentileOf(x: number): number {
  let lo = 0, hi = 100;
  for (let i = 0; i < 12; i++) {
    const mid = (lo + hi) / 2;
    if (fullnessPercentile(mid) < x) lo = mid; else hi = mid;
  }
  return lo;
}

/**
 * Burst a star. Its design comes from this player's seed + which run this is
 * + the star, and how it was played steers it: the firework turns to face
 * where the knot was tied. Returns a note on how full it came out.
 */
export function popStar(
  run: RunState, stars: SilkStar[], i: number, t: RunTuning, time: number,
  knot?: { x: number; y: number },
): string | null {
  const st = stars[i];
  if (!st) return null;
  run.popAt.set(i, time);
  const group = groupOf(stars, i);
  // Balance fullness across this constellation's pops (see pickBalancedSeed)
  if (run.balance.run !== run.art.runs) run.balance = { run: run.art.runs, previous: [] };
  const picked = pickBalancedSeed(
    hashSeed(`${run.art.playerSeed}:${run.art.runs}:${st.id}`),
    { index: run.balance.previous.length, count: group.length, previous: run.balance.previous },
    t.fullnessTarget,
  );
  run.balance.previous.push(picked.fullness);

  const fw = addPiece(run, {
    seed: picked.seed,
    x: st.x, y: st.y,
    size: t.fireworkSize,
    rotation: knot ? Math.atan2(knot.y - st.y, knot.x - st.x) : Math.random() * Math.PI * 2,
  }, t);
  // Last star of the constellation: its red strings fade in once the fireworks fade
  const key = groupKey(st);
  if (!run.revealAt.has(key) && group.every((j) => run.popAt.has(j))) {
    run.revealAt.set(key, time + (fw.persistent ? fw.spec.fadeAt : fw.spec.endAt));
  }
  const pct = Math.round(percentileOf(picked.fullness));
  const label = (st as { name?: string }).name ?? st.id;
  return `${label} fullness p${pct}${picked.attempts > 1 ? ` (rebalanced, try ${picked.attempts})` : ""}`;
}

/** Launch a firework for this piece (kept in the art when persistent). */
export function addPiece(run: RunState, piece: ArtPiece, t: RunTuning): ActiveFirework {
  const fw = pieceToFirework(piece, 0);
  fw.persistent = t.persistent;
  run.fireworks.push(fw);
  if (fw.persistent) {
    run.art.pieces.push(piece);
    run.artDirty = true;
  }
  return fw;
}

/**
 * Constellation done: start a new run. (The silk burns up on the firing run —
 * the red strings replace it, so it isn't kept in the art.)
 */
export function finishConstellation(run: RunState) {
  run.art.runs++;
  run.artDirty = true;
}

/** Pop every star of a constellation in order, pop → pop → pop, as a fresh run. */
export function testChain(run: RunState, stars: SilkStar[], time: number, group = "") {
  run.art.runs++;
  run.artDirty = true;
  run.chain = stars
    .map((st, i) => (groupKey(st) === group ? i : -1))
    .filter((i) => i >= 0)
    .map((star, k) => ({ at: time + k * 0.35, star }));
}

export function clearArt(run: RunState) {
  run.popAt.clear();
  run.charted.clear();
  run.revealAt.clear();
  run.art = { ...run.art, pieces: [] };
  run.fireworks = [];
  run.artDirty = true;
}

/** Fireworks age on sim time (so pause / slow-mo apply); scheduled test pops fire. */
export function stepRun(
  run: RunState, stars: SilkStar[], t: RunTuning, dt: number, time: number, notes: string[],
) {
  for (const fw of run.fireworks) fw.age += dt;
  run.fireworks = run.fireworks.filter((fw) => !fireworkDone(fw));
  while (run.chain.length && run.chain[0].at <= time) {
    const note = popStar(run, stars, run.chain.shift()!.star, t, time);
    if (note) notes.push(note);
  }
}
