import type { Entry, SectionConfig } from "./types";

// eyebrow (the repo) and links (the PRs) wait on the owner: never guessed
const CONTRIBUTIONS: Entry[] = [
  {
    title: "CiviForm",
    meta: "Merged PRs #10769, #12601",
    body: "Contributed to an open-source civic tech platform streamlining government assistance applications. Authored major feature improvements.",
  },
  {
    title: "Housing App Assistant",
    meta: "Reduced user drop-off",
    body: "Collaborated on an open-source team project to successfully integrate AI and streamline complex housing applications.",
  },
  {
    title: "IsItWalkTime",
    meta: "Open Source ML Repo",
    body: "Built an abstracted backend to process image data, serve predictions, and ensure maintainability for the ML classifier.",
  },
];

export function getOSCSection(): SectionConfig {
  return {
    heading: "Open Source",
    panelContent: (
      <p>
        Active contributor to the open-source ecosystem. Building tools that empower other
        developers and giving back to the communities that shaped my career.
      </p>
    ),
    deckContent: null,
    entries: CONTRIBUTIONS,
    orbContent: { title: "OSC", date: "NETWORK", role: "Open Source" },
  };
}
