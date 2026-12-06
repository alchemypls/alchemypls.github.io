/**
 * Field notes (the Index's fourth tab): the moth's own pages, the place for
 * C.A.L.E.B (Celestial Atlas & Lunar Exploration Bureau) to show some character. The owner's writing: three notes,
 * each unlocked by a number of constellations charted, the owner's poem in
 * three parts closing them (owner, 2026-11-26). Nothing here until the owner
 * writes it; the tab only shows once a written note is unlocked.
 */

export interface FieldNote {
  id: string;
  title: string;
  /** Unlocks once this many constellations are charted. */
  unlockAt: number;
  /** Paragraphs. */
  body: string[];
  /** This note's part of the poem (lines), shown after the body. */
  poem?: string[];
}

/** Waiting on the owner's text (sheet tab "Index · Field notes": milestones 3, 7 and all 13). */
export const FIELD_NOTES: FieldNote[] = [];
