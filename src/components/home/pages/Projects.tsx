import type { Entry, SectionConfig } from "./types";

// Links and eyebrows from the owner (2026-11-25)
// Each gets the three tiles (Entry.tiles); files under public/projects/<slug>/ once the owner sends them
const PROJECTS: { name: string; eyebrow: string; description: string; tech: string; repo?: string; tiles?: Entry["tiles"] }[] = [
  {
    name: "Housing Application Assistant",
    eyebrow: "Ollama Powered Application Assistant",
    description:
      "Developed an LLM-powered chatbot (Ollama PHI-3) to address a 90% user drop-off rate on a complex housing application.",
    tech: "TypeScript, React, LLMs, AWS",
    repo: "https://github.com/jtcCapstone/bloomCapstone/tree/main/sites/public/src/components/assistant",
  },
  // Alchemy Lab and one of its outputs, PinCrawl, in place of IsItWalkTime and this site (owner, 2026-12-09)
  {
    name: "Alchemy Lab",
    eyebrow: "Design tool · 2026",
    description:
      "My personal design and mock-up workspace, built to work alongside AI agents: four connected canvases (Ideation, Fab, Web, Live) that carry an idea from a vector design page to a running, checked web mock-up.",
    tech: "TypeScript, Next.js, React, Zustand",
    repo: "https://github.com/alchemypls/alchemylab",
  },
  {
    name: "Pinball Dungeon Crawl",
    eyebrow: "Game prototype · 2026",
    description:
      "A pinball dungeon crawl in the browser: each flipper carries an item, caves hold encounters, an inn sells gear, and a dragon waits after two dungeons. Pure JavaScript and Canvas, on a fixed-step 240 Hz playfield simulation with tested game rules. Prototyped with Alchemy Lab.",
    tech: "JavaScript, Canvas, Node.js",
    repo: "https://github.com/alchemypls/PinCrawl",
  },
];

const ENTRIES: Entry[] = PROJECTS.map((p) => {
  const tags = p.tech.split(", ");
  return {
    eyebrow: p.eyebrow, title: p.name, meta: tags.join(" · "), body: p.description, tags,
    ...(p.repo ? { links: [{ label: "Repo", href: p.repo }] } : {}),
    tiles: p.tiles ?? {},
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
