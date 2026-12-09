import type { Entry, SectionConfig } from "./types";

// Contributions to other people's repos (owner, 2026-11-25; copy from the sheet, 2026-12-09)
const CONTRIBUTIONS: Entry[] = [
  {
    eyebrow: "civiform/civiform",
    title: "CiviForm",
    meta: "Merged PRs #10769, #12601",
    body: "Fixed UI and accessibility bugs in an open-source civic tech platform that streamlines applications for government assistance: tooltip hover on labels, and a focus gap on currency fields.",
    links: [
      { label: "PR #10769", href: "https://github.com/civiform/civiform/pull/10769" },
      { label: "PR #12601", href: "https://github.com/civiform/civiform/pull/12601" },
    ],
  },
  {
    eyebrow: "scrapy/scrapy",
    title: "Scrapy",
    meta: "Merged PR #6904",
    body: "Documented how to write custom Scrapy commands (issue #6844): a docstring for ScrapyCommand, a new \"Creating custom commands\" guide listing what to set and override, with an example, and Sphinx autodoc for the class.",
    links: [{ label: "PR #6904", href: "https://github.com/scrapy/scrapy/pull/6904" }],
  },
];

export function getOSCSection(): SectionConfig {
  return {
    panelContent: (
      <p>
        Contributions to open-source projects: bug fixes, accessibility, and documentation, reviewed
        and merged upstream.
      </p>
    ),
    deckContent: null,
    entries: CONTRIBUTIONS,
    orbContent: { date: "NETWORK", role: "Open Source" },
  };
}
