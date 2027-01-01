import type { ReactNode } from "react";

/** The info readout's lines; its title comes from SECTIONS. */
export interface OrbContent {
  date: string;
  role?: string; // omit for the play section (shows launch button instead)
}

/**
 * One piece of work (Content Blocks): a job, project, contribution or school.
 * A Menu list row shows index / title / meta; the Detail shows all of it.
 * Links come from the owner only: leave them out rather than guess a URL.
 */
export interface Entry {
  eyebrow?: string;
  title: string;
  meta?: string;
  body?: string;
  tags?: string[];
  links?: { label: string; href: string }[];
  /**
   * Projects: show the entry as three tiles (About: body, tags and links;
   * PDF; Clip). Paths under public/, e.g. /projects/alchemy-lab/clip.mp4;
   * shot: the PDF tile's picture (phones, or no PDF); poster: the clip's
   * still until it plays. A file left out shows a placeholder.
   */
  tiles?: { pdf?: string; shot?: string; clip?: string; poster?: string };
}

/** A section's content; its id, rail label, title and layout live in home/sections.ts. */
export interface SectionConfig {
  /** The section's intro: Body text, left-aligned, ≤ 2 paragraphs. */
  panelContent: ReactNode;
  /** Free-form content under the intro (Skills' readouts). */
  deckContent: ReactNode | null;
  /** Work, Projects, Open Source: a Menu list + Detail. */
  entries?: Entry[];
  orbContent: OrbContent;
}
