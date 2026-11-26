import type { Entry, SectionConfig } from "./types";

// Links from the owner (2026-11-25); eyebrows (kind · year) and the new entries' text wait on the owner
const PROJECTS: { name: string; description: string; tech: string; repo?: string }[] = [
  {
    name: "Housing Application Assistant",
    description:
      "Developed an LLM-powered chatbot (Ollama PHI-3) to address a 90% user drop-off rate on a complex housing application.",
    tech: "TypeScript, React, LLMs, AWS",
    repo: "https://github.com/jtcCapstone/bloomCapstone/tree/main/sites/public/src/components/assistant",
  },
  {
    name: "IsItWalkTime Classifier",
    description:
      "Engineered an end-to-end ML model using Python and scikit-learn to classify sky images and determine optimal dog walking times.",
    tech: "Python, scikit-learn, ML",
    repo: "https://github.com/alchemypls/IsItWalkTime",
  },
  {
    name: "Star-Survey Portfolio",
    description:
      "This site — an interactive star-chart portfolio with ship navigation and constellation scanning.",
    tech: "Next.js, Three.js, Zustand",
    repo: "https://github.com/alchemypls/alchemypls.github.io",
  },
];

const ENTRIES: Entry[] = PROJECTS.map((p) => {
  const tags = p.tech.split(", ");
  return {
    title: p.name, meta: tags.join(" · "), body: p.description, tags,
    ...(p.repo ? { links: [{ label: "Repo", href: p.repo }] } : {}),
  };
});

export function getProjectsSection(): SectionConfig {
  return {
    panelContent: (
      <p>
        Projects that pushed boundaries — integrating LLMs, building machine learning models,
        and designing interactive front-end experiences.
      </p>
    ),
    deckContent: null,
    entries: ENTRIES,
    orbContent: { date: "CASE STUDIES", role: "Selected Works" },
  };
}
