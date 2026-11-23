import type { SectionId } from "../sections";
import type { SectionConfig } from "./types";
import { getAboutSection } from "./About";
import { getExperienceSection } from "./Experience";
import { getSkillsSection } from "./Skills";
import { getProjectsSection } from "./Projects";
import { getOSCSection } from "./OSC";
import { getPlaySection } from "./Game";

export type { SectionConfig, Entry, OrbContent } from "./types";

const CONTENT: Record<SectionId, () => SectionConfig> = {
  about: getAboutSection,
  work: getExperienceSection,
  skills: getSkillsSection,
  projects: getProjectsSection,
  osc: getOSCSection,
  play: getPlaySection,
};

/** A section's content (intro, entries, readouts, info readout lines). */
export function getSectionContent(id: SectionId): SectionConfig {
  return CONTENT[id]();
}
