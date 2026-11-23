"use client";

import { useEffect } from "react";
import { create } from "zustand";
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
}

export const useSectionStore = create<SectionState>((set) => ({
  section: DEFAULT_SECTION,
  setSection: (section) => set({ section }),
}));

function fromHash(): SectionId {
  const id = typeof window === "undefined" ? "" : window.location.hash.slice(1);
  return sectionById(id)?.id ?? DEFAULT_SECTION;
}

/** Go to a section: a new history entry (#id) and the store. */
export function goToSection(id: SectionId) {
  if (useSectionStore.getState().section === id && window.location.hash === `#${id}`) return;
  window.history.pushState(null, "", `#${id}`);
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
    const sync = () => {
      const id = fromHash();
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
