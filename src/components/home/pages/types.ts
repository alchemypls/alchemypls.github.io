import type { ReactNode } from "react";

export interface OrbContent {
  title: string;
  date: string;
  role?: string; // omit for the play section (shows launch button instead)
}

export interface DeckTab {
  label: ReactNode;
  detail: ReactNode;
}

export interface SectionConfig {
  heading: string;
  panelContent: ReactNode;
  deckContent: ReactNode | null;
  deckTabs?: DeckTab[];
  orbContent: OrbContent;
}
