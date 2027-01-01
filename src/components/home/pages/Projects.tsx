import type { Entry, SectionConfig } from "./types";

// Links and eyebrows from the owner (2026-11-25)
// Order and files from the owner (2027-01-01): tiles under public/projects/<slug>/
const PROJECTS: { name: string; eyebrow: string; description: string; tech: string; repo?: string; tiles?: Entry["tiles"] }[] = [
  {
    name: "Alchemy Lab",
    eyebrow: "Design tool · 2026",
    description:
      "My personal design and mock-up workspace, built to work alongside AI agents: four connected canvases (Ideation, Fab, Web, Live) that carry an idea from a vector design page to a running, checked web mock-up.",
    tech: "TypeScript, Next.js, React, Zustand",
    repo: "https://github.com/alchemypls/alchemylab",
    // no PDF: the tile shows a design page from the Lab, labelled Image
    tiles: { shot: "/projects/alchemy-lab/shot.png", clip: "/projects/alchemy-lab/clip.mp4", poster: "/projects/alchemy-lab/clip.jpg" },
  },
  {
    name: "Housing Application Assistant",
    eyebrow: "Ollama Powered Application Assistant",
    description:
      "Developed an LLM-powered chatbot (Ollama PHI-3) to address a 90% user drop-off rate on a complex housing application.",
    tech: "TypeScript, React, LLMs, AWS",
    repo: "https://github.com/jtcCapstone/bloomCapstone/tree/main/sites/public/src/components/assistant",
    // no PDF: the tile shows the team's recap slide, labelled Image
    tiles: {
      shot: "/projects/housing-assistant/shot.png",
      clip: "/projects/housing-assistant/clip.mp4",
      poster: "/projects/housing-assistant/clip.jpg",
    },
  },
  // Text drafted from its design page; tech from the project (Python, DuckDB, SQL, pytest)
  {
    name: "The Anatomy of Musical Taste",
    eyebrow: "Backend · Research · 2026",
    description:
      "How do people discover music and develop preferences over time? A reproducible warehouse for 10+ million listening events that runs on consumer hardware: ingestion, storage and transformations feed five research booths on listening patterns, taste over time, artists and genres, song lifecycles, and a 2027 playlist.",
    tech: "Python, DuckDB, SQL, pytest",
    repo: "https://github.com/alchemypls/musical-taste",
    tiles: { pdf: "/projects/musical-taste/design.pdf", shot: "/projects/musical-taste/shot.jpg" },
  },
  {
    name: "Pinball Dungeon Crawl",
    eyebrow: "Game prototype · 2026",
    description:
      "A pinball dungeon crawl in the browser: each flipper carries an item, caves hold encounters, an inn sells gear, and a dragon waits after two dungeons. Pure JavaScript and Canvas, on a fixed-step 240 Hz playfield simulation with tested game rules. Prototyped with Alchemy Lab.",
    tech: "JavaScript, Canvas, Node.js",
    repo: "https://github.com/alchemypls/PinCrawl",
    tiles: { pdf: "/projects/pinball-dungeon-crawl/design.pdf", shot: "/projects/pinball-dungeon-crawl/shot.jpg" },
  },
];

const ENTRIES: Entry[] = PROJECTS.map((p) => {
  const tags = p.tech ? p.tech.split(", ") : [];
  return {
    eyebrow: p.eyebrow, title: p.name, meta: tags.join(" · ") || undefined, body: p.description, tags,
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
