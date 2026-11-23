"use client";

import { motion, AnimatePresence } from "framer-motion";
import { useMemo } from "react";
import { Crystal } from "@/components/shared/ui/effects/crystal";
import { DUR, EASE } from "@/components/shared/lib/motion";

interface ReceiverDiamondProps {
    activeSection: string;
    onLaunch: () => void;
    isGameActive?: boolean;
}

const SECTIONS = ["about", "work", "skills", "projects", "osc", "play"];

// Diamond geometry — tall kite shape
// viewBox 0 0 200 300: top vertex (100,2), right (198,150), bottom (100,298), left (2,150)
const DIAMOND_SHAPE = "100,2 198,150 100,298 2,150";

export default function ReceiverDiamond({ activeSection, onLaunch, isGameActive }: ReceiverDiamondProps) {
    const fillLevel = useMemo(() => {
        const index = SECTIONS.indexOf(activeSection);
        if (index === -1) return 0;
        return ((index + 1) / SECTIONS.length) * 100;
    }, [activeSection]);

    const isCritical = activeSection === "play";

    return (
        <div
            className="relative w-12 h-24 flex items-center justify-center pointer-events-auto cursor-pointer group"
            onClick={isCritical ? onLaunch : undefined}
        >
            <AnimatePresence mode="wait">
                {!isGameActive ? (
                    <motion.div
                        key="crystal"
                        exit={{ scale: 0, opacity: 0, transition: { duration: DUR.slow, ease: EASE.exit } }}
                        className="relative w-full h-full"
                    >
                        <Crystal
                            shape={DIAMOND_SHAPE}
                            fillLevel={fillLevel}
                            isCritical={isCritical}
                            className="absolute inset-0 w-full h-full overflow-visible"
                        >
                            <Crystal.Aura />
                            <Crystal.Glass />
                            <Crystal.Nebula />
                            <Crystal.Sparkles count={6} />
                            <Crystal.Filigree />
                            <Crystal.Wireframe />
                            <Crystal.Pulse />
                        </Crystal>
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
