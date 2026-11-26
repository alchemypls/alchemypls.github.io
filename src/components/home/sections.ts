/**
 * The one table of sections (Shell & Navigation): the rail label, the title
 * (the section's frame title and the info readout) and its layout (Layouts).
 * Each is a hash address: /#work.
 */
export type SectionLayout = "readout" | "menu-detail" | "launch";

export const SECTIONS = [
  { id: "about", rail: "ABOUT", title: "About Me", layout: "readout" },
  { id: "work", rail: "WORK", title: "Experience", layout: "menu-detail" },
  { id: "skills", rail: "SKILLS", title: "Education & Skills", layout: "readout" },
  { id: "projects", rail: "PROJECTS", title: "Selected Works", layout: "menu-detail" },
  { id: "osc", rail: "OPEN SOURCE", title: "Open Source", layout: "menu-detail" },
  { id: "play", rail: "PLAY", title: "Initiate Simulation", layout: "launch" },
] as const satisfies readonly { id: string; rail: string; title: string; layout: SectionLayout }[];

export type SectionId = (typeof SECTIONS)[number]["id"];
export type Section = (typeof SECTIONS)[number];

export const DEFAULT_SECTION: SectionId = "about";

export function sectionById(id: string): Section | undefined {
  return SECTIONS.find((s) => s.id === id);
}

export function sectionIndex(id: SectionId): number {
  return SECTIONS.findIndex((s) => s.id === id);
}

/** Site-wide links for the comms plate. URLs come from the owner only: an empty href shows disabled. */
export const SITE_LINKS: { label: string; href: string; external: boolean }[] = [
  { label: "GitHub", href: "https://github.com/alchemypls", external: true },
  { label: "Résumé", href: "https://docs.google.com/document/d/1w44cD122zzkPox6lM3REjoSlCgtTecn6/edit", external: true },
];

/**
 * Contact: a site-only address (the owner's choice, 2026-11-25), kept in parts
 * so the page never holds it whole; the Contact button assembles it on click
 * and copies it. Both parts empty = Contact shows disabled.
 */
export const CONTACT_EMAIL = { user: "", domain: "" };
