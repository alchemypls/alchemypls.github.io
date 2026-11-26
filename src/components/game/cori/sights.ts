/**
 * The sights C.O-R.I knows about: the nebulae (NebulaField) and Messier
 * objects (autumn_dsos.json) of the autumn field, at their sim positions, with
 * a few true facts each. Distances are rounded, current best estimates.
 */

import { NEBULAE, bakeExtent } from "../universe/space/NebulaField";
import { DSOData } from "../universe/space/DSOLayer";
import { DEFAULT_SKY, projectSky } from "../sim/sky";
import { Sight } from "./types";

/** Facts by sight id. The first is said on first sight; later visits use the next. */
export const SIGHT_FACTS: Record<string, string[]> = {
  "North America & Pelican": [
    "That red glow is the North America Nebula, with the Pelican beside it — hydrogen lit up by hot young stars, about 2,600 light-years out.",
    "The dark lane splitting North America from the Pelican is a dust cloud, LDN 935. The star powering both is hidden somewhere behind it.",
  ],
  Veil: [
    "The Veil — what's left of a star that exploded 10 to 20 thousand years ago. The shock wave is still expanding, about 2,400 light-years away.",
    "Teal in the Veil is doubly-ionised oxygen, red is hydrogen. The shock heats the gas as it ploughs through.",
  ],
  "Elephant's Trunk": [
    "IC 1396 — and the dark Elephant's Trunk curling into it. Starlight is eroding the trunk; new stars are forming inside it as it's squeezed.",
    "The star lighting IC 1396 is a massive O-type, HD 206267. It's carved out a cavity tens of light-years across.",
  ],
  "Flying Bat & Squid": [
    "The red one's the Flying Bat, Sh2-129. The faint teal 'Squid' inside it was only spotted in 2011 — by an amateur astronomer.",
  ],
  Cocoon: [
    "The Cocoon Nebula, glowing at the end of that long dark filament, Barnard 168. A young cluster is still hatching inside.",
  ],
  Cave: [
    "Sh2-155, the Cave Nebula — the bright rim where hot stars meet the edge of a cold molecular cloud.",
  ],
  "Bubble & Lobster Claw": [
    "See the little shell? The Bubble Nebula — blown by the wind of one massive young star, about 7,000 light-years away.",
  ],
  "NGC 7822": [
    "NGC 7822: young stars sculpting pillars out of the gas they were born from.",
  ],
  Pacman: [
    "NGC 281, the Pacman Nebula. The dark 'mouth' is dust in front of the glowing gas, about 9,500 light-years out.",
  ],
  "Ghost of Cassiopeia": [
    "IC 63 and IC 59 — the Ghost of Cassiopeia, lit by Gamma Cassiopeiae. Red where its ultraviolet ionises the gas, blue where its light just scatters.",
  ],
  Heart: [
    "The Heart Nebula, IC 1805. The cluster at its centre, Melotte 15, has blown the middle hollow. About 7,500 light-years.",
    "The bright knot on the Heart's edge is the Fish Head Nebula, IC 1795.",
  ],
  Soul: [
    "The Soul Nebula, IC 1848 — the Heart's neighbour, same distance, same kind of stellar nursery.",
  ],
  California: [
    "The California Nebula — long and thin, like the state. Lit by Xi Persei, one of the hottest stars you can see by eye.",
  ],
  Pleiades: [
    "The Pleiades — about 440 light-years away and only ~100 million years old. That blue haze isn't left over from their birth; they're drifting through a stray dust cloud.",
    "Most people see six or seven Pleiades by eye. There are over a thousand members.",
  ],
  "Perseus cloud": [
    "The Perseus molecular cloud — dark, cold, and full of protostars. NGC 1333 in there is one of the youngest clusters we know.",
  ],
  "Taurus dark clouds": [
    "Those dark lanes are the Taurus Molecular Cloud, ~450 light-years out — one of the closest places stars are being born.",
  ],
  Helix: [
    "The Helix Nebula — a sun-like star shedding its outer layers. About 650 light-years away. Our Sun will do this in five billion years or so.",
  ],
  M31: [
    "The Andromeda Galaxy. A trillion stars, 2.5 million light-years away — that light left before there were humans.",
    "Andromeda and the Milky Way are falling toward each other. They'll merge in roughly 4 to 5 billion years.",
  ],
  M32: [
    "M32, a compact elliptical hugging Andromeda. It may be the stripped core of a bigger galaxy Andromeda tore apart.",
  ],
  M110: [
    "M110 — a dwarf elliptical, one of Andromeda's satellites.",
  ],
  M33: [
    "The Triangulum Galaxy, about 2.7 million light-years away — the third-largest in our Local Group.",
    "Those pink knots in Triangulum are stellar nurseries. NGC 604 alone is about 1,500 light-years across.",
  ],
  M74: [
    "M74, the Phantom Galaxy — a nearly perfect face-on spiral, about 32 million light-years away.",
  ],
  M15: [
    "M15 — a globular cluster about 12 billion years old and 35,000 light-years away. One of the densest known.",
  ],
  M2: [
    "M2: around 150,000 stars packed into a ball 175 light-years wide, some 37,000 light-years out.",
  ],
  M30: [
    "M30 — a globular whose core has collapsed: stars crammed so tight they swap partners.",
  ],
  M52: [
    "M52, an open cluster in Cassiopeia — a few hundred young stars about 5,000 light-years away.",
  ],
  M34: [
    "M34 in Perseus: an open cluster about 1,500 light-years out and a couple hundred million years old.",
  ],
  M103: [
    "M103 — a young open cluster, around 10,000 light-years away.",
  ],
  M76: [
    "M76, the Little Dumbbell — a planetary nebula, one of the faintest in Messier's list.",
  ],
  M39: [
    "M39, a loose open cluster in Cygnus, about 1,000 light-years away.",
  ],
};

/** Every sight in the field, at its sim position. */
export function buildSights(dsos: DSOData[]): Sight[] {
  const u = DEFAULT_SKY.unitsPerDegree;
  const out: Sight[] = NEBULAE.map((n) => {
    // The baked box is padded well past the glow; its body is about half the short side
    const { ex, ey } = bakeExtent(n);
    return {
      id: n.name,
      name: n.name,
      at: (({ x, y }) => ({ x, y }))(projectSky(n.ra / 15, n.dec, u)),
      r: 0.5 * Math.min(ex, ey) * u,
    };
  });
  for (const d of dsos) {
    if (d.messier == null) continue;
    const id = `M${d.messier}`;
    if (!SIGHT_FACTS[id]) continue;
    const p = projectSky(d.ra, d.dec, u);
    out.push({ id, name: d.common[0] ?? id, at: { x: p.x, y: p.y }, r: (((d.maj_ax ?? 5) / 2) / 60) * u });
  }
  return out.filter((s) => SIGHT_FACTS[s.id]);
}
