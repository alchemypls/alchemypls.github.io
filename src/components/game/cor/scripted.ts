/**
 * C.O.R's scripted voice: hand-written lines for every event, with
 * variants, one-time tutorial lines (remembered across visits), cooldowns so
 * routine events aren't narrated every time, and directions toward the next
 * constellation.
 *
 * Personality: a playful guide to this sector of the night sky (owner,
 * 2026-12-08: the game is a learning tool; C.O.R, with her projections and
 * music, teaches; the portfolio's owner is her creator, the player her
 * student). Lines: the sheet, C.O.R · Game (the new-story script).
 */

import { SIGHT_FACTS } from "./sights";
import { CONSTELLATION_FACTS } from "./constellations";
import { StarInfo, describeStar } from "./starInfo";
import { CorAnswer, CorContext, CorEvent, CorEventType, CorLine, CorProvider } from "./types";
import { loadJson, saveJson } from "../io";

// ─── Memory (across visits) ──────────────────────────────────────────────────

const MEMORY_KEY = "cor-memory";

export interface CorMemory {
  /** Sessions started. */
  sessions: number;
  /** One-time lines already said. */
  once: string[];
  /** Times each sight has been remarked on. */
  sights: Record<string, number>;
  /** Game ids of stars inspected, in order. */
  stars: (string | number)[];
  /** First flight (the opening tour): the step reached; absent = not started, its length = done or skipped. */
  flight?: number;
}

export function loadMemory(): CorMemory {
  const m = (loadJson(MEMORY_KEY) ?? {}) as Partial<CorMemory>;
  return { sessions: m.sessions ?? 0, once: m.once ?? [], sights: m.sights ?? {}, stars: m.stars ?? [], flight: m.flight };
}

export function saveMemory(m: CorMemory) {
  saveJson(MEMORY_KEY, m);
}

// ─── Lines ───────────────────────────────────────────────────────────────────

type Variant = (e: CorEvent, c: CorContext) => string;

const pick = <T,>(xs: T[], avoid: (x: T, i: number) => boolean): [T, number] => {
  const ok = xs.map((x, i) => [x, i] as [T, number]).filter(([x, i]) => !avoid(x, i));
  const pool = ok.length ? ok : xs.map((x, i) => [x, i] as [T, number]);
  return pool[Math.floor(Math.random() * pool.length)];
};

const starName = (e: { star: { name?: string; constellationName: string } }) =>
  e.star.name ?? `this star in ${e.star.constellationName}`;

/**
 * No mouse or keys (a phone, a tablet): the lines that name keys name the orb
 * instead (owner, 2026-12-09: "yes they should"). Drafts by Claude, sheet C.O.R · Game.
 */
export const touchOnly = () => typeof matchMedia === "function" && !matchMedia("(any-pointer: fine)").matches;
const TOUCH = {
  controls: "Drag the orb to fly. When a star's close, tap the orb and I'll zip the silk over to it!",
  near: "Ooo, that one's in reach! Tap the orb — I've got the silk.",
  ask: "Lost? Hold the butterfly icon and pick Hint, and I'll point you to the next constellation.",
  askAgain: "Wrap round it and let go to slingshot... or pick Hint in my menu and ask me again!",
};

/** The one-time tutorial lines (for a player who skipped the first-flight tour): the same words as the tour's. */
export const TUTORIAL = {
  hello: "C.O.R online! Celestial Operations Research, your guide tonight. I'm the butterfly, you're the moth. Today's lesson: the autumn sky!",
  get controls() { return touchOnly() ? TOUCH.controls : "Fly with WASD. When a star's close, hold click or Space and I'll zip the silk over to it!"; },
  get near() { return touchOnly() ? TOUCH.near : "Ooo, that one's in reach! Hold click or Space — I've got the silk."; },
  latched: "Anchored! Now loop the silk round the other stars of {const}. Every loop ties a knot... and every knot plays a note!",
  knot: "Knot tied! :D Tie every star in {const} and the whole figure lights up... and sings.",
  miss: "Too far... my silk only stretches so much. Get a little closer and try again?",
  complete: "{const}, charted! Finished stars stay lit — swing round one and let go to slingshot.",
  get ask() { return touchOnly() ? TOUCH.ask : "Lost? Press C any time and I'll point you to the next constellation."; },
  sling: "Oh, we already charted this one! Wrap round it and let go to slingshot.",
};

/** The moth slamming into a star this hard or more: the big-hit lines. */
const SLAM_HARD = 16;
const SLAM_HARD_LINES = [
  "WHOA! Hahaha, full speed into a sun! Bold move.",
  "Haha, I felt that one from up here!",
];

// The finale's exchanges (owner, 2026-12-09): as they arrive at its start,
// and back where they were once it's over. C.O.R, then C.A.L.E.B.
export const FINALE_TALK = {
  begin: [
    { id: "finale:begin", text: "Ok, let's begin!", priority: 5, hold: 1.4, mood: "happy" },
    { id: "finale:begin:moth", text: "Yeah.. ok, I'll do my best.", priority: 5, hold: 1.8, who: "moth" },
  ],
  end: [
    { id: "finale:end", text: "Wasn't that fun! Thank you so much for helping me pull it off!", priority: 5, hold: 2.6, mood: "happy" },
    { id: "finale:end:moth", text: "Yeah, it was fun... thank you..", priority: 5, hold: 2.2, who: "moth" },
  ],
} satisfies Record<string, CorLine[]>;

const LINES: Partial<Record<CorEventType, Variant[]>> = {
  session_start: [
    () => "Back to class! All systems... mostly nominal.",
    () => "Ooo, flying again! I missed this.",
    (_, c) => c.done.length ? `Picking up where we left off: ${c.done.length} of ${c.total} constellations learned.` : "Ready when you are.",
  ],
  near_star: [
    (e) => e.type === "near_star" && e.star.name ? `Ooo, ${e.star.name}! Right in reach.` : "Star in reach.",
    () => "In range! Just saying...",
    () => "We could latch on from here... hint hint.",
  ],
  latched: [
    (e) => e.type === "latched" ? `Anchored on ${starName(e)}!` : "Anchored!",
    (e) => e.type === "latched" ? `${e.star.constellationName}! Let's tie it up.` : "Let's tie it up.",
    () => "Silk's fast. Now loop the others!",
  ],
  missed: [
    () => "Missed... it was further than it looked, I swear.",
    () => "Couldn't reach it. Closer next time!",
    () => "Ooh, not quite.",
  ],
  dropped: [
    () => "Lost the thread... we'll pick it back up.",
    () => "Silk's back! No harm done.",
  ],
  knot: [
    (e) => e.type === "knot" ? `${e.tied} of ${e.total}!` : "Knot!",
    (e) => e.type === "knot" ? `Knot on ${starName(e)}... ${e.total - e.tied} to go!` : "Knot tied!",
    (e) => e.type === "knot" && e.total - e.tied === 1 ? "One more!" : "Tied!",
  ],
  constellation_complete: [
    (e) => e.type === "constellation_complete" ? `${e.name}, learned and logged in the Index! ${e.done} of ${e.total}.` : "Learned!",
    (e) => e.type === "constellation_complete" ? `Ooo... beautiful. ${e.name}'s back on the map.` : "Ooo... beautiful.",
    (e) => e.type === "constellation_complete" ? `That's ${e.name}! ${e.total - e.done} left in the autumn sky.` : "Done!",
  ],
  chain_fired: [
    () => "Here we go!!",
    () => "Yahoooo!",
    () => "Hold on to something!!",
    () => "Light it up! :D",
    () => "Here it goes — watch watch watch!",
    () => "Wheeeee!",
  ],
  all_complete: [
    () => "That's every constellation in the autumn sky... you've learned them all! Top of the class. My creator's going to be so proud of us. :D",
  ],
  // The Index complete: she offers her reward, the finale
  finale_offer: [
    () => "You learned the whole autumn sky! I saved something for you: the whole song, played across every star you tied. Tap the butterfly icon to hear it!",
  ],
  // The finale starting (owner, 2026-12-09): she leads, then they jump to its start
  finale_lead: [
    () => "I have something to show you, follow my lead.",
  ],
  // The moth slamming into a star: she laughs (owner, 2026-11-26: no HP to
  // lose, so it's a joke). The big hits (SLAM_HARD) have their own lines.
  slam: [
    () => "Bonk! Haha, you okay, C.A.L.E.B?",
    () => "Lol! Stars don't move, you know. That'll be on the test.",
    () => "Pfft, haha! Star: 1, moth: 0.",
    () => "Hehe, that one's going in the field notes.",
    () => "Haha! Good thing moths bounce.",
  ],
  slingshot: [
    () => "Wheee— ahem. Slingshot logged. Very professional.",
    () => "Ooo, nice throw!",
    () => "Gravity assist, butterfly-style!",
  ],
  chatter: [
    () => "Every star out here is a sun! Some have planets nobody's named yet... extra credit?",
    () => "Light from the faintest stars here left home before Earth's pyramids were built. Long trip!",
    () => "Autumn's when you look away from the Milky Way... out into the deep, deep dark. Ooo.",
    () => "I log everything we pass in the Index. Good study habits!",
    () => "Fun fact: the moth thinks it's leading. I let it. :D",
    () => "Quiet out here... I like it.",
    () => "A star's colour is its temperature! Blue's hottest, red's coolest... backwards from your taps, huh?",
    () => "Most stars you can see are within a thousand light-years. The sky's a neighbourhood! A big one.",
  ],
};

/** Minimum seconds between two lines for the same event type (0 = always). */
const COOLDOWN: Partial<Record<CorEventType, number>> = {
  near_star: 40, latched: 12, missed: 15, dropped: 20, knot: 6, slingshot: 25, chatter: 60, idle: 25, slam: 10,
};
/** Chance a routine event gets a line at all, once its tutorial line is done. */
const CHANCE: Partial<Record<CorEventType, number>> = {
  near_star: 0.35, latched: 0.6, missed: 0.6, dropped: 0.5, knot: 0.55, slingshot: 0.5, slam: 0.8,
};
const PRIORITY: Record<CorEventType, number> = {
  chain_fired: 4, session_start: 3, inspect: 3, near_star: 1, latched: 2, missed: 2, dropped: 1, knot: 1,
  constellation_complete: 3, all_complete: 3, finale_offer: 4, finale_lead: 5, slingshot: 1, idle: 2, ask: 3, sight: 1, chatter: 0, slam: 2,
};

function fill(text: string, c: CorContext, e: CorEvent): string {
  const constName =
    (e.type === "latched" || e.type === "knot" || e.type === "near_star") ? e.star.constellationName
    : e.type === "constellation_complete" ? e.name
    : c.tying?.name ?? "";
  return text.replace(/\{const\}/g, constName);
}

/** The hand-written C.O.R. */
export function createScriptedCor(memory: CorMemory = loadMemory()): CorProvider & { memory: CorMemory } {
  const lastAt = new Map<CorEventType, number>();
  const lastVariant = new Map<CorEventType, number>();

  const once = (key: string) => {
    if (memory.once.includes(key)) return false;
    memory.once.push(key);
    saveMemory(memory);
    return true;
  };
  const cooled = (t: CorEventType, now: number) => now - (lastAt.get(t) ?? -Infinity) >= (COOLDOWN[t] ?? 0);

  function line(id: string, text: string, priority: number, extra: Partial<CorLine> = {}): CorLine {
    return { id, text, priority, ...extra };
  }

  /** Directions to the next constellation, pointing the way. */
  function heading(c: CorContext, id: string): CorLine | null {
    const n = c.next;
    if (!n) return null;
    const close = n.distance < 40;
    const text = close
      ? `${n.name} is right here — ${n.direction}! Look look.`
      : pick([
        `${n.name} is ${n.direction} of us. I've marked it!`,
        `Try ${n.name}... ${n.direction}. Follow my arrow!`,
        `Next lesson: ${n.name}, ${n.direction}.`,
      ], () => false)[0];
    return line(id, text, PRIORITY.ask, { point: n.at, mood: "curious", hold: 3.5 });
  }

  /** Asked while tying: how it's going, where the next star is, and something about the constellation. */
  const factIndex = new Map<string, number>();
  function aboutTying(c: CorContext): CorLine[] {
    const t = c.tying!;
    if (t.firing) return [line("ask:firing", "Hang on — it's going off!!", 3, { hold: 1.5, mood: "happy" })];
    const left = t.total - t.tied;
    const status = t.next?.home
      ? `${t.name}: ${t.tied} of ${t.total} tied. Last one's the star we started on — loop the silk back round it!`
      : t.next
      ? `${t.name}: ${t.tied} of ${t.total} tied. ` + (t.next.name
        ? `${left === 1 ? "Last one is" : "Next is"} ${t.next.name}, ${t.next.direction}!`
        : `${left === 1 ? "Last star is" : "Next star is"} ${t.next.direction}!`)
      : `${t.name}: all ${t.total} tied! Bring the silk back round and set it off!`;
    const out = [line(`ask:tying:${t.constellation}:${t.tied}`, status, 3, { point: t.next?.at, mood: "curious", hold: 3 })];
    const facts = CONSTELLATION_FACTS[t.constellation];
    if (facts?.length) {
      const k = factIndex.get(t.constellation) ?? 0;
      factIndex.set(t.constellation, k + 1);
      out.push(line(`fact:${t.constellation}:${k % facts.length}`, facts[k % facts.length], 3,
        { point: t.next?.at, mood: "curious" }));
    }
    return out;
  }

  /** The star readout: what it is, how far and how big, and something worth knowing. */
  function readout(info: StarInfo, key: string | number, scanning: boolean): CorLine[] {
    const d = describeStar(info);
    const out = [line(`star:${key}:id`, `${scanning ? "Scan complete, logging it! " : ""}${d.identity}`, 3, { mood: "curious", hold: 3 })];
    if (d.scale) out.push(line(`star:${key}:scale`, d.scale, 3, { mood: "curious", hold: 3.2 }));
    if (d.fact) out.push(line(`star:${key}:fact`, d.fact, 3, { mood: "curious" }));
    return out;
  }

  function variant(e: CorEvent, c: CorContext): CorLine | null {
    const vs = LINES[e.type];
    if (!vs?.length) return null;
    const [v, i] = pick(vs, (_, k) => k === lastVariant.get(e.type) || c.recent.includes(`${e.type}:${k}`));
    lastVariant.set(e.type, i);
    return line(`${e.type}:${i}`, fill(v(e, c), c, e), PRIORITY[e.type],
      { mood: e.type === "constellation_complete" || e.type === "all_complete" || e.type === "slam" ? "happy" : "neutral" });
  }

  const provider = {
    memory,
    respond(e: CorEvent, c: CorContext): CorAnswer {
      const now = c.time;
      const result = <T extends CorAnswer>(l: T): T => { if (l) lastAt.set(e.type, now); return l; };

      switch (e.type) {
        case "session_start": {
          if (once("tut:hello")) {
            return result([
              line("tut:hello", TUTORIAL.hello, 3, { hold: 3.5, mood: "happy" }),
              line("tut:controls", TUTORIAL.controls, 3, { hold: 4 }),
            ]);
          }
          return result(variant(e, c));
        }
        case "near_star":
          if (once("tut:near")) return result(line("tut:near", TUTORIAL.near, 3, { point: undefined }));
          break;
        case "latched":
          if (e.finished) {
            if (once("tut:sling")) return result(line("tut:sling", TUTORIAL.sling, 3));
            if (!cooled("latched", now) || Math.random() > 0.4) return null;
            return result(line(`sling:${Math.floor(Math.random() * 3)}`,
              pick(["Wind it up... wind it up...", "Slingshot ready when you are!", "Round and round... and let go!"], () => false)[0], 1));
          }
          if (once("tut:latched")) return result(line("tut:latched", fill(TUTORIAL.latched, c, e), 3));
          break;
        case "knot":
          if (once("tut:knot")) return result(line("tut:knot", fill(TUTORIAL.knot, c, e), 3));
          // The last knot before a chain always gets a word
          if (e.total - e.tied === 1) return result(line("knot:last", "One more and it goes boom!", 2, { mood: "happy" }));
          break;
        case "missed":
          if (once("tut:miss")) return result(line("tut:miss", TUTORIAL.miss, 3));
          break;
        case "constellation_complete": {
          if (e.done === e.total) return null; // all_complete says it
          if (once("tut:complete")) return result(line("tut:complete", fill(TUTORIAL.complete, c, e), 3, { hold: 4, mood: "happy" }));
          return result(variant(e, c));
        }
        case "all_complete":
          return result(variant(e, c));
        case "finale_offer": {
          const v = variant(e, c);
          return result(v && { ...v, hold: 6, mood: "happy" });
        }
        case "finale_lead": {
          const v = variant(e, c);
          return result(v && { ...v, hold: 3, mood: "happy" });
        }
        case "slam": {
          if (!cooled("slam", now) || Math.random() > (CHANCE.slam ?? 1)) return null;
          if (e.speed < SLAM_HARD) return result(variant(e, c));
          const [text, i] = pick(SLAM_HARD_LINES, () => false);
          return result(line(`slam:hard:${i}`, text, PRIORITY.slam, { mood: "happy" }));
        }
        case "chain_fired": {
          const v = variant(e, c);
          return result(v && { ...v, hold: 1.2, mood: "happy" });
        }
        case "idle": {
          if (!cooled("idle", now)) return null;
          if (once("tut:ask")) return result(line("tut:ask", TUTORIAL.ask, 2));
          return result(heading(c, "idle:heading"));
        }
        case "inspect": {
          const out = readout(e.info, e.star.gameId, true);
          if (once("tut:sling")) out.push(line("tut:sling", touchOnly() ? TOUCH.askAgain : "Wrap round it and let go to slingshot... or press C and ask me again!", 3));
          return result(out);
        }
        case "ask": {
          if (c.slinging) {
            // On a charted star: read it out again, then where to go next
            const out: CorLine[] = c.slinging.info
              ? readout(c.slinging.info, c.slinging.star.gameId, false)
              : [line(`ask:sling:${c.slinging.constellation}`, `We already charted ${c.slinging.name}! Wrap round this star and let go to slingshot.`, 3, { hold: 3 })];
            const h = heading(c, "ask:heading");
            if (h) out.push(h);
            return result(out);
          }
          if (c.tying) return result(aboutTying(c));
          const h = heading(c, "ask:heading");
          return result(h ?? line("ask:done", "Nothing left to learn here... the autumn sky's all yours. :D", 3, { mood: "happy" }));
        }
        case "sight": {
          const facts = SIGHT_FACTS[e.sight.id];
          if (!facts?.length) return null;
          const k = e.visits % facts.length;
          memory.sights[e.sight.id] = e.visits + 1;
          saveMemory(memory);
          return result(line(`sight:${e.sight.id}:${k}`, facts[k], PRIORITY.sight,
            { point: e.sight.at, mood: "curious", hold: Math.min(8, 3 + facts[k].length * 0.03) }));
        }
        case "chatter":
          if (!cooled("chatter", now)) return null;
          return result(variant(e, c));
      }

      // Routine events: after their tutorial, sometimes — and not too often
      if (!cooled(e.type, now) || Math.random() > (CHANCE[e.type] ?? 1)) return null;
      return result(variant(e, c));
    },
  };
  return provider;
}
