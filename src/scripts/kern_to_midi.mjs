/**
 * The whole score of Chopin's Étude Op. 25 No. 5 as a MIDI file, for the
 * DAW (owner, 2026-11-30: a real recording, re-timed and orchestrated in
 * Reaper; the MIDI drives the orchestral parts).
 *
 * Reads the same Humdrum file as generate_song.mjs (the Chopin Institute's
 * encoding of the first edition, CC BY 4.0) and writes a type-1 MIDI file:
 * - track 0: tempo (♩184, the edition's), 3/4, key, and markers for the parts;
 * - track 1: right hand; track 2: left hand (channels 1 and 2).
 * Ties are joined into one note; a doubling below the piano's range is dropped; grace notes are short notes just before
 * their beat. Two beats of silence go first so the pickup lands on beat 3:
 * the DAW's bar n + 1 is the score's bar n.
 *
 * Run: node src/scripts/kern_to_midi.mjs [out.mid]
 * (default ~/Music/star-survey-song/midi/chopin-op25-no5.mid)
 */

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { homedir } from "node:os";

const SRC = "src/data/chopin-op25-no5.krn";
const OUT = process.argv[2] ?? join(homedir(), "Music/star-survey-song/midi/chopin-op25-no5.mid");
const PPQ = 480;
const LEAD = 2; // beats before the pickup
const BPM = 184;
const GRACE = 1 / 8; // beats

const PC = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
function durOf(m) {
  const n = Number(m[1]);
  let d = n === 0 ? 8 : 4 / n, add = d;
  for (let i = 0; i < m[2].length; i++) { add /= 2; d += add; }
  return d;
}
/** One kern note token → its pitch, length and tie / grace marks. */
function parseNote(tok) {
  const d = /(\d+)(\.*)/.exec(tok);
  const p = /([a-gA-G])\1*/.exec(tok);
  if (!p || tok.includes("r")) return { rest: true, dur: d ? durOf(d) : 0 };
  const letters = p[0], l = letters[0];
  const acc = /^[#\-n]*/.exec(tok.slice(p.index + letters.length))[0];
  const oct = l === l.toLowerCase() ? 4 + letters.length - 1 : 3 - (letters.length - 1);
  const midi = 12 * (oct + 1) + PC[l.toLowerCase()] + (acc.match(/#/g) ?? []).length - (acc.match(/-/g) ?? []).length;
  return {
    midi, dur: d ? durOf(d) : 0, grace: /q/i.test(tok),
    tieStart: tok.includes("["), tieMid: tok.includes("_"), tieEnd: tok.includes("]"),
  };
}

const lines = readFileSync(SRC, "utf8").split("\n");
let spines = null, times = [];
const notes = []; // { t, d, midi, hand }
const open = new Map(); // `${hand}:${midi}` → note still tied over
const marks = [];
let bKey = null, aKey = null, end = 0;
const r6 = (v) => Math.round(v * 1e6) / 1e6;
for (const ln of lines) {
  if (!ln || ln.startsWith("!!")) continue;
  const cols = ln.split("\t");
  if (ln.startsWith("**")) { spines = cols.map((_, i) => ({ hand: ["LH", "RH"][i] ?? "x" })); times = cols.map(() => 0); continue; }
  if (ln.startsWith("!")) continue;
  if (ln.startsWith("*")) {
    if (cols[0].startsWith("*k[f#c#g#d#]") && bKey === null) { bKey = Math.max(...times); marks.push([bKey, "B · Più lento (E major)"]); }
    else if (cols[0] === "*k[f#]" && bKey !== null && aKey === null) { aKey = Math.max(...times); marks.push([aKey, "A′ · Tempo I (E minor)"]); }
    if (cols.some((c) => c === "*^" || c === "*v" || c === "*-" || c === "*+")) {
      const ns = [], nt = [];
      for (let i = 0; i < cols.length; ) {
        const c = cols[i];
        if (c === "*^") { ns.push({ ...spines[i] }, { ...spines[i] }); nt.push(times[i], times[i]); i++; }
        else if (c === "*v") { let j = i; while (j < cols.length && cols[j] === "*v") j++; ns.push({ ...spines[i] }); nt.push(Math.max(...times.slice(i, j))); i = j; }
        else if (c === "*-") i++;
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
    const parsed = c.split(" ").map(parseNote);
    for (const n of parsed) if (dur === null && !n.grace && !n.rest) dur = n.dur;
    if (dur === null) dur = parsed.find((n) => n.rest)?.dur ?? 0;
    for (const n of parsed) {
      // Below the piano (the 8va bassa doubling the encoder flagged, bar 59): the octave above already sounds
      if (n.rest || n.midi < 21) continue;
      if (n.grace) { notes.push({ t: times[i] - GRACE, d: GRACE, midi: n.midi, hand: sp.hand }); continue; }
      const key = `${sp.hand}:${n.midi}`;
      if ((n.tieMid || n.tieEnd) && open.has(key)) {
        open.get(key).d += n.dur;
        if (n.tieEnd) open.delete(key);
        continue;
      }
      const note = { t: times[i], d: n.dur, midi: n.midi, hand: sp.hand };
      notes.push(note);
      if (n.tieStart) open.set(key, note);
    }
    times[i] += dur;
    end = Math.max(end, times[i]);
  });
}
bKey = r6(bKey); aKey = r6(aKey); end = r6(end);
for (const m of marks) m[0] = r6(m[0]);

// ── MIDI ───────────────────────────────────────────────────────────────────
const vlq = (n) => { const b = [n & 0x7f]; while ((n >>= 7)) b.unshift((n & 0x7f) | 0x80); return b; };
const text = (s) => [...Buffer.from(s, "utf8")];
const tick = (beats) => Math.round((beats + LEAD) * PPQ);
function track(events) {
  events.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const out = []; let last = 0;
  for (const [t, , bytes] of events) { out.push(...vlq(t - last), ...bytes); last = t; }
  out.push(0, 0xff, 0x2f, 0);
  return [...text("MTrk"), ...u32(out.length), ...out];
}
const u32 = (n) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const u16 = (n) => [(n >> 8) & 255, n & 255];
const meta = (type, data) => [0xff, type, ...vlq(data.length), ...data];

const usPerQ = Math.round(60e6 / BPM);
const conductor = [
  [0, 0, meta(0x03, text("Tempo, markers"))],
  [0, 0, meta(0x51, [(usPerQ >> 16) & 255, (usPerQ >> 8) & 255, usPerQ & 255])],
  [0, 0, meta(0x58, [3, 2, 24, 8])], // 3/4
  [0, 0, meta(0x59, [1, 1])], // 1 sharp, minor: E minor
  [tick(0), 0, meta(0x06, text("A · Vivace (E minor)"))],
  ...marks.map(([t, s]) => [tick(t), 0, meta(0x06, text(s))]),
  [tick(bKey), 0, meta(0x59, [4, 0])], // E major
  [tick(aKey), 0, meta(0x59, [1, 1])],
  [tick(end), 0, meta(0x06, text("End"))],
];
const hand = (h, ch, name, vel) => [
  [0, 0, meta(0x03, text(name))],
  ...notes.filter((n) => n.hand === h).flatMap((n) => [
    [tick(n.t), 1, [0x90 | ch, n.midi, vel]],
    [tick(n.t + n.d) - 1, 0, [0x80 | ch, n.midi, 0]],
  ]),
];
const file = [
  ...text("MThd"), ...u32(6), ...u16(1), ...u16(3), ...u16(PPQ),
  ...track(conductor), ...track(hand("RH", 0, "Right hand", 80)), ...track(hand("LH", 1, "Left hand", 72)),
];
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, Buffer.from(file));
const rh = notes.filter((n) => n.hand === "RH").length, lh = notes.length - rh;
console.log(`${OUT}: ${notes.length} notes (RH ${rh}, LH ${lh}) over ${end} beats; B at ${bKey}, A′ at ${aKey}; ${(end * 60 / BPM).toFixed(0)} s at ♩${BPM}`);
console.log(`ties left open: ${open.size}`);
