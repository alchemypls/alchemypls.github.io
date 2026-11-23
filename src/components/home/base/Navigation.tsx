"use client";

import { useScroll, useMotionValueEvent, motion } from "framer-motion";
import { useState, useRef, useEffect, useCallback } from "react";

import StarRail from "@/components/shared/ui/containers/clear/NavBar";
import InfoBar from "./InfoBar";
import ContentOrb from "./Orb";
import ContentLayout from "./Layout";
import { useSurveyStore } from "@/store/surveyStore";
import { DUR, EASE, scrollBehavior } from "@/components/shared/lib/motion";
import {
  getAboutSection,
  getExperienceSection,
  getSkillsSection,
  getProjectsSection,
  getOSCSection,
  getPlaySection,
  type OrbContent,
} from "@/components/home/pages";

const SECTIONS = ["about", "work", "skills", "projects", "osc", "play"];

const SECTION_ORB_CONTENT: Record<string, OrbContent> = {
  about:    getAboutSection().orbContent,
  work:     getExperienceSection().orbContent,
  skills:   getSkillsSection().orbContent,
  projects: getProjectsSection().orbContent,
  osc:      getOSCSection().orbContent,
  play:     getPlaySection().orbContent,
};

export default function OrreryNavigation() {
  const containerRef = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ container: containerRef });
  const [activeSection, setActiveSection] = useState<string>("about");
  const { isGameActive } = useSurveyStore();

  // Keyboard Navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isGameActive) return;

      const currentIndex = SECTIONS.indexOf(activeSection);
      let nextIndex = currentIndex;

      if (e.key === "ArrowDown" || e.key === "ArrowRight") nextIndex = Math.min(currentIndex + 1, SECTIONS.length - 1);
      if (e.key === "ArrowUp" || e.key === "ArrowLeft") nextIndex = Math.max(currentIndex - 1, 0);

      if (nextIndex !== currentIndex && containerRef.current) {
        const container = containerRef.current;
        const maxScroll = container.scrollHeight - container.clientHeight;
        const targetScroll = (nextIndex / (SECTIONS.length - 1)) * maxScroll;
        container.scrollTo({ top: targetScroll, behavior: scrollBehavior() });
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [activeSection, isGameActive]);

  const handleScrollTo = useCallback((progress: number) => {
    if (!containerRef.current) return;
    const scrollHeight = containerRef.current.scrollHeight - containerRef.current.clientHeight;
    containerRef.current.scrollTop = progress * scrollHeight;
  }, []);

  useMotionValueEvent(scrollYProgress, "change", (latest) => {
    const index = Math.min(
      Math.floor(latest * SECTIONS.length),
      SECTIONS.length - 1
    );
    if (SECTIONS[index] && SECTIONS[index] !== activeSection) {
      setActiveSection(SECTIONS[index]);
    }
  });

  return (
    <motion.div
      className="absolute inset-0 z-50"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: DUR.scene, ease: EASE.exit } }}
    >
      {/* Invisible scrollable container — sits behind UI */}
      <div
        ref={containerRef}
        className="absolute inset-0 overflow-y-auto scrollbar-none z-0"
        style={{ scrollBehavior: "smooth" }}
      >
        <div className="h-[350vh] w-full" />
      </div>

      {/* Fixed UI components */}
      <StarRail activeSection={activeSection} scrollProgress={scrollYProgress} />
      <ContentLayout activeSection={activeSection} />
      <InfoBar
        activeSection={activeSection}
        orbContent={SECTION_ORB_CONTENT[activeSection] ?? getAboutSection().orbContent}
      />
      <ContentOrb
        activeSection={activeSection}
        scrollProgress={scrollYProgress}
        onScrollTo={handleScrollTo}
        orbContent={SECTION_ORB_CONTENT[activeSection] ?? getAboutSection().orbContent}
      />
    </motion.div>
  );
}
