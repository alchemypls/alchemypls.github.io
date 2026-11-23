"use client";

import { useRef, type KeyboardEvent } from "react";
import type { Entry } from "@/components/home/pages/types";
import { cn } from "@/components/shared/lib/utils";
import { Frame } from "@/components/shared/ui/containers/Frame";
import { EntryTitle, Meta } from "@/components/shared/ui/content/Text";
import { PressBurst } from "@/components/shared/ui/effects/PressBurst";

/**
 * Menu list (Containers): replaces the flip cards. A tablist in a reading
 * Frame; each row is a tab showing index, title and meta. The selected row
 * (gold title, 3px gold bar on the left, gold wash) controls the Detail.
 * Arrow keys / Home / End move the selection; tapping the selected row keeps it.
 */
export function MenuList({
  entries,
  selected,
  onSelect,
  label,
  idBase,
  panelId,
  selectedRowRef,
  className,
}: {
  entries: Entry[];
  selected: number;
  onSelect: (i: number) => void;
  /** Accessible name of the list. */
  label: string;
  /** Prefix for the rows' ids. */
  idBase: string;
  /** Id of the Detail the rows control. */
  panelId: string;
  /** Called with the selected row's element (for the leader line). */
  selectedRowRef?: (el: HTMLButtonElement | null) => void;
  className?: string;
}) {
  const rows = useRef<(HTMLButtonElement | null)[]>([]);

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
    <Frame variant="reading" pad="none" className={cn("py-2", className)}>
      <div role="tablist" aria-label={label} aria-orientation="vertical" className="flex flex-col">
        {entries.map((entry, i) => {
          const on = i === selected;
          return (
            <button
              key={entry.title}
              ref={(el) => {
                rows.current[i] = el;
                if (on) selectedRowRef?.(el);
              }}
              id={`${idBase}-tab-${i}`}
              role="tab"
              type="button"
              aria-selected={on}
              aria-controls={panelId}
              tabIndex={on ? 0 : -1}
              onClick={() => onSelect(i)}
              onKeyDown={(e) => onKey(e, i)}
              className={cn(
                "group relative grid w-full grid-cols-[auto_1fr] items-baseline gap-x-3 px-4 py-2 text-left tablet:px-6",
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
              <span className="flex min-w-0 flex-col gap-1">
                <EntryTitle as="span" row className={on ? "text-gold" : "group-hover:text-text"}>
                  {entry.title}
                </EntryTitle>
                {entry.meta && <Meta>{entry.meta}</Meta>}
              </span>
              <PressBurst />
            </button>
          );
        })}
      </div>
    </Frame>
  );
}
