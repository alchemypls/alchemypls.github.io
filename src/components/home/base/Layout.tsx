"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { DUR, EASE } from "@/components/shared/lib/motion";
import { useMedia } from "@/components/shared/lib/useMedia";
import { useRewrite } from "@/components/shared/lib/useRewrite";
import { Frame } from "@/components/shared/ui/containers/Frame";
import { MenuList } from "@/components/shared/ui/containers/MenuList";
import { Body } from "@/components/shared/ui/content/Text";
import { EntryDetail } from "@/components/shared/ui/content/EntryDetail";
import { Leader } from "@/components/shared/ui/Leader";
import { HowToPlay } from "@/components/home/base/HowToPlay";
import { getSectionContent } from "@/components/home/pages";
import { sectionById, type SectionId } from "@/components/home/sections";
import { useSectionStore } from "@/components/home/sectionNav";

/**
 * The content column (Layouts). Three layouts, picked per section in SECTIONS:
 * - readout (About, Skills): one 540 Frame.
 * - menu-detail (Work, Projects, Open Source): the intro Frame, then from 1280
 *   wide the Menu list (280) and its alive Detail (460; Projects 720, for its
 *   tiles) side by side with a gold
 *   leader; below 1280 one Frame whose selected row opens in place.
 * - launch (Play): one Frame with the quick guide (wider from desktop: its
 *   steps go four across); the info readout carries the title and PLAY.
 * Content stays between the rail and the bottom corners and scrolls inside
 * its Frame, never the page.
 *
 * A section switch doesn't swap the page: the windows stay (the first Frame
 * stays the first Frame) and the pulse rewrites each one as the ring from the
 * orb reaches it, nearest first (Projection). Windows the new section doesn't
 * have fade out when the ring reaches them; new ones fade in.
 */

// Clear the rail: at the 10px type floor it reaches ~84px down (Layouts said 72)
const TOP = { readout: "max(14vh, 96px)", "menu-detail": "max(8vh, 96px)", launch: "max(14vh, 96px)" } as const;
// Room kept under the column for the info readout and the orb, per tier
const COLUMN_HEIGHT = "h-[calc(100dvh-var(--top)-160px)] tablet:h-[calc(100dvh-var(--top)-200px)] desktop:h-[calc(100dvh-var(--top)-180px)]";

// An entry's detail swaps with a short fade; windows that come and go fade
const swap = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0, transition: { duration: DUR.enter, ease: EASE.enter } },
  exit: { opacity: 0, transition: { duration: DUR.base, ease: EASE.exit } },
};
const appear = {
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: { duration: DUR.enter, ease: EASE.enter } },
  exit: { opacity: 0, transition: { duration: DUR.base, ease: EASE.exit } },
};

export default function ContentLayout({ activeSection }: { activeSection: SectionId }) {
  const wide = useMedia("(min-width: 1280px)");
  const mainRef = useRef<HTMLElement>(null);

  // Two windows, each rewritten when the pulse reaches it: the first Frame
  // (readout / intro) and the Menu + Detail under it
  const firstRef = useRef<HTMLElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const aId = useRewrite(activeSection, firstRef, mainRef);
  const bId = useRewrite(activeSection, menuRef, firstRef);

  const a = sectionById(aId);
  const aConfig = getSectionContent(aId);
  const b = sectionById(bId);
  const bConfig = getSectionContent(bId);

  // The open entry of the Menu list showing (the orb stick steps it too)
  const selected = useSectionStore((s) => (s.entry.section === bId ? s.entry.index : 0));
  const select = useSectionStore((s) => s.selectEntry);

  // Focus inside a window whose content was rewritten away: <main> takes it
  const focusWasIn = useRef(false);
  useEffect(() => {
    focusWasIn.current = !!mainRef.current?.contains(document.activeElement);
  }, [activeSection]);
  useEffect(() => {
    const act = document.activeElement;
    if (focusWasIn.current && (!act || act === document.body)) {
      focusWasIn.current = false;
      mainRef.current?.focus({ preventScroll: true });
    }
  }, [aId, bId]);

  // Leader anchors (wide Menu + Detail)
  const rowRef = useRef<HTMLButtonElement | null>(null);
  const detailRef = useRef<HTMLElement | null>(null);

  if (!a || !b) return null;

  const entries = bConfig.entries ?? [];
  const entry = entries[selected];
  const idBase = `section-${bId}`;
  const panelId = `${idBase}-detail`;
  const top = TOP[a.layout];
  const launch = a.layout === "launch";
  const hasMenu = b.layout === "menu-detail";

  return (
    <div
      data-draw-in=""
      className="pointer-events-none fixed inset-0 z-20 grid content-start justify-items-center px-4 transition-[padding-top] duration-(--duration-enter) ease-(--ease-standard) tablet:px-6"
      style={{ paddingTop: top, ["--top" as string]: top } as CSSProperties}
    >
      <main
        ref={mainRef}
        id="content"
        tabIndex={-1}
        className={`flex w-full flex-col items-center gap-2 outline-none tablet:gap-4 ${COLUMN_HEIGHT}`}
      >
        {/* Launch (Play): the info readout carries the title and PLAY; the h1 is here */}
        {a.layout === "launch" && (
          <div className="sr-only">
            <h1>{a.title}</h1>
            <p>{aConfig.panelContent}</p>
          </div>
        )}

        {/* The first window: the readout, or the intro over a Menu list */}
        <AnimatePresence initial={false}>
          <motion.div
            key="first"
            {...appear}
            className={`flex w-full justify-center ${launch ? "max-h-full min-h-0 max-w-(--width-panel) desktop:max-w-[960px]" : a.layout === "readout" ? "max-h-full min-h-0 max-w-(--width-panel)" : "shrink-0 max-w-(--width-panel)"}`}
          >
            {launch ? (
              <Frame
                ref={firstRef}
                variant="reading"
                title="How to play"
                className="pointer-events-auto max-h-full w-full"
                scrollClassName=""
              >
                <HowToPlay />
              </Frame>
            ) : (
              <Frame
                ref={firstRef}
                variant="reading"
                title={a.title}
                titleAs="h1"
                className="pointer-events-auto max-h-full w-full"
                scrollClassName={a.layout === "readout" ? "" : undefined}
              >
                <Body>{aConfig.panelContent}</Body>
                {a.layout === "readout" && aConfig.deckContent && (
                  <>
                    <hr className="my-6 border-line" />
                    {aConfig.deckContent}
                  </>
                )}
              </Frame>
            )}
          </motion.div>
        </AnimatePresence>

        {/* The second window: the Menu list and its Detail */}
        <AnimatePresence initial={false}>
          {hasMenu && (
            <motion.div key="menu" ref={menuRef} {...appear} data-fit="" className="flex min-h-0 w-full flex-1 justify-center">
              {wide ? (
                /* From 1280: Menu list + Detail side by side, joined by a gold leader */
                <div className={`grid min-h-0 ${bId === "projects" ? "grid-cols-[280px_720px]" : "grid-cols-[280px_460px]"} grid-rows-[minmax(0,1fr)] items-start gap-5`}>
                  <MenuList
                    entries={entries}
                    selected={selected}
                    onSelect={select}
                    label={b.title}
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
                        <motion.div key={`${bId}-${selected}`} {...swap}>
                          <EntryDetail entry={entry} />
                        </motion.div>
                      </AnimatePresence>
                    </Frame>
                  )}
                  {entry && <Leader key={`${bId}-${selected}`} from={rowRef} to={detailRef} tone="gold" />}
                </div>
              ) : (
                /* Below 1280: one Frame; the selected row opens in place */
                <MenuList
                  mode="accordion"
                  entries={entries}
                  selected={selected}
                  onSelect={select}
                  label={b.title}
                  idBase={idBase}
                  renderDetail={(e) => <EntryDetail entry={e} inRow />}
                  className="pointer-events-auto min-h-0 w-full max-w-(--width-panel)"
                  scrollClassName=""
                />
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
}
