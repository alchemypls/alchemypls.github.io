import type { Entry } from "@/components/home/pages/types";

/**
 * The Index's Credits tab (owner, 2026-12-09: "put it in the index, add
 * another tab for credits"): what the site uses that others made, with the
 * credit its licence asks for. Kept in step with the scripts that bring each
 * in (song_recording, generate_song, public/audio/piano/CREDITS.txt,
 * generate_star_info / generate_sky_stars, the constellation lines).
 */
export const CREDITS: Entry[] = [
  {
    eyebrow: "Music · the finale",
    title: "Étude Op. 25 No. 5",
    meta: "Frédéric Chopin · played by Edward Neeman · public domain",
    body: "From Musopen's \"Set Chopin Free\" recordings. The finale plays it slowed, its pitch kept.",
    links: [{ label: "Musopen", href: "https://musopen.org" }],
  },
  {
    eyebrow: "Music · the score",
    title: "Chopin Institute first-edition encoding",
    meta: "© The Fryderyk Chopin Institute · CC BY 4.0",
    body: "The finale's beats are lined up with the recording from the Institute's encoding of the Lemoine first edition.",
    links: [
      { label: "chopinscores.org", href: "https://chopinscores.org" },
      { label: "CC BY 4.0", href: "https://creativecommons.org/licenses/by/4.0/" },
    ],
  },
  {
    eyebrow: "Sound · every note",
    title: "Salamander Grand Piano V3",
    meta: "Alexander Holm · CC BY 3.0",
    body: "The piano behind every note you play. Changed: one sample every minor third, trimmed and faded.",
    links: [
      { label: "Samples", href: "https://tonejs.github.io/audio/salamander/" },
      { label: "CC BY 3.0", href: "https://creativecommons.org/licenses/by/3.0/" },
    ],
  },
  {
    eyebrow: "Data · the stars",
    title: "HYG star catalogue v4.1",
    meta: "David Nash · CC BY-SA 4.0",
    body: "Every star in the sky, and the facts C.O.R reads out about the ones you tie.",
    links: [
      { label: "HYG database", href: "https://github.com/astronexus/HYG-Database" },
      { label: "CC BY-SA 4.0", href: "https://creativecommons.org/licenses/by-sa/4.0/" },
    ],
  },
  {
    eyebrow: "Data · the figures",
    title: "d3-celestial constellation lines",
    meta: "Olaf Frohn · BSD 3-Clause",
    body: "The constellation figures drawn over the sky.",
    links: [{ label: "d3-celestial", href: "https://github.com/ofrohn/d3-celestial" }],
  },
];
