"use client";

import { useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { DUR, EASE } from "@/components/shared/lib/motion";
import { Frame } from "@/components/shared/ui/containers/Frame";
import { MenuList } from "@/components/shared/ui/containers/MenuList";
import { Body } from "@/components/shared/ui/content/Text";
import { EntryDetail } from "@/components/shared/ui/content/EntryDetail";
import {
  getAboutSection,
  getExperienceSection,
  getSkillsSection,
  getProjectsSection,
  getOSCSection,
  getPlaySection,
  type SectionConfig,
} from "@/components/home/pages";

// ────────────────────────────────────────────────────────────
// Layout Types
// ────────────────────────────────────────────────────────────

type LayoutMode = "large-panel" | "small-panel-with-deck" | "no-panel";

interface ContentLayoutProps {
  activeSection: string;
}

// ────────────────────────────────────────────────────────────
// Section Resolver
// ────────────────────────────────────────────────────────────

const SECTION_GETTERS: Record<string, () => SectionConfig> = {
  about: getAboutSection,
  work: getExperienceSection,
  skills: getSkillsSection,
  projects: getProjectsSection,
  osc: getOSCSection,
  play: getPlaySection,
};

function resolveSection(section: string): SectionConfig | null {
  const getter = SECTION_GETTERS[section];
  return getter ? getter() : null;
}

function getLayoutMode(section: string): LayoutMode {
  if (section === "play") return "no-panel";
  if (section === "about") return "large-panel";
  return "small-panel-with-deck";
}

// Section content swaps with a short fade (the projection's draw-in replaces it in step 6)
const swap = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0, transition: { duration: DUR.enter, ease: EASE.enter } },
  exit: { opacity: 0, transition: { duration: DUR.base, ease: EASE.exit } },
};

const COLUMN = "pointer-events-auto w-[min(92vw,var(--width-panel))]";

// ────────────────────────────────────────────────────────────
// ContentLayout Component
// ────────────────────────────────────────────────────────────

export default function ContentLayout({ activeSection }: ContentLayoutProps) {
  const config = useMemo(() => resolveSection(activeSection), [activeSection]);
  const layoutMode = getLayoutMode(activeSection);

  // The selection belongs to a section: a new section starts on its first entry
  const [selection, setSelection] = useState({ section: activeSection, index: 0 });
  const selected = selection.section === activeSection ? selection.index : 0;
  const select = (index: number) => setSelection({ section: activeSection, index });

  if (layoutMode === "no-panel" || !config) return null;

  const isLarge = layoutMode === "large-panel";
  const entries = config.entries ?? [];
  const entry = entries[selected];
  const idBase = `section-${activeSection}`;
  const panelId = `${idBase}-detail`;

  return (
    <div
      className="fixed inset-0 z-20 pointer-events-none grid content-start justify-items-center"
      // Clear the rail: at the 10px type floor it reaches ~84px down (Layouts said 72)
      style={{ paddingTop: isLarge ? "max(14vh, 96px)" : "max(8vh, 96px)" }}
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={activeSection} {...swap} className="grid justify-items-center gap-y-2 tablet:gap-y-4">
          {/* Intro: the section's own frame, title in its header */}
          <Frame variant="reading" title={config.heading} titleAs="h1" className={COLUMN}>
            <Body>{config.panelContent}</Body>
          </Frame>

          {/* Free-form content (Skills' readouts) */}
          {config.deckContent && (
            <Frame variant="reading" className={`${COLUMN} max-h-[50vh] overflow-y-auto overscroll-contain tablet:max-h-none`}>
              {config.deckContent}
            </Frame>
          )}

          {/* Menu list + its Detail */}
          {entries.length > 0 && (
            <>
              <MenuList
                entries={entries}
                selected={selected}
                onSelect={select}
                label={config.heading}
                idBase={idBase}
                panelId={panelId}
                className={COLUMN}
              />
              {entry && (
                <Frame
                  variant="reading"
                  alive
                  id={panelId}
                  role="tabpanel"
                  aria-labelledby={`${idBase}-tab-${selected}`}
                  className={COLUMN}
                >
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.div key={selected} {...swap}>
                      <EntryDetail entry={entry} />
                    </motion.div>
                  </AnimatePresence>
                </Frame>
              )}
            </>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
