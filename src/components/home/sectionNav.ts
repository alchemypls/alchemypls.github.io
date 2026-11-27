"use client";

import { useEffect } from "react";
import { create } from "zustand";
import { pulse } from "@/components/shared/lib/projection";
import { playCue } from "@/components/shared/lib/sound";
import { DEFAULT_SECTION, SECTIONS, sectionById, sectionIndex, type SectionId } from "./sections";

/**
 * Section navigation (Shell): the active section is the URL hash (default
 * about). Every way of moving — rail, keys, wheel, swipe, the orb — goes
 * through goToSection, which pushes a history entry; back / forward and
 * pasted links come in through hashchange / popstate.
 */
interface SectionState {
  section: SectionId;
  setSection: (id: SectionId) => void;
  /** The open entry of a Menu list; a new section starts on its first. */
  entry: { section: SectionId; index: number };
  selectEntry: (index: number) => void;
}

export const useSectionStore = create<SectionState>((set, get) => ({
  section: DEFAULT_SECTION,
  setSection: (section) => set({ section }),
  entry: { section: DEFAULT_SECTION, index: 0 },
  selectEntry: (index) => set({ entry: { section: get().section, index } }),
}));

/** The open entry in the section showing. */
export const entryIndex = (s: Pick<SectionState, "section" | "entry">) =>
  s.entry.section === s.section ? s.entry.index : 0;

function fromHash(): SectionId {
  const id = typeof window === "undefined" ? "" : window.location.hash.slice(1);
  return sectionById(id)?.id ?? DEFAULT_SECTION;
}

/** Go to a section: a new history entry (#id) and the store. */
export function goToSection(id: SectionId) {
  if (useSectionStore.getState().section === id && window.location.hash === `#${id}`) return;
  window.history.pushState(null, "", `#${id}`);
  pulse(); // the update: the ring from the orb rewrites the page as it passes
  playCue("ui.section");
  useSectionStore.getState().setSection(id);
  document.title = `${sectionById(id)?.title ?? ""} · Richard Nunez`;
}

/** Step to the previous / next section (clamped at the ends). */
export function stepSection(delta: number) {
  const i = sectionIndex(useSectionStore.getState().section);
  const next = SECTIONS[Math.max(0, Math.min(SECTIONS.length - 1, i + delta))];
  if (next) goToSection(next.id);
}

/** Keep the store on the hash: on mount, hashchange and back / forward. */
export function useHashSection() {
  useEffect(() => {
    const sync = (e?: Event) => {
      const id = fromHash();
      if (e && id !== useSectionStore.getState().section) pulse();
      useSectionStore.getState().setSection(id);
      document.title = `${sectionById(id)?.title ?? ""} · Richard Nunez`;
    };
    sync();
    window.addEventListener("hashchange", sync);
    window.addEventListener("popstate", sync);
    return () => {
      window.removeEventListener("hashchange", sync);
      window.removeEventListener("popstate", sync);
    };
  }, []);
}
