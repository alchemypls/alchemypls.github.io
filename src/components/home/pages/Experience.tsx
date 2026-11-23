import type { Entry, SectionConfig } from "./types";

// eyebrow (the company) and links wait on the owner: never guessed
const JOBS: Entry[] = [
  {
    title: "Teaching Team Assistant",
    meta: "Aug 2025 — Dec 2025",
    body: "Provided technical guidance, code reviews, and mentorship for a cohort of adult learners transitioning into software development and AI at Columbia Business School.",
    tags: ["Python", "APIs", "Databases", "Testing"],
  },
  {
    title: "Software Engineer",
    meta: "Jan 2026 — Present",
    body: "Contributed to CiviForm, an open-source civic tech platform streamlining government assistance applications. Authored and merged major feature improvements.",
    tags: ["CI/CD", "TypeScript", "React"],
  },
  {
    title: "Lead Expediter & Pit Master",
    meta: "June 2021 — Present",
    body: "Led high-pressure kitchen operations at L&L Hawaiian Barbecue, optimizing workflows and quality control for over 200 orders daily.",
    tags: ["Process Optimization", "Leadership"],
  },
];

export function getExperienceSection(): SectionConfig {
  return {
    heading: "Experience",
    panelContent: (
      <p>
        A journey through building products that matter — from teaching AI concepts to contributing
        to enterprise-level open-source platforms. Each role sharpened a different edge of the craft.
      </p>
    ),
    deckContent: null,
    entries: JOBS,
    orbContent: { title: "WORK EXP", date: "CAREER", role: "Software Engineer" },
  };
}
