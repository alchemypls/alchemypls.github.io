import Card from "@/components/shared/ui/containers/gem/Card";
import type { SectionConfig } from "./types";

interface SkillGroupProps {
  label: string;
  items: string[];
}

function SkillGroup({ label, items }: SkillGroupProps) {
  return (
    <div className="flex flex-col items-center">
      <span className="font-mono text-signal/70 text-micro tracking-spaced uppercase text-center block">{label}</span>
      <div className="flex flex-wrap gap-2 mt-1 justify-center">
        {items.map((item) => (
          <span
            key={item}
            className="text-small text-text bg-plum border border-line rounded-sm px-2 py-0.5"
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
      <span className="text-text font-display text-body font-bold block">{school}</span>
      <span className="text-text text-small mt-1 block">{program}</span>
      <span className="text-text-faint text-micro font-mono mt-1 block">{period}</span>
      <p className="text-text-muted text-micro mt-2 leading-relaxed px-4">{details}</p>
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
        <div className="flex flex-col gap-4 tablet:gap-6 w-full">
          <div>
            <span className="font-mono text-signal/70 text-micro tracking-spaced uppercase text-center block mb-3">Education</span>
            <EducationItem 
              school="Columbia Business School"
              program="Justice Through Code (Applied AI Solutions Engineering)"
              period="Sept 2024 — June 2025"
              details="Comprehensive full-stack curriculum with specialized training in LLMs and DevOps."
            />
          </div>
          <div className="bg-line h-px w-3/4 self-center" />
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
