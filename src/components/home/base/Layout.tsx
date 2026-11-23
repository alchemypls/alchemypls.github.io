"use client";

import { useMemo, useRef, useState, type CSSProperties } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { DUR, EASE } from "@/components/shared/lib/motion";
import { useMedia } from "@/components/shared/lib/useMedia";
import { Frame } from "@/components/shared/ui/containers/Frame";
import { MenuList } from "@/components/shared/ui/containers/MenuList";
import { Body } from "@/components/shared/ui/content/Text";
import { EntryDetail } from "@/components/shared/ui/content/EntryDetail";
import { Leader } from "@/components/shared/ui/Leader";
import { getSectionContent } from "@/components/home/pages";
import { sectionById, type SectionId } from "@/components/home/sections";

/**
 * The content column (Layouts). Three layouts, picked per section in SECTIONS:
 * - readout (About, Skills): one 540 Frame.
 * - menu-detail (Work, Projects, Open Source): the intro Frame, then from 1280
 *   wide the Menu list (280) and its alive Detail (460) side by side with a gold
 *   leader; below 1280 one Frame whose selected row opens in place.
 * - launch (Play): no frames; the info readout carries LAUNCH SHIP.
 * Content stays between the rail and the bottom corners and scrolls inside
 * its Frame, never the page.
 */

// Clear the rail: at the 10px type floor it reaches ~84px down (Layouts said 72)
const TOP = { readout: "max(14vh, 96px)", "menu-detail": "max(8vh, 96px)", launch: "max(14vh, 96px)" } as const;
// Room kept under the column for the info readout and the orb, per tier
const COLUMN_HEIGHT = "h-[calc(100dvh-var(--top)-160px)] tablet:h-[calc(100dvh-var(--top)-200px)] desktop:h-[calc(100dvh-var(--top)-180px)]";

// Section content swaps with a short fade (the projection's draw-in replaces it in step 6)
const swap = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0, transition: { duration: DUR.enter, ease: EASE.enter } },
  exit: { opacity: 0, transition: { duration: DUR.base, ease: EASE.exit } },
};

export default function ContentLayout({ activeSection }: { activeSection: SectionId }) {
  const section = sectionById(activeSection);
  const config = useMemo(() => getSectionContent(activeSection), [activeSection]);
  const wide = useMedia("(min-width: 1280px)");

  // The selection belongs to a section: a new section starts on its first entry
  const [selection, setSelection] = useState({ section: activeSection as string, index: 0 });
  const selected = selection.section === activeSection ? selection.index : 0;
  const select = (index: number) => setSelection({ section: activeSection, index });

  // Set when focus went down with the section that left
  const refocus = useRef(false);

  // Leader anchors (wide Menu + Detail)
  const rowRef = useRef<HTMLButtonElement | null>(null);
  const detailRef = useRef<HTMLElement | null>(null);

  if (!section) return null;

  const entries = config.entries ?? [];
  const entry = entries[selected];
  const idBase = `section-${activeSection}`;
  const panelId = `${idBase}-detail`;
  const top = TOP[section.layout];

  return (
    <div
      className="pointer-events-none fixed inset-0 z-20 grid content-start justify-items-center px-4 tablet:px-6"
      style={{ paddingTop: top, ["--top" as string]: top } as CSSProperties}
    >
      <AnimatePresence
        mode="wait"
        initial={false}
        // Focus was in the section that left (keys, wheel): the new one takes it
        onExitComplete={() => {
          const a = document.activeElement;
          refocus.current = !a || a === document.body || !!document.getElementById("content")?.contains(a);
        }}
      >
        <motion.main
          id="content"
          key={activeSection}
          ref={(el: HTMLElement | null) => {
            if (el && refocus.current) {
              refocus.current = false;
              el.focus({ preventScroll: true });
            }
          }}
          tabIndex={-1}
          {...swap}
          className={`flex w-full flex-col items-center gap-2 outline-none tablet:gap-4 ${COLUMN_HEIGHT}`}
        >
          {section.layout === "launch" ? (
            /* Launch: no frames; the info readout carries the title and LAUNCH SHIP */
            <div className="sr-only">
              <h1>{section.title}</h1>
              <p>{config.panelContent}</p>
            </div>
          ) : section.layout === "readout" ? (
            /* Readout: one Frame, everything in it */
            <Frame
              variant="reading"
              title={section.title}
              titleAs="h1"
              className="pointer-events-auto max-h-full w-full max-w-(--width-panel)"
              scrollClassName=""
            >
              <Body>{config.panelContent}</Body>
              {config.deckContent && (
                <>
                  <hr className="my-6 border-line" />
                  {config.deckContent}
                </>
              )}
            </Frame>
          ) : (
            <>
              {/* Intro */}
              <Frame
                variant="reading"
                title={section.title}
                titleAs="h1"
                className="pointer-events-auto w-full max-w-(--width-panel) shrink-0"
              >
                <Body>{config.panelContent}</Body>
              </Frame>

              {wide ? (
                /* From 1280: Menu list + Detail side by side, joined by a gold leader */
                <div className="grid min-h-0 flex-1 grid-cols-[280px_460px] grid-rows-[minmax(0,1fr)] items-start gap-5">
                  <MenuList
                    entries={entries}
                    selected={selected}
                    onSelect={select}
                    label={section.title}
                    idBase={idBase}
                    panelId={panelId}
                    selectedRowRef={(el) => {
                      rowRef.current = el;
                    }}
                    className="pointer-events-auto max-h-full"
                    scrollClassName=""
                  />
                  {entry && (
                    <Frame
                      ref={detailRef}
                      variant="reading"
                      alive
                      id={panelId}
                      role="tabpanel"
                      aria-labelledby={`${idBase}-tab-${selected}`}
                      className="pointer-events-auto max-h-full"
                      scrollClassName=""
                    >
                      <AnimatePresence mode="wait" initial={false}>
                        <motion.div key={selected} {...swap}>
                          <EntryDetail entry={entry} />
                        </motion.div>
                      </AnimatePresence>
                    </Frame>
                  )}
                  {entry && <Leader key={`${activeSection}-${selected}`} from={rowRef} to={detailRef} tone="gold" />}
                </div>
              ) : (
                /* Below 1280: one Frame; the selected row opens in place */
                <MenuList
                  mode="accordion"
                  entries={entries}
                  selected={selected}
                  onSelect={select}
                  label={section.title}
                  idBase={idBase}
                  renderDetail={(e) => <EntryDetail entry={e} inRow />}
                  className="pointer-events-auto min-h-0 w-full max-w-(--width-panel)"
                  scrollClassName=""
                />
              )}
            </>
          )}
        </motion.main>
      </AnimatePresence>
    </div>
  );
}
