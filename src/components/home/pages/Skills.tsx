import { EntryDetail } from "@/components/shared/ui/content/EntryDetail";
import { Readout } from "@/components/shared/ui/content/Readout";
import type { Entry, SectionConfig } from "./types";

const EDUCATION: Entry = {
  eyebrow: "Education",
  title: "Columbia Business School",
  meta: "Sept 2024 — June 2025",
  body: "Justice Through Code (Applied AI Solutions Engineering). Comprehensive full-stack curriculum with specialized training in LLMs and DevOps.",
  links: [{ label: "Program", href: "https://centerforjustice.columbia.edu/fairchancefutures" }],
};

const SKILL_GROUPS: { label: string; items: string[] }[] = [
  { label: "Languages & Data", items: ["Python", "TypeScript", "JavaScript", "PostgreSQL", "Pandas"] },
  { label: "Back-End & ML", items: ["Node.js", "Flask", "scikit-learn", "PyTorch", "Ollama (LLMs)"] },
  { label: "Front-End", items: ["React", "Next.js", "Three.js", "Zustand"] },
  { label: "Tools", items: ["Git", "Docker", "CI/CD", "AWS"] },
];

export function getSkillsSection(): SectionConfig {
  return {
    panelContent: (
      <p>
        A formal foundation in Applied AI Solutions Engineering combined with a versatile toolkit
        honed across the full stack. Always expanding, always sharpening.
      </p>
    ),
    orbContent: { date: "EDUCATION", role: "Tech Stack" },
    deckContent: (
      <div className="flex flex-col gap-6">
        <EntryDetail entry={EDUCATION} />
        <hr className="border-line" />
        <div className="grid grid-cols-1 gap-4 tablet:grid-cols-2">
          {SKILL_GROUPS.map((g) => (
            <Readout key={g.label} {...g} />
          ))}
        </div>
      </div>
    ),
  };
}
