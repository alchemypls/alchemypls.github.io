import type { Entry, SectionConfig } from "./types";

// Eyebrows and links from the owner (2026-11-25); CiviForm moved to Open Source (contributions, not a job)
const JOBS: Entry[] = [
  {
    eyebrow: "Justice Through Code",
    title: "Teaching Team Assistant",
    meta: "Aug 2025 — Dec 2025",
    body: "Provided technical guidance, code reviews, and mentorship for a cohort of adult learners transitioning into software development and AI at Columbia Business School.",
    tags: ["Python", "APIs", "Databases", "Testing"],
    links: [{ label: "Program", href: "https://centerforjustice.columbia.edu/fairchancefutures" }],
  },
  {
    eyebrow: "L&L Hawaiian Barbecue",
    title: "Expediter",
    meta: "June 2021 — Present",
    body: "Lead high-pressure kitchen operations at L&L Hawaiian Barbecue, keeping the workflow and quality control steady across 200+ orders a day.",
    tags: ["Process Optimization", "Leadership"],
  },
];

export function getExperienceSection(): SectionConfig {
  return {
    panelContent: (
      <p>
        From the kitchen line to the classroom. Running a high-volume kitchen taught me to lead a team
        under pressure; teaching new developers taught me to review code carefully and explain it clearly.
      </p>
    ),
    deckContent: null,
    entries: JOBS,
    orbContent: { date: "CAREER", role: "Teaching & Kitchens" },
  };
}
