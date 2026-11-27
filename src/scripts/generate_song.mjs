/**
 * The survey's song: the melody of Chopin's Étude Op. 25 No. 5, read from
 * the Chopin Institute's Humdrum encoding of the first edition (Lemoine,
 * Paris) and written out as a small TS module the game plays from.
 *
 * Source: src/data/chopin-op25-no5.krn, from
 * https://github.com/pl-wnifc/humdrum-chopin-first-editions (kern/025-1b-LE-005.krn),
 * © The Fryderyk Chopin Institute, CC BY 4.0 (credit it on the site).
 *
 * The melody:
 * - A (bars 1–44) and A′ + coda (98–139): the right hand's top note on each beat;
 * - B (45–97, Più lento): the left hand's upper voice (the tenor melody), an
 *   octave up so it sits with the rest.
 *
 * Run: node src/scripts/generate_song.mjs → src/components/game/song/etude.ts
 */

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";

const SRC = "src/data/chopin-op25-no5.krn";
const OUT = "src/components/game/song/etude.ts";

const lines = readFileSync(SRC, "utf8").split("\n");

const PC = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
/** A kern note token → { midi, dur (quarters), grace, tieEnd } or null for rests / nothing. */
function parseNote(tok) {
  const d = /(\d+)(\.*)/.exec(tok);
  const p = /([a-gA-G])\1*/.exec(tok);
  if (!p || tok.includes("r")) return { rest: true, dur: d ? durOf(d) : 0 };
  const letters = p[0], l = letters[0];
  const after = tok.slice(p.index + letters.length);
  const acc = /^[#\-n]*/.exec(after)[0];
  const oct = l === l.toLowerCase() ? 4 + letters.length - 1 : 3 - (letters.length - 1);
  const midi = 12 * (oct + 1) + PC[l.toLowerCase()] + (acc.match(/#/g) ?? []).length - (acc.match(/-/g) ?? []).length;
  return { midi, dur: d ? durOf(d) : 0, grace: /q/i.test(tok), tieEnd: /[_\]]/.test(tok) };
}
function durOf(m) {
  const n = Number(m[1]);
  let d = n === 0 ? 8 : 4 / n, add = d;
  for (let i = 0; i < m[2].length; i++) { add /= 2; d += add; }
  return d;
}

// Walk the spines, giving every note an onset (quarters from the start) and its voice
let spines = null; // [{ hand, sub }]
let times = [];
const notes = []; // { t, midi, dur, hand, sub }
let bKey = null, aKey = null, end = 0;
for (const ln of lines) {
  if (!ln || ln.startsWith("!!")) continue;
  const cols = ln.split("\t");
  if (ln.startsWith("**")) {
    spines = cols.map((_, i) => ({ hand: ["LH", "RH", "x", "x"][i] ?? "x", sub: 0 }));
    times = cols.map(() => 0);
    continue;
  }
  if (ln.startsWith("!")) continue;
  if (ln.startsWith("*")) {
    // Key changes mark the sections: E major (B), then E minor again (A′)
    if (cols[0].startsWith("*k[f#c#g#d#]") && bKey === null) bKey = Math.max(...times);
    else if (cols[0] === "*k[f#]" && bKey !== null && aKey === null) aKey = Math.max(...times);
    if (cols.some((c) => c === "*^" || c === "*v" || c === "*-" || c === "*+")) {
      const ns = [], nt = [];
      for (let i = 0; i < cols.length; ) {
        const c = cols[i];
        if (c === "*^") { ns.push({ ...spines[i] }, { ...spines[i], sub: spines[i].sub + 1 }); nt.push(times[i], times[i]); i++; }
        else if (c === "*v") {
          let j = i; while (j < cols.length && cols[j] === "*v") j++;
          ns.push({ ...spines[i], sub: Math.min(...spines.slice(i, j).map((s) => s.sub)) }); nt.push(Math.max(...times.slice(i, j))); i = j;
        } else if (c === "*-") i++;
        else { ns.push(spines[i]); nt.push(times[i]); i++; }
      }
      spines = ns; times = nt;
    }
    continue;
  }
  if (ln.startsWith("=")) continue;
  cols.forEach((c, i) => {
    const sp = spines[i];
    if (!sp || sp.hand === "x" || c === ".") return;
    let dur = null;
    for (const sub of c.split(" ")) {
      const n = parseNote(sub);
      if (!n) continue;
      if (dur === null && !n.grace) dur = n.dur;
      if (n.rest || n.grace || n.tieEnd) continue;
      notes.push({ t: times[i], midi: n.midi, dur: n.dur, hand: sp.hand, sub: sp.sub });
    }
    if (dur) { times[i] += dur; end = Math.max(end, times[i]); }
  });
}
const r6 = (v) => Math.round(v * 1e6) / 1e6;
const total = r6(end);
bKey = r6(bKey); aKey = r6(aKey);
if (bKey === null || aKey === null) throw new Error("couldn't find the sections");

// Pick the melody
const mel = [];
const byBeat = new Map();
for (const n of notes) {
  if (n.hand !== "RH" || (n.t >= bKey && n.t < aKey)) continue;
  const k = Math.floor(n.t + 1e-6);
  const cur = byBeat.get(k);
  if (!cur || n.midi > cur.midi) byBeat.set(k, n);
}
for (const n of byBeat.values()) mel.push({ t: n.t, m: n.midi });
const tenor = new Map();
for (const n of notes) {
  if (n.hand !== "LH" || n.sub !== 0 || n.t < bKey || n.t >= aKey) continue;
  const cur = tenor.get(n.t);
  if (!cur || n.midi > cur.m) tenor.set(n.t, { t: n.t, m: n.midi + 12 });
}
mel.push(...tenor.values());
mel.sort((a, b) => a.t - b.t);
// Each note lasts until the next (at most 2 beats)
const out = mel.map((n, i) => {
  const next = mel[i + 1]?.t ?? total;
  return [+n.t.toFixed(3), n.m, +Math.min(2, next - n.t).toFixed(3)];
});

const NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const name = (m) => NAMES[m % 12] + (Math.floor(m / 12) - 1);
console.log(`${out.length} notes over ${total} beats; B from beat ${bKey}, A′ from ${aKey}`);
console.log("A:", out.slice(0, 16).map((n) => name(n[1])).join(" "));
console.log("B:", out.filter((n) => n[0] >= bKey).slice(0, 16).map((n) => name(n[1])).join(" "));

mkdirSync("src/components/game/song", { recursive: true });
writeFileSync(OUT, `// Generated by src/scripts/generate_song.mjs — don't edit by hand.
// Melody of Chopin, Étude Op. 25 No. 5 (public domain), from the Chopin
// Institute's encoding of the first edition (CC BY 4.0, chopinscores.org).

/** Beats (quarter notes) in the whole piece, the pickup included. */
export const ETUDE_BEATS = ${total};
/** Where the sections start (beats): B (Più lento, E major), A′ (Tempo I). */
export const ETUDE_B = ${bKey};
export const ETUDE_A2 = ${aKey};
/** The edition's tempo: quarter = 184. */
export const ETUDE_BPM = 184;
/** The melody: [onset (beats), MIDI note, length (beats)]. */
export const ETUDE: readonly (readonly [number, number, number])[] = ${JSON.stringify(out)};
`);
