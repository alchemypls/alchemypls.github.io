"use client";

import { useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import { Crystal } from "@/components/shared/ui/effects/crystal";
import { ResponsiveSparkles } from "@/components/shared/ui/animations/HoverSparkles";
import { TopCornerSpacers, BottomCornerSpacers } from "@/components/shared/ui/effects/crystal/CornerSpacers";
import { cn } from "@/components/shared/lib/utils";

const RECT_SHAPE = "0,0 300,0 300,300 0,300";

interface CardProps {
  children: ReactNode;
  className?: string;
  /** Enables hover scale + sparkles on hover. Default: false (ambient sparkles). */
  interactive?: boolean;
  /** Corner ornament + padding size. Default: "md". */
  size?: "sm" | "md";
  /** Spans full grid column width. */
  wide?: boolean;
  fillLevel?: number;
  isCritical?: boolean;
  /** Enables 3D flip behaviour. */
  flippable?: boolean;
  /** Controlled flip state (used when flippable=true). */
  isFlipped?: boolean;
  /** Click handler for flippable cards. */
  onFlip?: () => void;
  /** Whether to include floated CornerSpacers for text wrapping (default: true). Set to false for flex/grid containers. */
  withSpacers?: boolean;
}

const SIZE = {
  sm: { corner: "sm" as const, padding: "p-4 md:p-5", spacer: "sm" as const },
  md: { corner: "md" as const, padding: "p-5 md:p-6", spacer: "md" as const },
};

// ────────────────────────────────────────────────────────────
// Crystal chrome — shared between both faces and static mode
// ────────────────────────────────────────────────────────────

interface ChromeProps {
  hovered: boolean;
  active?: boolean;
  cornerSize: "sm" | "md";
  padding: string;
  spacer: "sm" | "md";
  children: ReactNode;
  backface?: boolean;
  withSpacers?: boolean;
  isTarot?: boolean;
  sparkleCount?: number;
}

function CrystalChrome({ hovered, active = false, cornerSize, padding, spacer, children, backface, withSpacers = true, isTarot = false, sparkleCount }: ChromeProps) {
  // Deep space colors for tarot card back
  const tarotNebula = ["#3b0764", "#1e1b4b", "#312e81", "#4c1d95"];
  const tarotCloud = ["#2e1065", "#172554", "#0f172a", "#1e1b4b"];
  const tarotEdge = ["#6d28d9", "#4338ca", "#5b21b6", "#3730a3"];

  return (
    <div
      className={cn("relative rounded-2xl overflow-hidden h-full", isTarot && "bg-[#04010a]")}
      style={backface !== undefined ? { backfaceVisibility: "hidden" } : undefined}
    >
      <div
        className={cn(
          "absolute inset-0 rounded-2xl border z-[6] pointer-events-none transition-all duration-300",
          isTarot
            ? (hovered
                ? "border-purple-400/50 shadow-[0_0_30px_rgba(168,85,247,0.2),inset_0_0_30px_rgba(168,85,247,0.1)]"
                : "border-purple-400/30 shadow-[0_0_20px_rgba(168,85,247,0.12),inset_0_0_20px_rgba(168,85,247,0.06)]")
            : (active
                ? "border-cyan-400/60 shadow-[0_0_35px_rgba(34,211,238,0.25),inset_0_0_35px_rgba(34,211,238,0.15)]"
                : hovered
                ? "border-cyan-400/50 shadow-[0_0_30px_rgba(34,211,238,0.2),inset_0_0_30px_rgba(34,211,238,0.1)]"
                : "border-cyan-400/30 shadow-[0_0_20px_rgba(34,211,238,0.12),inset_0_0_20px_rgba(34,211,238,0.06)]")
        )}
      />
      <Crystal
        shape={RECT_SHAPE}
        viewBox={[300, 300]}
        fillLevel={100}
        isCritical={false}
        animationScale={isTarot ? 1.5 : 1.2}
        preserveAspectRatio="none"
        className="absolute inset-0 w-full h-full z-[1]"
        {...(isTarot ? { nebulaColors: tarotNebula, cloudColors: tarotCloud, edgeColors: tarotEdge } : {})}
      >
        <Crystal.Glass />
        <Crystal.Nebula showFillLine={false} />
        {isTarot && <Crystal.Filigree />}
      </Crystal>

      {/* Dark overlay */}
      <div className={cn(
        "absolute inset-0 z-[2] pointer-events-none", 
        isTarot ? "bg-[#080c18]/60 mix-blend-multiply" : (active ? "bg-[#080c18]/30" : "bg-[#080c18]/40")
      )} />

      {sparkleCount !== undefined && sparkleCount > 0 && (
        <ResponsiveSparkles
          count={sparkleCount}
          className="absolute inset-0 z-[2] pointer-events-none transition-opacity duration-300"
        />
      )}

      {/* Central Star/Sun Motif for Tarot */}
      {isTarot && (
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-[4] w-[140px] h-[140px] text-[#C9A84C] drop-shadow-[0_0_12px_rgba(201,168,76,0.4)] pointer-events-none">
          <svg viewBox="0 0 100 100" className="w-full h-full overflow-visible">
            {/* Main outer ring */}
            <circle cx="50" cy="50" r="42" fill="none" stroke="currentColor" strokeWidth="1" />
            <circle cx="50" cy="50" r="37" fill="none" stroke="currentColor" strokeWidth="0.5" opacity="0.6" />
            
            {/* Sun rays - 16 rays, alternating straight and curved */}
            {Array.from({ length: 16 }).map((_, i) => {
              const angle = i * 22.5;
              const isStraight = i % 2 === 0;
              return (
                <g key={i} transform={`translate(50, 50) rotate(${angle})`}>
                  {isStraight ? (
                    <polygon points="-1.5,-22 0,-38 1.5,-22" fill="currentColor" />
                  ) : (
                    <path d="M -1,-22 Q -4,-28 0,-35 Q 4,-28 1,-22 Z" fill="none" stroke="currentColor" strokeWidth="0.75" />
                  )}
                </g>
              );
            })}
            
            {/* Inner body */}
            <circle cx="50" cy="50" r="22" fill="#04010a" stroke="currentColor" strokeWidth="1" />
            <circle cx="50" cy="50" r="18" fill="none" stroke="currentColor" strokeWidth="0.5" opacity="0.5" />
            {/* Center core */}
            <circle cx="50" cy="50" r="14" fill="currentColor" fillOpacity="0.15" />
            
            {/* Constellation dots in the center */}
            <circle cx="50" cy="50" r="2" fill="currentColor" />
            <circle cx="43" cy="46" r="1.5" fill="currentColor" opacity="0.8" />
            <circle cx="56" cy="44" r="1" fill="currentColor" opacity="0.6" />
            <circle cx="53" cy="57" r="1.5" fill="currentColor" opacity="0.7" />
            
            <path d="M 43 46 L 50 50 L 56 44" fill="none" stroke="currentColor" strokeWidth="0.5" opacity="0.4" />
            <path d="M 50 50 L 53 57" fill="none" stroke="currentColor" strokeWidth="0.5" opacity="0.4" />
          </svg>
        </div>
      )}

      <Crystal.Corner position="top-left" size={cornerSize} />
      <Crystal.Corner position="top-right" size={cornerSize} />
      <Crystal.Corner position="bottom-left" size={cornerSize} />
      <Crystal.Corner position="bottom-right" size={cornerSize} />
      <div className={cn("relative z-10", padding)}>
        {withSpacers && <TopCornerSpacers size={spacer} />}
        {children}
        {withSpacers && <BottomCornerSpacers size={spacer} />}
      </div>
    </div>
  );
}

export default function Card({
  children,
  className,
  interactive = false,
  size = "md",
  wide = false,
  fillLevel = 100,
  isCritical = false,
  flippable = false,
  isFlipped = false,
  onFlip,
  withSpacers = true,
}: CardProps) {
  const [hovered, setHovered] = useState(false);
  const { corner, padding, spacer } = SIZE[size];

  // ── Flippable mode ──────────────────────────────────────────
  if (flippable) {
    return (
      <div
        className={cn("relative cursor-pointer aspect-[2/3]", className)}
        style={{ perspective: "800px" }}
        onClick={onFlip}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onFocus={() => setHovered(true)}
        onBlur={() => setHovered(false)}
        tabIndex={0}
        role="tab"
        aria-selected={isFlipped}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onFlip?.();
          }
        }}
      >
        <motion.div
          className="relative w-full h-full"
          style={{ transformStyle: "preserve-3d" }}
          animate={{ rotateY: isFlipped ? 180 : 0 }}
          transition={{ duration: 0.5, ease: [0.4, 0, 0.2, 1] }}
        >
          {/* Back face (Tarot - Default state, rotateY: 0) */}
          <div
            className="absolute inset-0"
            style={{ backfaceVisibility: "hidden", transform: "rotateY(0deg)" }}
          >
            <CrystalChrome
              hovered={hovered && !isFlipped}
              cornerSize="sm"
              padding="p-4 md:p-5"
              spacer="sm"
              withSpacers={false}
              isTarot
            >
              <div className="flex flex-col items-center justify-start h-full pt-6 md:pt-8 w-full relative z-20">
                {/* Text is rendered on the Tarot back so user knows what to click */}
                <div className="w-[85%] text-center">
                  <span className="font-bold tracking-wider text-purple-100 drop-shadow-[0_4px_12px_rgba(0,0,0,0.9)] px-3 py-1.5 rounded-md bg-[#0a0520]/80 border border-purple-500/30 backdrop-blur-md inline-block">
                    {children}
                  </span>
                </div>
              </div>
            </CrystalChrome>
          </div>

          {/* Front face (Light/Face side - Revealed state, rotateY: 180) */}
          <div
            className="absolute inset-0"
            style={{ backfaceVisibility: "hidden", transform: "rotateY(180deg)" }}
          >
            <CrystalChrome
              hovered={hovered && isFlipped}
              active
              cornerSize="sm"
              padding="p-4 md:p-5"
              spacer="sm"
              withSpacers={false}
              sparkleCount={hovered && isFlipped ? 28 : 20}
            >
              <div className="flex flex-col items-center justify-center h-full relative z-20 text-center">
                <span className="font-bold tracking-wider text-white">
                  {children}
                </span>
              </div>
            </CrystalChrome>
          </div>
        </motion.div>
      </div>
    );
  }

  // ── Static mode (default) ───────────────────────────────────
  const hoverHandlers = interactive
    ? {
        onMouseEnter: () => setHovered(true),
        onMouseLeave: () => setHovered(false),
        onFocus: () => setHovered(true),
        onBlur: () => setHovered(false),
        tabIndex: 0,
      }
    : {};

  return (
    <motion.div
      className={cn(
        "relative rounded-2xl overflow-hidden",
        wide && "col-span-full",
        interactive && "cursor-default",
        className
      )}
      whileHover={interactive ? { scale: 1.02 } : undefined}
      transition={interactive ? { duration: 0.2, ease: "easeOut" } : undefined}
      {...hoverHandlers}
    >
      {/* Glow border — intensifies on hover when interactive */}
      <div
        className={cn(
          "absolute inset-0 rounded-2xl border z-[6] pointer-events-none transition-all duration-300",
          interactive && hovered
            ? "border-cyan-400/50 shadow-[0_0_30px_rgba(34,211,238,0.2),inset_0_0_30px_rgba(34,211,238,0.1)]"
            : "border-cyan-400/30 shadow-[0_0_20px_rgba(34,211,238,0.12),inset_0_0_20px_rgba(34,211,238,0.06)]"
        )}
      />

      {/* Crystal background */}
      <Crystal
        shape={RECT_SHAPE}
        viewBox={[300, 300]}
        fillLevel={fillLevel}
        isCritical={isCritical}
        animationScale={1.2}
        preserveAspectRatio="none"
        className="absolute inset-0 w-full h-full z-[1]"
      >
        <Crystal.Glass />
        <Crystal.Nebula showFillLine={false} />
      </Crystal>

      {/* Sparkles — ambient when static, hover-triggered when interactive */}
      <ResponsiveSparkles
        count={interactive ? (hovered ? 28 : 0) : 0}
        className="absolute inset-0 z-[2] pointer-events-none transition-opacity duration-300"
      />

      {/* Dark overlay for text readability */}
      <div className="absolute inset-0 bg-[#080c18]/40 z-[2] pointer-events-none" />

      {/* Corner filigree */}
      <Crystal.Corner position="top-left" size={corner} />
      <Crystal.Corner position="top-right" size={corner} />
      <Crystal.Corner position="bottom-left" size={corner} />
      <Crystal.Corner position="bottom-right" size={corner} />

      {/* Content */}
      <div className={cn("relative z-10", padding)}>
        {withSpacers && <TopCornerSpacers size={spacer} />}
        {children}
        {withSpacers && <BottomCornerSpacers size={spacer} />}
      </div>
    </motion.div>
  );
}

