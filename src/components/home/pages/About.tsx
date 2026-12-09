import type { SectionConfig } from "./types";

export function getAboutSection(): SectionConfig {
  return {
    panelContent: (
      <>
        <p>
          A software engineer who came up through 15 years of professional kitchens: high-pressure, high-volume work where I learned to lead a team, solve problems on the fly, and keep a system running when it&apos;s busiest.
        </p>
        <p>
          Now I build full-stack apps and machine learning projects, from the data analysis to the deployed model, and contribute fixes and documentation to open-source projects. I care about code that&apos;s easy to maintain and ready for production.
        </p>
      </>
    ),
    deckContent: null,
    orbContent: { date: "PROFILE", role: "Richard Nunez" },
  };
}
