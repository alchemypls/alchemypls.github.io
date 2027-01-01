"use client";

import { Fragment, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { Entry } from "@/components/home/pages/types";
import { cn } from "@/components/shared/lib/utils";
import { DUR, EASE } from "@/components/shared/lib/motion";
import { Frame } from "@/components/shared/ui/containers/Frame";
import { EntryTitle, Meta } from "@/components/shared/ui/content/Text";
import { PressBurst } from "@/components/shared/ui/effects/PressBurst";

/**
 * Menu list (Containers): replaces the flip cards. Rows in a reading Frame,
 * each showing index, title and meta. The selected row has a gold title, a
 * 3px gold bar on the left and a gold wash. Arrow keys / Home / End move the
 * selection; tapping the selected row keeps it (one is always selected).
 *
 * mode "tabs" (Menu + Detail from 1280 wide): a tablist; the rows control a
 * separate Detail frame (`panelId`).
 * mode "accordion" (below 1280): the selected row opens `renderDetail(entry)`
 * in place under itself (Layouts); rows are disclosure buttons.
 */
export function MenuList({
  entries,
  selected,
  onSelect,
  label,
  idBase,
  panelId,
  mode = "tabs",
  renderDetail,
  selectedRowRef,
  scrollClassName,
  className,
}: {
  entries: Entry[];
  selected: number;
  onSelect: (i: number) => void;
  /** Accessible name of the list. */
  label: string;
  /** Prefix for the rows' ids. */
  idBase: string;
  /** Id of the Detail the rows control (tabs mode). */
  panelId?: string;
  mode?: "tabs" | "accordion";
  /** The selected entry's detail (accordion mode). */
  renderDetail?: (entry: Entry) => ReactNode;
  /** Called with the selected row's element (for the leader line). */
  selectedRowRef?: (el: HTMLButtonElement | null) => void;
  /** Scroll the rows inside the frame (classes for the scroll box). */
  scrollClassName?: string;
  className?: string;
}) {
  const rows = useRef<(HTMLButtonElement | null)[]>([]);
  const tabs = mode === "tabs";
  // Accordion: a project row tapped again shuts its tiles (it stays selected);
  // selecting another entry, here or from the orb stick, opens that one
  const [shutAt, setShutAt] = useState<number | null>(null);
  // (the list is reused across sections: a new section or entry clears it)
  const at = `${idBase}:${selected}`;
  const [seen, setSeen] = useState(at);
  if (seen !== at) {
    setSeen(at);
    setShutAt(null);
  }

  const move = (i: number) => {
    const n = entries.length;
    const next = (i + n) % n;
    onSelect(next);
    rows.current[next]?.focus();
  };
  const onKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const k = e.key;
    if (k === "ArrowDown" || k === "ArrowRight") move(i + 1);
    else if (k === "ArrowUp" || k === "ArrowLeft") move(i - 1);
    else if (k === "Home") move(0);
    else if (k === "End") move(entries.length - 1);
    else return;
    e.preventDefault();
  };

  return (
    <Frame variant="reading" pad="none" className={cn("py-2", className)} scrollClassName={scrollClassName}>
      <div
        role={tabs ? "tablist" : undefined}
        aria-label={label}
        aria-orientation={tabs ? "vertical" : undefined}
        className="flex flex-col"
      >
        {entries.map((entry, i) => {
          const on = i === selected;
          // the row's detail showing under it (accordion)
          const open = on && shutAt !== i;
          const tight = !tabs && open && !!entry.tiles;
          const regionId = `${idBase}-region-${i}`;
          return (
            <Fragment key={entry.title}>
              <button
                ref={(el) => {
                  rows.current[i] = el;
                  if (on) selectedRowRef?.(el);
                }}
                id={`${idBase}-tab-${i}`}
                type="button"
                {...(tabs
                  ? { role: "tab", "aria-selected": on, "aria-controls": panelId, tabIndex: on ? 0 : -1 }
                  : { "aria-expanded": open, "aria-controls": regionId })}
                onClick={() => {
                  if (!tabs && on && entry.tiles) setShutAt(open ? i : null);
                  else {
                    setShutAt(null);
                    onSelect(i);
                  }
                }}
                onKeyDown={(e) => onKey(e, i)}
                className={cn(
                  "group relative grid w-full grid-cols-[auto_1fr] items-baseline gap-x-3 text-left",
                  // an open project row gives its room to the tiles
                  tight ? "px-3 py-1" : "px-4 py-2 tablet:px-6",
                  "transition-colors duration-(--duration-fast) ease-(--ease-enter)",
                  "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-signal",
                  on ? "bg-gold/8 [--glow-color:var(--color-gold)]" : "hover:bg-signal/6 [--glow-color:var(--color-signal)]",
                )}
              >
                {/* the selection bar */}
                <span
                  aria-hidden="true"
                  className={cn("absolute inset-y-0 left-0 w-[3px] transition-colors", on ? "bg-gold" : "bg-transparent")}
                />
                <span className="font-mono text-micro text-text-faint">{String(i + 1).padStart(2, "0")}</span>
                <span className={cn("flex min-w-0 flex-col", tight ? "gap-0.5" : "gap-1")}>
                  <EntryTitle as="span" row className={on ? "text-gold" : "group-hover:text-text"}>
                    {entry.title}
                  </EntryTitle>
                  {/* An open project row: its eyebrow in the tech line's place (the tiles carry the tech) */}
                  {tight && entry.eyebrow ? (
                    <Meta className="text-signal">{entry.eyebrow}</Meta>
                  ) : (
                    entry.meta && <Meta>{entry.meta}</Meta>
                  )}
                </span>
                <PressBurst />
              </button>

              {/* Accordion: the selected row opens in place */}
              {!tabs && (
                <AnimatePresence initial={false}>
                  {open && renderDetail && (
                    <motion.div
                      key={regionId}
                      id={regionId}
                      role="region"
                      data-row-detail=""
                      aria-labelledby={`${idBase}-tab-${i}`}
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1, transition: { duration: DUR.enter, ease: EASE.standard } }}
                      exit={{ height: 0, opacity: 0, transition: { duration: DUR.base, ease: EASE.exit } }}
                      className="overflow-hidden"
                      // Opened project tiles: bring its row to the top of the list's scroll box
                      onAnimationComplete={(def) => {
                        if (entry.tiles && (def as { height?: unknown }).height === "auto") toTop(rows.current[i]);
                      }}
                    >
                      <div
                        className={cn(
                          "border-l-[3px] border-gold/40",
                          // project tiles run edge to edge: space is short here
                          entry.tiles ? "" : "py-3 pl-[calc(1rem+3ch)] pr-4 tablet:pl-[calc(1.5rem+3ch)] tablet:pr-6",
                        )}
                      >
                        {renderDetail(entry)}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              )}
            </Fragment>
          );
        })}
      </div>
    </Frame>
  );
}

/** Scroll the row's scroll box so the row sits at its top (jump under reduced motion). */
function toTop(row: HTMLElement | null | undefined) {
  const box = row?.closest<HTMLElement>("[data-scroll]");
  if (!row || !box) return;
  const top = row.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop;
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  box.scrollTo({ top, behavior: calm ? "auto" : "smooth" });
}
