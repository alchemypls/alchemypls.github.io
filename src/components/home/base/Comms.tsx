"use client";

import { useEffect, useId, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Button } from "@/components/shared/ui/Button";
import { Frame, Plate } from "@/components/shared/ui/containers/Frame";
import { DUR, EASE } from "@/components/shared/lib/motion";
import { SITE_LINKS } from "@/components/home/sections";
import { MuteToggle } from "@/components/shared/ui/MuteToggle";

function Links() {
  return (
    <>
      {SITE_LINKS.map((l) =>
        l.href ? (
          <Button key={l.label} data-cor-spot={l.label.toLowerCase()} href={l.href} size="sm" aria-label={l.external ? `${l.label} (opens in a new tab)` : l.label}>
            {l.label}
            {l.external && <span aria-hidden="true">↗</span>}
          </Button>
        ) : (
          // No URL from the owner yet: shown, but not a link
          <Button key={l.label} data-cor-spot={l.label.toLowerCase()} size="sm" disabled title="Link coming soon">
            {l.label}
            {l.external && <span aria-hidden="true">↗</span>}
          </Button>
        ),
      )}
    </>
  );
}

/**
 * The comms plate (Shell): GitHub ↗ · Résumé ↗, top-right, one move
 * from anywhere. (No Contact: the email is on the résumé and GitHub, owner
 * 2026-12-04.) Below 1100 wide (phones in the design; the plate and the
 * 420px rail don't fit side by side until ~1100) it's one LINKS button opening
 * a small Frame (Esc or a tap outside closes it).
 */
export default function Comms() {
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const onDown = (e: PointerEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  return (
    <aside aria-label="Links" data-draw-in="" className="pointer-events-auto fixed top-3 right-3 z-40 flex flex-col items-end gap-2 tablet:top-6 tablet:right-6 desktop:right-12">
      {/* From 1100 wide: the plate (narrower, it would cover the rail's labels) */}
      <Plate className="hidden items-center gap-2 min-[1100px]:flex">
        <Links />
      </Plate>

      {/* Below 1100: LINKS opens a small Frame */}
      <div ref={boxRef} className="relative min-[1100px]:hidden">
        <Button size="sm" data-cor-spot="links" aria-expanded={open} aria-controls={menuId} onClick={() => setOpen((o) => !o)}>
          Links
        </Button>
        <AnimatePresence>
          {open && (
            <motion.div
              id={menuId}
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0, transition: { duration: DUR.base, ease: EASE.enter } }}
              exit={{ opacity: 0, transition: { duration: DUR.fast, ease: EASE.exit } }}
              className="absolute right-0 top-full mt-2"
            >
              <Frame variant="reading" pad="plate" className="flex flex-col items-stretch gap-2">
                <Links />
              </Frame>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Mute, under the links (owner, 2026-12-09) */}
      <MuteToggle />
    </aside>
  );
}
