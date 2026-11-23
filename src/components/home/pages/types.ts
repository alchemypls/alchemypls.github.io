import type { ReactNode } from "react";

export interface OrbContent {
  title: string;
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
}

export interface SectionConfig {
  heading: string;
  /** The section's intro: Body text, left-aligned, ≤ 2 paragraphs. */
  panelContent: ReactNode;
  /** Free-form content under the intro (Skills' readouts). */
  deckContent: ReactNode | null;
  /** Work, Projects, Open Source: a Menu list + Detail. */
  entries?: Entry[];
  orbContent: OrbContent;
}
