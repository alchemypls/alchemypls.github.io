import Card from "@/components/shared/ui/containers/gem/Card";
import type { SectionConfig } from "./types";

interface SkillGroupProps {
  label: string;
  items: string[];
}

function SkillGroup({ label, items }: SkillGroupProps) {
  return (
    <div className="flex flex-col items-center">
      <span className="text-cyan-400/70 text-[10px] tracking-[0.3em] uppercase text-center block">{label}</span>
      <div className="flex flex-wrap gap-1.5 mt-1 justify-center">
        {items.map((item) => (
          <span
            key={item}
            className="text-xs text-white/80 bg-white/5 border border-white/10 rounded px-2 py-0.5"
          >
            {item}
          </span>
        ))}
      </div>
    </div>
  );
}

function EducationItem({ school, program, period, details }: { school: string; program: string; period: string; details: string }) {
  return (
    <div className="text-center mb-3">
      <span className="text-cyan-300 font-display text-sm font-semibold block">{school}</span>
      <span className="text-white/80 text-xs mt-0.5 block">{program}</span>
      <span className="text-white/40 text-[10px] font-mono mt-0.5 block">{period}</span>
      <p className="text-white/60 text-[10px] mt-1.5 leading-relaxed px-4">{details}</p>
    </div>
  );
}

const SKILL_GROUPS: SkillGroupProps[] = [
  { label: "Languages", items: ["Python", "JavaScript", "TypeScript"] },
  { label: "Back-End / ML", items: ["Node.js", "Flask", "Scikit", "PyTorch"] },
  { label: "Front-End / DBs", items: ["React", "PostgreSQL", "Pandas"] },
  { label: "Tools", items: ["Git", "Docker", "CI/CD", "AWS"] },
];

export function getSkillsSection(): SectionConfig {
  return {
    heading: "Education & Skills",
    panelContent: (
      <p className="text-center">
        A formal foundation in Applied AI Solutions Engineering combined with a versatile toolkit 
        honed across the full stack. Always expanding, always sharpening.
      </p>
    ),
    orbContent: { title: "SKILLS", date: "EDUCATION", role: "Tech Stack" },
    deckContent: (
      <Card wide withSpacers={false}>
        <div className="flex flex-col gap-5 w-full">
          <div>
            <span className="text-cyan-400/70 text-[10px] tracking-[0.3em] uppercase text-center block mb-3">Education</span>
            <EducationItem 
              school="Columbia Business School"
              program="Justice Through Code (Applied AI Solutions Engineering)"
              period="Sept 2024 — June 2025"
              details="Comprehensive full-stack curriculum with specialized training in LLMs and DevOps."
            />
          </div>
          <div className="bg-white/10 h-px w-3/4 self-center" />
          <div className="grid grid-cols-2 gap-4">
            {SKILL_GROUPS.map((group) => (
              <SkillGroup key={group.label} {...group} />
            ))}
          </div>
        </div>
      </Card>
    ),
  };
}
