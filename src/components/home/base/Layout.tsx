"use client";

import { useState, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Children, type ReactNode } from "react";
import Card from "@/components/shared/ui/containers/gem/Card";
import { DUR, EASE } from "@/components/shared/lib/motion";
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

// ────────────────────────────────────────────────────────────
// Animation Variants
// ────────────────────────────────────────────────────────────

const deckContainerVariants = {
  hidden: {},
  visible: {
    transition: {
      staggerChildren: 0.1,
      delayChildren: 0.15,
    },
  },
  exit: {
    transition: {
      staggerChildren: 0,
      duration: DUR.base,
    },
  },
};

const deckItemVariants = {
  hidden: { y: 20, opacity: 0 },
  visible: {
    y: 0,
    opacity: 1,
    transition: { duration: DUR.enter, ease: EASE.standard },
  },
  exit: {
    opacity: 0,
    transition: { duration: DUR.base, ease: EASE.exit },
  },
} as const;

// ────────────────────────────────────────────────────────────
// ContentLayout Component
// ────────────────────────────────────────────────────────────

export default function ContentLayout({ activeSection }: ContentLayoutProps) {
  const config = useMemo(() => resolveSection(activeSection), [activeSection]);
  const layoutMode = getLayoutMode(activeSection);

  // The selection belongs to a section: a new section starts on its first tab
  const [selection, setSelection] = useState<{ section: string; index: number | null }>({ section: activeSection, index: 0 });
  const selectedIndex = selection.section === activeSection ? selection.index : 0;
  const setSelectedIndex = (update: (prev: number | null) => number | null) =>
    setSelection({ section: activeSection, index: update(selectedIndex) });

  if (layoutMode === "no-panel" || !config) return null;

  const isLarge = layoutMode === "large-panel";
  const hasDeck = config.deckContent !== null || (config.deckTabs && config.deckTabs.length > 0);
  const hasTabs = !!(config.deckTabs && config.deckTabs.length > 0);

  return (
    <div
      className="fixed inset-0 z-20 pointer-events-none grid content-start justify-items-center gap-y-2 tablet:gap-y-4"
      style={{ paddingTop: isLarge ? "14vh" : "8vh" }}
    >

      {/* Row 1 — Narrative Panel */}
      <motion.div
        className="pointer-events-auto w-[min(92vw,var(--width-panel))]"
      >
        <Card>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={activeSection}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, transition: { duration: DUR.fast, ease: EASE.exit } }}
              transition={{ duration: DUR.base, ease: EASE.enter }}
            >
              <div className="mb-4 text-center relative z-20">
                <h2 className="text-title font-display font-bold tracking-wide text-text uppercase inline-block mx-auto">
                  {config.heading}
                </h2>
              </div>
              <div className="text-body text-text-muted leading-relaxed">
                {config.panelContent}
              </div>
            </motion.div>
          </AnimatePresence>
        </Card>
      </motion.div>

      {/* Row 2a — Flip card selector [hasTabs] */}
      {hasTabs && (
        <div
          role="tablist"
          className="w-[min(92vw,var(--width-panel))] pointer-events-auto flex justify-center gap-3 tablet:gap-6"
        >
          {config.deckTabs!.map((tab, i) => (
            <Card
              key={i}
              flippable
              isFlipped={selectedIndex === i}
              onFlip={() => setSelectedIndex((prev) => (prev === i ? null : i))}
              className="h-32 tablet:h-40 cursor-pointer"
              size="sm"
            >
              {tab.label}
            </Card>
          ))}
        </div>
      )}

      {/* Row 2b — Card grid [hasDeck && !hasTabs] */}
      {hasDeck && !hasTabs && (
        <AnimatePresence mode="wait">
          <motion.div
            key={`deck-${activeSection}`}
            variants={deckContainerVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="pointer-events-auto px-4 tablet:px-0 overflow-y-auto tablet:overflow-y-visible max-h-[50vh] tablet:max-h-none w-[min(92vw,var(--width-panel))]"
          >
            <div className="grid grid-cols-1 tablet:grid-cols-3 gap-4">
              <DeckItems>{config.deckContent}</DeckItems>
            </div>
          </motion.div>
        </AnimatePresence>
      )}

      {/* Row 3 — Detail panel [hasTabs, selectedIndex !== null] */}
      {hasTabs && (
        <AnimatePresence mode="wait">
          {selectedIndex !== null && (
            <motion.div
              key={selectedIndex}
              className="w-[min(92vw,var(--width-panel))] pointer-events-auto"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10, transition: { duration: DUR.base, ease: EASE.exit } }}
              transition={{ duration: DUR.enter, ease: EASE.standard }}
            >
              <Card>
                <div className="text-body text-text-muted leading-relaxed">
                  {config.deckTabs![selectedIndex].detail}
                </div>
              </Card>
            </motion.div>
          )}
        </AnimatePresence>
      )}
    </div>
  );
}

// ────────────────────────────────────────────────────────────
// DeckItems — wraps each child in stagger animation
// ────────────────────────────────────────────────────────────

function DeckItems({ children }: { children: ReactNode }) {
  const items = Children.toArray(children);

  if (items.length === 1) {
    return (
      <motion.div variants={deckItemVariants} className="col-span-full">
        {items[0]}
      </motion.div>
    );
  }

  return (
    <>
      {items.map((child, i) => (
        <motion.div key={i} variants={deckItemVariants}>
          {child}
        </motion.div>
      ))}
    </>
  );
}
