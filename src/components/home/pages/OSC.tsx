import type { SectionConfig, DeckTab } from "./types";

interface ContributionData {
  project: string;
  description: string;
  impact: string;
}

const CONTRIBUTIONS: ContributionData[] = [
  {
    project: "CiviForm",
    description:
      "Contributed to an open-source civic tech platform streamlining government assistance applications. Authored major feature improvements.",
    impact: "Merged PRs #10769, #12601",
  },
  {
    project: "Housing App Assistant",
    description:
      "Collaborated on an open-source team project to successfully integrate AI and streamline complex housing applications.",
    impact: "Reduced user drop-off",
  },
  {
    project: "IsItWalkTime",
    description:
      "Built an abstracted backend to process image data, serve predictions, and ensure maintainability for the ML classifier.",
    impact: "Open Source ML Repo",
  },
];

const CONTRIBUTION_TABS: DeckTab[] = CONTRIBUTIONS.map((contrib) => ({
  label: (
    <div className="text-center">
      <span className="text-text font-display text-body font-bold block">{contrib.project}</span>
      <span className="text-text-faint text-small font-mono mt-1 block">{contrib.impact}</span>
    </div>
  ),
  detail: (
    <div>
      <span className="text-text font-display text-body font-bold block text-center mb-3">
        {contrib.project}
      </span>
      <p className="text-text-muted text-body leading-relaxed text-center">{contrib.description}</p>
      <span className="text-text-faint text-small font-mono mt-3 block text-center">{contrib.impact}</span>
    </div>
  ),
}));

export function getOSCSection(): SectionConfig {
  return {
    heading: "Open Source",
    panelContent: (
      <p className="text-center">
        Active contributor to the open-source ecosystem. Building tools that empower other
        developers and giving back to the communities that shaped my career.
      </p>
    ),
    deckContent: null,
    deckTabs: CONTRIBUTION_TABS,
    orbContent: { title: "OSC", date: "NETWORK", role: "Open Source" },
  };
}
