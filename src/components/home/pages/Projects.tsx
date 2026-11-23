import type { Entry, SectionConfig } from "./types";

// eyebrow (kind · year) and links (repo / live) wait on the owner: never guessed
const PROJECTS: { name: string; description: string; tech: string }[] = [
  {
    name: "Housing Application Assistant",
    description:
      "Developed an LLM-powered chatbot (Ollama PHI-3) to address a 90% user drop-off rate on a complex housing application.",
    tech: "TypeScript, React, LLMs, AWS",
  },
  {
    name: "IsItWalkTime Classifier",
    description:
      "Engineered an end-to-end ML model using Python and scikit-learn to classify sky images and determine optimal dog walking times.",
    tech: "Python, scikit-learn, ML",
  },
  {
    name: "Star-Survey Portfolio",
    description:
      "This site — an interactive star-chart portfolio with ship navigation and constellation scanning.",
    tech: "Next.js, Three.js, Zustand",
  },
];

const ENTRIES: Entry[] = PROJECTS.map((p) => {
  const tags = p.tech.split(", ");
  return { title: p.name, meta: tags.join(" · "), body: p.description, tags };
});

export function getProjectsSection(): SectionConfig {
  return {
    heading: "Selected Works",
    panelContent: (
      <p>
        Projects that pushed boundaries — integrating LLMs, building machine learning models,
        and designing interactive front-end experiences.
      </p>
    ),
    deckContent: null,
    entries: ENTRIES,
    orbContent: { title: "PROJECTS", date: "CASE STUDIES", role: "Selected Works" },
  };
}
