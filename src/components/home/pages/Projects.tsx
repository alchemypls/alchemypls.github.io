import type { SectionConfig, DeckTab } from "./types";

interface ProjectData {
  name: string;
  description: string;
  tech: string;
}

const PROJECTS: ProjectData[] = [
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

const PROJECT_TABS: DeckTab[] = PROJECTS.map((project) => ({
  label: (
    <div className="text-center">
      <span className="text-text font-display text-body font-bold block">{project.name}</span>
      <span className="text-text-faint text-small font-mono mt-1 block">{project.tech}</span>
    </div>
  ),
  detail: (
    <div>
      <span className="text-text font-display text-body font-bold block text-center mb-3">
        {project.name}
      </span>
      <p className="text-text-muted text-body leading-relaxed text-center">{project.description}</p>
      <span className="text-text-faint text-small font-mono mt-3 block text-center">{project.tech}</span>
    </div>
  ),
}));

export function getProjectsSection(): SectionConfig {
  return {
    heading: "Selected Works",
    panelContent: (
      <p className="text-center">
        Projects that pushed boundaries — integrating LLMs, building machine learning models,
        and designing interactive front-end experiences.
      </p>
    ),
    deckContent: null,
    deckTabs: PROJECT_TABS,
    orbContent: { title: "PROJECTS", date: "CASE STUDIES", role: "Selected Works" },
  };
}
