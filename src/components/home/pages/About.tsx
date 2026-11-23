import type { SectionConfig } from "./types";

export function getAboutSection(): SectionConfig {
  return {
    heading: "About Me",
    panelContent: (
      <>
        <p className="text-center">
          A highly adaptable Software Engineer transitioning from 15 years in high-pressure, high-volume environments, bringing a proven ability to lead teams, solve complex problems, and build scalable solutions.
        </p>
        <p className="mt-3 text-center">
          With a strong focus on full-stack development and machine learning, I build complete systems from data analysis to model deployment. Active open-source contributor driven to write maintainable, production-ready code.
        </p>
      </>
    ),
    deckContent: null,
    orbContent: { title: "ABOUT ME", date: "PROFILE", role: "Richard Nunez" },
  };
}
