/**
 * Real sky → sim stars. Pure data adapter, no rendering.
 *
 * Takes the game's node stars (`GameStar`, from autumn_nodes.json) and the
 * constellation figures (GeoJSON MultiLineStrings in [RA°, Dec°], from
 * constellations.json) and builds the stars and red-string lines the sim plays
 * on:
 * - the game's map projection (x = −RA, y = Dec, RA wrapped around 0h), scaled
 *   so star spacing matches the feel tuned in the sandbox;
 * - radius and gravity mass from apparent magnitude (brighter = bigger,
 *   heavier), radii shrunk where stars crowd so the moth can always pass
 *   between two stars;
 * - flame colour from the real spectral type;
 * - each star grouped by its constellation, so the silk ties one
 *   constellation at a time.
 */

import { GameStar } from "../types";
import { SpectralClass, spectralClass } from "../fx/starFlame";
import { SimStar, MOTH_RADIUS } from "./flight";
import { ConstellationLine } from "./world";

/** Display names of the autumn constellations, by IAU abbreviation. */
export const CONSTELLATION_NAMES: Record<string, string> = {
  And: "Andromeda", Peg: "Pegasus", Cas: "Cassiopeia", Per: "Perseus", Ari: "Aries", Tri: "Triangulum",
  Psc: "Pisces", Cet: "Cetus", Aqr: "Aquarius", PsA: "Piscis Austrinus", Gru: "Grus", Phe: "Phoenix",
  Scl: "Sculptor",
};

/** Units per degree the rest of the live game (background, zones, lines) is drawn at. */
export const GAME_UNITS_PER_DEGREE = 2;

export interface SkyOptions {
  /** Sim units per degree of sky. 6 puts neighbouring stars ~15–35 apart, like the sandbox. */
  unitsPerDegree: number;
  /** Radius of the brightest (mag ≤ 1) and dimmest (mag ≥ 5) stars. */
  radiusBright: number;
  radiusDim: number;
  /** Gravity multiplier of the brightest and dimmest stars. */
  massBright: number;
  massDim: number;
  /** Clear space kept between neighbouring stars (on top of the moth's width). */
  minGap: number;
  /** Smallest radius a crowded star is shrunk to. */
  minRadius: number;
}

export const DEFAULT_SKY: SkyOptions = {
  unitsPerDegree: 6,
  radiusBright: 2.6,
  radiusDim: 1.4,
  massBright: 1.5,
  massDim: 0.5,
  minGap: 0.9,
  minRadius: 0.35,
};

export interface SkyStar extends SimStar {
  /** The constellation (always set for sky stars). */
  group: string;
  /** The game's star id (HYG), for the store / project data. */
  gameId: string | number;
  cls: SpectralClass;
  mag: number;
  name?: string;
}

export interface Sky {
  stars: SkyStar[];
  lines: ConstellationLine[];
  /** Star indices per constellation. */
  groups: Map<string, number[]>;
  /** Line vertices that didn't land on a node star (data problems), for the log. */
  warnings: string[];
}

/** GeoJSON feature as stored in constellations.json. */
export interface ConstellationFeature {
  id: string;
  geometry: { type: string; coordinates: number[][][] };
}

/** The game's projection, at `unitsPerDegree`. RA in hours, Dec in degrees. */
export function projectSky(raHours: number, dec: number, unitsPerDegree: number) {
  const ra = raHours > 12 ? raHours - 24 : raHours;
  return { x: -(ra * 15 * unitsPerDegree), y: dec * unitsPerDegree };
}

/** Room left round the outermost constellation stars (degrees) — the play field's edge. */
export const FIELD_PAD_DEG = 4;
/** How far past the play field the background sky is drawn (degrees): covers the parallax of its deeper layers. */
export const FIELD_BG_MARGIN_DEG = 2;

/** A box in the game's projection, in degrees (x = −RA°, y = Dec°). */
export interface SkyField { x0: number; x1: number; y0: number; y1: number }

/** The play field: every node star plus `pad` degrees. The moth stays in it and the camera never looks past it. */
export function skyField(nodes: readonly { ra: number; dec: number }[], pad = FIELD_PAD_DEG): SkyField {
  const f = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
  for (const n of nodes) {
    const p = projectSky(n.ra, n.dec, 1);
    f.x0 = Math.min(f.x0, p.x); f.x1 = Math.max(f.x1, p.x);
    f.y0 = Math.min(f.y0, p.y); f.y1 = Math.max(f.y1, p.y);
  }
  return { x0: f.x0 - pad, x1: f.x1 + pad, y0: f.y0 - pad, y1: f.y1 + pad };
}

/** `f` grown by `m` degrees on every side. */
export function growField(f: SkyField, m: number): SkyField {
  return { x0: f.x0 - m, x1: f.x1 + m, y0: f.y0 - m, y1: f.y1 + m };
}

/** Angular distance (degrees, flat-sky approximation) between RA/Dec points given in degrees. */
function angDist(ra1: number, dec1: number, ra2: number, dec2: number): number {
  const dra = ((ra1 - ra2 + 540) % 360) - 180;
  return Math.hypot(dra * Math.cos((dec1 * Math.PI) / 180), dec1 - dec2);
}

/** Names come through the CSV export with stray quotes ('"Kui"', '""'). */
function cleanName(proper?: string): string | undefined {
  const name = proper?.replace(/^"+|"+$/g, "").trim();
  return name || undefined;
}

/** Line vertices must sit within this many degrees of a node star. */
const MATCH_DEG = 0.1;

export function buildSky(
  nodes: GameStar[], features: ConstellationFeature[], opts: Partial<SkyOptions> = {},
): Sky {
  const o = { ...DEFAULT_SKY, ...opts };
  const warnings: string[] = [];

  const stars: SkyStar[] = nodes.map((n) => {
    const p = projectSky(n.ra, n.dec, o.unitsPerDegree);
    const k = (5 - Math.max(1, Math.min(5, n.mag))) / 4; // 0 dim … 1 bright
    return {
      id: String(n.id),
      x: p.x, y: p.y,
      r: o.radiusDim + (o.radiusBright - o.radiusDim) * k,
      mass: o.massDim + (o.massBright - o.massDim) * k,
      group: n.constellationId,
      gameId: n.id,
      cls: spectralClass(n.spect),
      mag: n.mag,
      name: cleanName(n.proper),
    };
  });

  // Crowded stars shrink (both sides, in proportion) so there's always room
  // for the moth to fly between them
  const clearance = 2 * MOTH_RADIUS + o.minGap;
  for (let i = 0; i < stars.length; i++) {
    for (let j = i + 1; j < stars.length; j++) {
      const a = stars[i], b = stars[j];
      const room = Math.hypot(a.x - b.x, a.y - b.y) - clearance;
      if (a.r + b.r <= room) continue;
      const k = Math.max(0, room) / (a.r + b.r);
      a.r = Math.max(o.minRadius, a.r * k);
      b.r = Math.max(o.minRadius, b.r * k);
    }
  }

  const groups = new Map<string, number[]>();
  stars.forEach((s, i) => {
    if (!groups.has(s.group)) groups.set(s.group, []);
    groups.get(s.group)!.push(i);
  });

  // Figures: each stick between consecutive vertices, matched to node stars
  // (any constellation's — a figure can borrow a neighbour's star)
  const nearest = (raDeg: number, dec: number): number => {
    let best = -1, bestD = MATCH_DEG;
    nodes.forEach((n, i) => {
      const d = angDist(n.ra * 15, n.dec, raDeg, dec);
      if (d < bestD) { bestD = d; best = i; }
    });
    return best;
  };
  const lines: ConstellationLine[] = [];
  const seen = new Set<string>();
  for (const f of features) {
    if (!groups.has(f.id)) continue;
    for (const strip of f.geometry.coordinates) {
      const idx = strip.map(([ra, dec]) => {
        const i = nearest(ra, dec);
        if (i < 0) warnings.push(`${f.id}: no star at RA ${ra.toFixed(2)}° Dec ${dec.toFixed(2)}°`);
        return i;
      });
      for (let k = 1; k < idx.length; k++) {
        const a = idx[k - 1], b = idx[k];
        if (a < 0 || b < 0 || a === b) continue;
        const key = `${f.id}:${Math.min(a, b)}-${Math.max(a, b)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        lines.push({ a, b, group: f.id });
      }
    }
  }

  return { stars, lines, groups, warnings };
}

/** Bounding box of a constellation's stars (for framing the view). */
export function groupBounds(sky: Sky, group: string) {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const i of sky.groups.get(group) ?? []) {
    const s = sky.stars[i];
    minX = Math.min(minX, s.x - s.r); maxX = Math.max(maxX, s.x + s.r);
    minY = Math.min(minY, s.y - s.r); maxY = Math.max(maxY, s.y + s.r);
  }
  return { minX, maxX, minY, maxY };
}

export interface SkyProgress {
  /** Game ids of popped (reignited) stars. */
  scannedIds: (string | number)[];
  /** Per constellation, 0–1: share of its stars knotted or popped. */
  completions: Record<string, number>;
  /** Constellations whose every star has popped. */
  unlocked: string[];
}

/**
 * Where the player stands, in the shape the survey store keeps: popped stars,
 * per-constellation progress (knots on the live silk count), finished
 * constellations.
 */
export function skyProgress(
  sky: Sky, popAt: ReadonlyMap<number, number>, knots: readonly { star: number }[],
): SkyProgress {
  const knotted = new Set(knots.map((k) => k.star));
  const completions: Record<string, number> = {};
  const unlocked: string[] = [];
  for (const [g, idx] of sky.groups) {
    const popped = idx.filter((i) => popAt.has(i)).length;
    const lit = idx.filter((i) => popAt.has(i) || knotted.has(i)).length;
    completions[g] = idx.length ? lit / idx.length : 0;
    if (idx.length && popped === idx.length) unlocked.push(g);
  }
  return {
    scannedIds: [...popAt.keys()].map((i) => sky.stars[i].gameId),
    completions,
    unlocked,
  };
}
