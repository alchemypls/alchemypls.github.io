import type { Entry, SectionConfig } from "./types";

// Contributions to other people's repos (owner, 2026-11-25). Scrapy's body waits on the owner
const CONTRIBUTIONS: Entry[] = [
  {
    eyebrow: "civiform/civiform",
    title: "CiviForm",
    meta: "Merged PRs #10769, #12601",
    body: "Contributed to an open-source civic tech platform streamlining government assistance applications. Authored major feature improvements.",
    links: [
      { label: "PR #10769", href: "https://github.com/civiform/civiform/pull/10769" },
      { label: "PR #12601", href: "https://github.com/civiform/civiform/pull/12601" },
    ],
  },
  {
    eyebrow: "scrapy/scrapy",
    title: "Scrapy",
    meta: "Merged PR #6904",
    links: [{ label: "PR #6904", href: "https://github.com/scrapy/scrapy/pull/6904" }],
  },
];

export function getOSCSection(): SectionConfig {
  return {
    panelContent: (
      <p>
        Active contributor to the open-source ecosystem. Building tools that empower other
        developers and giving back to the communities that shaped my career.
      </p>
    ),
    deckContent: null,
    entries: CONTRIBUTIONS,
    orbContent: { date: "NETWORK", role: "Open Source" },
  };
}
