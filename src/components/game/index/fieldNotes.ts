/**
 * Field notes (the Index's fourth tab): C.A.L.E.B's study and progress notes
 * (owner, 2026-12-08: the moth is C.O.R's student; Celestial Atlas & Lunar
 * Exploration Bureau). Three notes, each unlocked by a number of
 * constellations learned; the tab only shows once one is. The owner's poem
 * was to close them (2026-11-26); for now it stays out (the owner may hide
 * it in the code). Text: the sheet, "Index · Field notes".
 */

export interface FieldNote {
  id: string;
  title: string;
  /** Unlocks once this many constellations are charted. */
  unlockAt: number;
  /** Paragraphs. */
  body: string[];
  /** This note's part of the poem (lines), shown after the body. */
  poem?: string[];
}

export const FIELD_NOTES: FieldNote[] = [
  {
    id: "study-1",
    title: "Study notes, entry 1",
    unlockAt: 3,
    body: [
      "Three constellations learned. C.O.R says that's a good start. C.O.R says everything is a good start.",
      "Lesson so far: a constellation is a picture, not a place. Its stars only look close together; some are next door, some are hundreds of light-years further back.",
      "Also: a star's colour is its temperature. Blue is hottest, red is coolest. Written down twice so I remember.",
      "Note to self: stars do not move out of the way. (See: the bonk.)",
    ],
  },
  {
    id: "study-2",
    title: "Study notes, entry 2",
    unlockAt: 7,
    body: [
      "Seven of thirteen. More than halfway. C.O.R played the notes back for me, and they're starting to sound like a song.",
      "Lesson: the autumn sky looks away from the Milky Way, out of our galaxy. That's why it's so dark between the stars, and why other galaxies show through.",
      "Some of the smudges we scanned aren't stars at all. Andromeda is a whole galaxy; the light I saw left it about 2.5 million years ago.",
      "Practising my slingshots. Getting better. C.O.R is clapping, I think. Butterflies are hard to read.",
    ],
  },
  {
    id: "progress",
    title: "Progress report: complete",
    unlockAt: 13,
    body: [
      "Thirteen of thirteen. Every constellation in the autumn sky, tied and learned.",
      "From Cassiopeia in the north down to Phoenix in the south: the whole sector, one song.",
      "C.O.R says I'm top of the class. I'm the only one in the class. I'm counting it.",
      "I'll keep these notes. Some nights I'll fly back just to hear it again.",
    ],
  },
];
