"use client";

import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/components/shared/lib/utils";
import { DUR, EASE } from "@/components/shared/lib/motion";
import { PressBurst } from "@/components/shared/ui/effects/PressBurst";

interface ReceiverDiamondProps {
    activeSection: string;
    onLaunch: () => void;
    isGameActive?: boolean;
    /** Alive while the orb is being dragged. */
    alive?: boolean;
}

/**
 * The orb's node, as an AR mark (Effects): a 1px signal ring with a gold
 * diamond outline; glows while dragged and on Play, where pressing it launches.
 * The OrbStick replaces it in step 5.
 */
export default function ReceiverDiamond({ activeSection, onLaunch, isGameActive, alive = false }: ReceiverDiamondProps) {
    const isCritical = activeSection === "play";
    const lit = alive || isCritical;

    return (
        <div
            className="projected relative w-12 h-24 flex items-center justify-center pointer-events-auto cursor-pointer [--glow-color:var(--color-gold)]"
            onClick={isCritical ? onLaunch : undefined}
        >
            <AnimatePresence mode="wait">
                {!isGameActive ? (
                    <motion.div
                        key="node"
                        exit={{ scale: 0, opacity: 0, transition: { duration: DUR.slow, ease: EASE.exit } }}
                        className={cn(
                            "relative w-full h-full transition-[filter] duration-(--duration-base)",
                            lit && "drop-shadow-[0_0_8px_var(--color-gold)]",
                        )}
                    >
                        <svg viewBox="0 0 48 96" className="absolute inset-0 size-full overflow-visible" aria-hidden="true">
                            <circle cx="24" cy="48" r="22" fill="none" strokeWidth="1" style={{ stroke: "color-mix(in oklab, var(--color-signal) 89%, transparent)" }} />
                            <polygon
                                points="24,2 46,48 24,94 2,48"
                                strokeWidth="1"
                                style={{
                                    stroke: "color-mix(in oklab, var(--color-gold) 89%, transparent)",
                                    fill: lit ? "color-mix(in oklab, var(--color-gold) 12%, transparent)" : "color-mix(in oklab, var(--color-void) 35%, transparent)",
                                }}
                            />
                        </svg>
                        <PressBurst />
                    </motion.div>
                ) : (
                    <motion.div
                        key="star"
                        initial={{ scale: 0, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        transition={{ duration: DUR.slow, delay: DUR.base, ease: EASE.enter }}
                        className="w-4 h-4 rounded-full bg-text shadow-[0_0_20px_var(--color-text),0_0_40px_var(--color-signal)]"
                    />
                )}
            </AnimatePresence>
        </div>
    );
}
