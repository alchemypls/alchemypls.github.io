import type { SectionConfig, DeckTab } from "./types";

function TechBadge({ label }: { label: string }) {
  return (
    <span className="text-xs text-white/80 bg-white/5 border border-white/10 rounded px-2 py-0.5">
      {label}
    </span>
  );
}

interface JobData {
  title: string;
  period: string;
  description: string;
  tech: string[];
}

const JOBS: JobData[] = [
  {
    title: "Teaching Team Assistant",
    period: "Aug 2025 — Dec 2025",
    description:
      "Provided technical guidance, code reviews, and mentorship for a cohort of adult learners transitioning into software development and AI at Columbia Business School.",
    tech: ["Python", "APIs", "Databases", "Testing"],
  },
  {
    title: "Software Engineer",
    period: "Jan 2026 — Present",
    description:
      "Contributed to CiviForm, an open-source civic tech platform streamlining government assistance applications. Authored and merged major feature improvements.",
    tech: ["CI/CD", "TypeScript", "React"],
  },
  {
    title: "Lead Expediter & Pit Master",
    period: "June 2021 — Present",
    description:
      "Led high-pressure kitchen operations at L&L Hawaiian Barbecue, optimizing workflows and quality control for over 200 orders daily.",
    tech: ["Process Optimization", "Leadership"],
  },
];

const JOB_TABS: DeckTab[] = JOBS.map((job) => ({
  label: (
    <div className="text-center">
      <span className="text-cyan-300 font-display text-sm font-semibold block">{job.title}</span>
      <span className="text-white/40 text-xs font-mono mt-1 block">{job.period}</span>
    </div>
  ),
  detail: (
    <div>
      <div className="mb-3 overflow-hidden">
        <span className="text-cyan-300 font-display text-sm font-semibold float-left">{job.title}</span>
        <span className="text-white/40 text-xs font-mono float-right mt-0.5">{job.period}</span>
      </div>
      <p className="text-white/60 text-sm leading-relaxed">{job.description}</p>
      <div className="flex flex-wrap gap-1.5 mt-4 justify-center">
        {job.tech.map((t) => (
          <TechBadge key={t} label={t} />
        ))}
      </div>
    </div>
  ),
}));

export function getExperienceSection(): SectionConfig {
  return {
    heading: "Experience",
    panelContent: (
      <p className="text-center">
        A journey through building products that matter — from teaching AI concepts to contributing
        to enterprise-level open-source platforms. Each role sharpened a different edge of the craft.
      </p>
    ),
    deckContent: null,
    deckTabs: JOB_TABS,
    orbContent: { title: "WORK EXP", date: "CAREER", role: "Software Engineer" },
  };
}
