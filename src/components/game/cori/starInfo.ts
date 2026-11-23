/**
 * Star info — what the survey knows about each playable star
 * (public/data/star_info.json, from src/scripts/generate_star_info.mjs), and
 * how C.O-R.I reads it out when the player inspects a star.
 */

import { STAR_FACTS } from "./starFacts";
import { fetchJson } from "../io";

export interface StarInfo {
  name: string | null;
  /** "β And" */
  designation: string | null;
  /** "Beta Andromedae" */
  designationLong: string | null;
  con: string;
  spect: string | null;
  /** "giant", "main-sequence star", … */
  lumClass: string | null;
  /** Apparent / absolute visual magnitude. */
  mag: number | null;
  absmag: number | null;
  distLy: number | null;
  tempK: number | null;
  /** In Suns (bolometric luminosity, radius). */
  lumSun: number | null;
  radiusSun: number | null;
}

export type StarInfoTable = Record<string, StarInfo>;

let table: Promise<StarInfoTable> | null = null;

/** Fetched once, shared. */
export function loadStarInfo(): Promise<StarInfoTable> {
  table ??= fetchJson<StarInfoTable>("/data/star_info.json");
  table.catch(() => { table = null; });
  return table;
}

// ─── Reading it out ──────────────────────────────────────────────────────────

/** 1234.5 → "1,200"; 3.4 → "3.4". */
function fmt(v: number): string {
  if (v >= 100) return Math.round(v).toLocaleString("en-US");
  if (v >= 10) return String(Math.round(v));
  return String(Math.round(v * 10) / 10);
}

/** The colour a star's temperature gives it, as the eye sees it. */
function colourWord(t: number): string {
  if (t >= 25000) return "blue";
  if (t >= 10000) return "blue-white";
  if (t >= 7500) return "white";
  if (t >= 6000) return "yellow-white";
  if (t >= 5200) return "yellow";
  if (t >= 3900) return "orange";
  return "red";
}

/** "M0IIIvar" → "M0 III". */
function spectralType(s: string): string {
  const m = /^([OBAFGKM][0-9.]*)\s*((?:Ia|Iab|Ib|III|II|IV|V|I)(?:[-/](?:III|II|IV|V|I))?)?/.exec(s);
  return m ? [m[1], m[2]].filter(Boolean).join(" ") : s.split(/[^A-Za-z0-9.]/)[0];
}

/** How big, in terms of our own solar system. */
function sizeComparison(r: number): string | null {
  // Orbits in solar radii: Mercury 83, Venus 155, Earth 215, Mars 328
  if (r >= 328) return "In the Sun's place it would reach past Mars.";
  if (r >= 215) return "In the Sun's place it would swallow Earth.";
  if (r >= 155) return "In the Sun's place it would swallow Venus.";
  if (r >= 83) return "In the Sun's place it would swallow Mercury.";
  return null;
}

/** What to call it: "Mirach (Beta Andromedae)", or just the designation. */
export function starTitle(info: StarInfo): string {
  if (info.name && info.designationLong) return `${info.name} (${info.designationLong})`;
  return info.name ?? info.designationLong ?? "This star";
}

/** The readout, a few short sentences per bubble. */
export function describeStar(info: StarInfo): { identity: string; scale: string | null; fact: string | null } {
  const kind = [
    info.tempK ? colourWord(info.tempK) : null,
    info.lumClass ?? "star",
  ].filter(Boolean).join(" ");
  const type = info.spect ? `, type ${spectralType(info.spect)}` : "";
  const temp = info.tempK ? ` — about ${fmt(info.tempK)} K at the surface` : "";
  const article = /^[aeiou]/i.test(kind) ? "An" : "A";
  const identity = `${starTitle(info)}. ${article} ${kind}${type}${temp}.`;

  const parts: string[] = [];
  if (info.distLy) parts.push(`${fmt(info.distLy)} light-years away.`);
  const r = info.radiusSun, l = info.lumSun;
  if (r && l) {
    const width = r >= 1.5 ? `${fmt(r)} times the Sun's width` : r <= 0.7 ? `${fmt(r)} of the Sun's width` : "about the Sun's size";
    const light = l >= 1.5 ? `${fmt(l)} times its light` : "about as bright as the Sun";
    parts.push(`${width[0].toUpperCase()}${width.slice(1)}, ${light}.`);
    const cmp = sizeComparison(r);
    if (cmp) parts.push(cmp);
  }
  const fact = info.name ? STAR_FACTS[info.name] ?? null : null;
  return { identity, scale: parts.length ? parts.join(" ") : null, fact };
}
