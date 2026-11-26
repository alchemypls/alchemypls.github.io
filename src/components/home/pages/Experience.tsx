import type { Entry, SectionConfig } from "./types";

// Eyebrows and links from the owner (2026-11-25); CiviForm moved to Open Source (contributions, not a job)
const JOBS: Entry[] = [
  {
    eyebrow: "Justice Through Code",
    title: "Teaching Team Assistant",
    meta: "Aug 2025 — Dec 2025",
    body: "Provided technical guidance, code reviews, and mentorship for a cohort of adult learners transitioning into software development and AI at Columbia Business School.",
    tags: ["Python", "APIs", "Databases", "Testing"],
  },
  {
    eyebrow: "L&L Hawaiian Barbecue",
    title: "Lead Expediter & Pit Master",
    meta: "June 2021 — Present",
    body: "Led high-pressure kitchen operations at L&L Hawaiian Barbecue, optimizing workflows and quality control for over 200 orders daily.",
    tags: ["Process Optimization", "Leadership"],
  },
];

export function getExperienceSection(): SectionConfig {
  return {
    panelContent: (
      <p>
        A journey through building products that matter — from teaching AI concepts to contributing
        to enterprise-level open-source platforms. Each role sharpened a different edge of the craft.
      </p>
    ),
    deckContent: null,
    entries: JOBS,
    orbContent: { date: "CAREER", role: "Software Engineer" },
  };
}
