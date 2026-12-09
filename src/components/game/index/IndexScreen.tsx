"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { cn } from "@/components/shared/lib/utils";
import { DUR, EASE } from "@/components/shared/lib/motion";
import { useMedia } from "@/components/shared/lib/useMedia";
import { useCorMenu } from "@/components/shared/lib/corMenu";
import { Frame } from "@/components/shared/ui/containers/Frame";
import { MenuList } from "@/components/shared/ui/containers/MenuList";
import { Leader } from "@/components/shared/ui/Leader";
import { Button } from "@/components/shared/ui/Button";
import { Body, EntryTitle, Eyebrow, Meta } from "@/components/shared/ui/content/Text";
import type { Entry } from "@/components/home/pages/types";
import { useSurveyLog } from "@/store/surveyLog";
import { fetchJson } from "../io";
import { CONSTELLATION_NAMES } from "../sim/sky";
import { CONSTELLATION_FACTS } from "../cor/constellations";
import { SIGHT_FACTS, buildSights } from "../cor/sights";
import { describeStar, loadStarInfo, type StarInfoTable } from "../cor/starInfo";
import type { DSOData } from "../universe/space/DSOLayer";
import { FIELD_NOTES } from "./fieldNotes";
import { CREDITS } from "./credits";

/**
 * The survey Index (Index step 3): the logbook of everything charted,
 * scanned and seen, opened from C.O.R's menu in the game. Only what you've
 * found is listed (owner: hidden until found); each tab shows found / total.
 * Field notes, the moth's pages, join as a fourth tab once one is written
 * and unlocked. The game keeps running underneath; Esc or the orb's button 2
 * closes it. Opening an entry marks it read.
 *
 * Built like a site section: a Menu list and its Detail side by side from
 * 1280 wide (joined by the gold leader), an accordion below.
 */

type TabId = "constellations" | "stars" | "sights" | "notes" | "credits";

interface Item {
  /** The log's unread key ("c:And", "s:123", "o:M31", "n:<id>"). */
  key: string;
  entry: Entry;
  /** Constellations: the silk's figure. */
  figure?: [number, number][];
  /** Field notes: paragraphs and poem lines. */
  paras?: string[];
  poem?: string[];
}

const ALL_GROUPS = Object.keys(CONSTELLATION_NAMES);

/** "2026-11-26" → "26 Nov 2026"; null → before the log kept dates. */
function day(at: string | null): string {
  if (!at) return "Before the log";
  const d = new Date(`${at}T12:00:00`);
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export default function IndexScreen() {
  const open = useCorMenu((s) => s.indexOpen);
  return <AnimatePresence>{open && <IndexPanel key="index" />}</AnimatePresence>;
}

function IndexPanel() {
  const close = () => useCorMenu.getState().setIndexOpen(false);
  const constellations = useSurveyLog((s) => s.constellations);
  const stars = useSurveyLog((s) => s.stars);
  const sightLog = useSurveyLog((s) => s.sights);
  const wide = useMedia("(min-width: 1280px)");

  // What there is to find: star info and the sights (fetched once, shared)
  const [info, setInfo] = useState<StarInfoTable | null>(null);
  const [dsos, setDsos] = useState<DSOData[] | null>(null);
  useEffect(() => {
    let live = true;
    loadStarInfo().then((t) => live && setInfo(t)).catch(() => {});
    fetchJson<DSOData[]>("/data/autumn_dsos.json").then((d) => live && setDsos(d)).catch(() => live && setDsos([]));
    return () => { live = false; };
  }, []);
  const sights = useMemo(() => buildSights(dsos ?? []), [dsos]);

  const tabs = useMemo(() => {
    const cItems: Item[] = Object.entries(constellations)
      .filter(([g]) => CONSTELLATION_NAMES[g])
      .map(([g, c]) => ({
        key: `c:${g}`,
        entry: {
          title: CONSTELLATION_NAMES[g],
          meta: `${day(c.at)}${c.times > 1 ? ` · charted ×${c.times}` : ""}`,
          body: (CONSTELLATION_FACTS[g] ?? []).join(" "),
        },
        figure: c.figure,
      }));

    const sItems: Item[] = Object.entries(stars).flatMap(([id, s]) => {
      const i = info?.[id];
      if (!i) return [];
      const d = describeStar(i);
      return [{
        key: `s:${id}`,
        entry: {
          eyebrow: CONSTELLATION_NAMES[i.con] ?? i.con,
          title: i.name ?? i.designationLong ?? i.designation ?? `Star ${id}`,
          meta: [i.designation, day(s.at)].filter(Boolean).join(" · "),
          body: [d.identity, d.scale, d.fact].filter(Boolean).join(" "),
        },
      }];
    });

    const oItems: Item[] = Object.entries(sightLog).flatMap(([id, o]) => {
      const sight = sights.find((x) => x.id === id);
      const facts = SIGHT_FACTS[id] ?? [];
      if (!facts.length) return [];
      const shown = Math.max(1, Math.min(facts.length, o.visits));
      return [{
        key: `o:${id}`,
        entry: {
          title: sight?.name ?? id,
          meta: `${day(o.at)} · ${shown} of ${facts.length} facts`,
          body: facts.slice(0, shown).join(" "),
        },
      }];
    });

    const charted = Object.keys(constellations).length;
    const nItems: Item[] = FIELD_NOTES.filter((n) => charted >= n.unlockAt).map((n) => ({
      key: `n:${n.id}`,
      entry: { eyebrow: "Field note", title: n.title },
      paras: n.body,
      poem: n.poem,
    }));

    const out: { id: TabId; label: string; count: string; items: Item[] }[] = [
      { id: "constellations", label: "Constellations", count: `${cItems.length}/${ALL_GROUPS.length}`, items: cItems },
      { id: "stars", label: "Stars", count: `${sItems.length}/${info ? Object.keys(info).length : "…"}`, items: sItems },
      { id: "sights", label: "Sights", count: `${oItems.length}/${dsos ? sights.length : "…"}`, items: oItems },
    ];
    if (nItems.length) out.push({ id: "notes", label: "Field notes", count: `${nItems.length}/${FIELD_NOTES.length}`, items: nItems });
    // Always last, and always there (owner, 2026-12-09)
    out.push({ id: "credits", label: "Credits", count: "", items: CREDITS.map((e) => ({ key: `credit:${e.title}`, entry: e })) });
    return out;
  }, [constellations, stars, sightLog, info, dsos, sights]);

  const [tabId, setTabId] = useState<TabId>("constellations");
  const tab = tabs.find((t) => t.id === tabId) ?? tabs[0];
  const [selected, setSelected] = useState(0);
  const sel = Math.min(selected, Math.max(0, tab.items.length - 1));
  const item = tab.items[sel];

  // Opening an entry reads it
  const itemKey = item?.key;
  useEffect(() => {
    if (itemKey) useSurveyLog.getState().markRead(itemKey);
  }, [itemKey]);

  // Esc closes it (and not the game: capture, before the HUD's disengage);
  // focus goes back to C.O.R's ? on close
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      close();
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      document.querySelector<HTMLElement>("[data-cor-button]")?.focus({ preventScroll: true });
    };
  }, []);

  // Focus the open tab on arrival; opening the Index clears the dot on C.O.R's ?
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  useEffect(() => {
    tabRefs.current[0]?.focus({ preventScroll: true });
    useSurveyLog.getState().notice();
  }, []);

  const pickTab = (i: number) => {
    const n = tabs.length, next = (i + n) % n;
    setTabId(tabs[next].id);
    setSelected(0);
    tabRefs.current[next]?.focus();
  };
  const onTabKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    if (e.key === "ArrowRight") pickTab(i + 1);
    else if (e.key === "ArrowLeft") pickTab(i - 1);
    else if (e.key === "Home") pickTab(0);
    else if (e.key === "End") pickTab(tabs.length - 1);
    else return;
    e.preventDefault();
  };
  // Arrows here move through the Index, not the moth
  const keepKeys = (e: KeyboardEvent) => {
    if (e.key.startsWith("Arrow") || e.key === "Home" || e.key === "End") e.stopPropagation();
  };

  const rowRef = useRef<HTMLButtonElement | null>(null);
  const detailRef = useRef<HTMLElement>(null);
  const idBase = `index-${tab.id}`;
  const panelId = `${idBase}-detail`;
  const entries = tab.items.map((it) => it.entry);

  return (
    <motion.div
      role="dialog"
      aria-modal="false"
      aria-labelledby="index-title"
      onKeyDown={keepKeys}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0, transition: { duration: DUR.enter, ease: EASE.enter } }}
      exit={{ opacity: 0, transition: { duration: DUR.base, ease: EASE.exit } }}
      className="pointer-events-none fixed inset-x-0 top-0 bottom-44 tablet:bottom-28 z-50 flex flex-col items-center gap-2 px-4 pt-16 tablet:gap-4 tablet:px-6 tablet:pt-20"
    >
      {/* Header: title, tabs, close */}
      <Frame variant="reading" pad="none" className="pointer-events-auto w-full max-w-(--width-panel) px-4 py-3 desktop:max-w-[760px]">
        <div className="flex items-center justify-between gap-3">
          <h2 id="index-title" className="font-display text-sm uppercase tracking-spaced text-text">Survey Index</h2>
          <Button size="sm" variant="quiet" onClick={close} aria-keyshortcuts="Escape">
            Close <span aria-hidden="true" className="hidden text-text-faint tablet:inline">Esc</span>
          </Button>
        </div>
        <div role="tablist" aria-label="Index" className="mt-3 flex flex-wrap gap-x-4 gap-y-1">
          {tabs.map((t, i) => {
            const on = t.id === tab.id;
            return (
              <button
                key={t.id}
                ref={(el) => { tabRefs.current[i] = el; }}
                type="button"
                role="tab"
                id={`index-tab-${t.id}`}
                aria-selected={on}
                aria-controls={`index-panel-${t.id}`}
                tabIndex={on ? 0 : -1}
                onClick={() => pickTab(i)}
                onKeyDown={(e) => onTabKey(e, i)}
                className={cn(
                  "border-b-2 pb-1 font-mono text-micro uppercase tracking-wide transition-colors",
                  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal",
                  on ? "border-gold text-gold" : "border-transparent text-text-muted hover:text-text",
                )}
              >
                {t.label} <span className="text-text-faint">{t.count}</span>
              </button>
            );
          })}
        </div>
      </Frame>

      {/* The list and the open entry */}
      <div id={`index-panel-${tab.id}`} role="tabpanel" aria-labelledby={`index-tab-${tab.id}`} className="flex min-h-0 w-full flex-1 justify-center">
        {tab.items.length === 0 ? (
          <Frame variant="reading" className="pointer-events-auto h-fit w-full max-w-(--width-panel)">
            <Meta>Nothing logged yet.</Meta>
          </Frame>
        ) : wide ? (
          <div className="grid min-h-0 grid-cols-[280px_460px] grid-rows-[minmax(0,1fr)] items-start gap-5">
            <MenuList
              entries={entries}
              selected={sel}
              onSelect={setSelected}
              label={tab.label}
              idBase={idBase}
              panelId={panelId}
              selectedRowRef={(el) => { rowRef.current = el; }}
              className="pointer-events-auto max-h-full"
              scrollClassName=""
            />
            {item && (
              <Frame
                ref={detailRef}
                variant="reading"
                alive
                id={panelId}
                role="tabpanel"
                aria-labelledby={`${idBase}-tab-${sel}`}
                className="pointer-events-auto max-h-full"
                scrollClassName=""
              >
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={item.key}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1, transition: { duration: DUR.base, ease: EASE.enter } }}
                    exit={{ opacity: 0, transition: { duration: DUR.fast, ease: EASE.exit } }}
                  >
                    <IndexDetail item={item} />
                  </motion.div>
                </AnimatePresence>
              </Frame>
            )}
            {item && <Leader key={item.key} from={rowRef} to={detailRef} tone="gold" />}
          </div>
        ) : (
          <MenuList
            mode="accordion"
            entries={entries}
            selected={sel}
            onSelect={setSelected}
            label={tab.label}
            idBase={idBase}
            renderDetail={(e) => {
              const it = tab.items.find((x) => x.entry === e);
              return it ? <IndexDetail item={it} inRow /> : null;
            }}
            className="pointer-events-auto min-h-0 w-full max-w-(--width-panel)"
            scrollClassName=""
          />
        )}
      </div>
    </motion.div>
  );
}

/** One entry in full: eyebrow, title, meta, its text; a constellation's figure; a field note's poem. */
function IndexDetail({ item, inRow = false }: { item: Item; inRow?: boolean }) {
  const e = item.entry;
  return (
    <div className="flex flex-col items-start">
      {e.eyebrow && <Eyebrow>{e.eyebrow}</Eyebrow>}
      {!inRow && <EntryTitle as="h3" className={e.eyebrow ? "mt-1" : undefined}>{e.title}</EntryTitle>}
      {e.meta && !inRow && <Meta className="mt-1">{e.meta}</Meta>}
      {item.figure && item.figure.length > 1 && <Figure points={item.figure} name={e.title} />}
      {(e.body || item.paras) && (
        <Body className="mt-3">
          {e.body && <p>{e.body}</p>}
          {item.paras?.map((p, i) => <p key={i}>{p}</p>)}
        </Body>
      )}
      {!!e.links?.length && (
        <div className="mt-4 flex flex-wrap gap-2">
          {e.links.map((l) => (
            <Button key={l.href} href={l.href} size="sm" variant="quiet" aria-label={`${l.label} (opens in a new tab)`}>
              {l.label} <span aria-hidden="true">↗</span>
            </Button>
          ))}
        </div>
      )}
      {item.poem && (
        <Body className="mt-3 italic">
          <p>
            {item.poem.map((l, i) => (
              <span key={i} className="block">{l}</span>
            ))}
          </p>
        </Body>
      )}
    </div>
  );
}

/** The figure your silk made when you charted it, in the projection's teal. */
function Figure({ points, name }: { points: [number, number][]; name: string }) {
  const { d, vb } = useMemo(() => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y] of points) {
      x0 = Math.min(x0, x); x1 = Math.max(x1, x);
      y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    const pad = Math.max(x1 - x0, y1 - y0) * 0.06 + 0.5;
    // Sim y points up; SVG y points down
    const path = points.map(([x, y], i) => `${i ? "L" : "M"}${(x - x0 + pad).toFixed(1)} ${(y1 - y + pad).toFixed(1)}`).join("");
    return { d: path, vb: `0 0 ${(x1 - x0 + 2 * pad).toFixed(1)} ${(y1 - y0 + 2 * pad).toFixed(1)}` };
  }, [points]);
  return (
    <svg
      role="img"
      aria-label={`${name}, as your silk tied it`}
      viewBox={vb}
      preserveAspectRatio="xMidYMid meet"
      className="mt-3 h-36 w-full"
    >
      <path d={d} fill="none" stroke="var(--color-signal)" strokeOpacity="0.85" strokeWidth="1.25" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}
