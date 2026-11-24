/**
 * The projection's code (Projection, owner's direction 2026-11-24): the bits
 * that spill out when the overlay cracks, the code that rebuilds it, and the
 * moth's trail. Mostly 0s and 1s, now and then one of the four alchemical
 * elements (drawn: fonts rarely carry the alchemical block) or a planetary
 * metal. Drawn small and soft: a faint glow in its own colour, see-through.
 * Pure canvas helpers, shared by the DOM's debris layer and the game.
 */

/** Planetary symbols (also the alchemical metals: ☉ gold, ☽ silver, ☿ mercury, ♀ copper, ♂ iron, ♃ tin, ♄ lead), salt, spirit. */
const SYMBOLS = ["☉", "☽", "☿", "♀", "♂", "♃", "♄", "⊕", "⊖", "✶"];
/** The four elements: fire △, water ▽, air △ barred, earth ▽ barred. */
export type Element = "fire" | "water" | "air" | "earth";
const ELEMENTS: Element[] = ["fire", "water", "air", "earth"];
export type Glyph = { text: string } | { element: Element };

/** Size of a glyph, px. */
export const GLYPH_PX = 7;

export const binary = (): Glyph => ({ text: Math.random() < 0.5 ? "0" : "1" });

/** A symbol only: an element or a metal (the moth's trail's glints). */
export function pickSymbol(): Glyph {
  return Math.random() < 0.5 ? { element: ELEMENTS[Math.floor(Math.random() * 4)] } : { text: SYMBOLS[Math.floor(Math.random() * SYMBOLS.length)] };
}

/** Mostly binary (72%), then elements (14%) and metals (14%). */
export function pickGlyph(): Glyph {
  const r = Math.random();
  if (r < 0.72) return binary();
  if (r < 0.86) return { element: ELEMENTS[Math.floor(Math.random() * 4)] };
  return { text: SYMBOLS[Math.floor(Math.random() * SYMBOLS.length)] };
}

/** Is it a 0 or a 1 (they flip as they fall; symbols stay what they are). */
export const isBinary = (g: Glyph) => "text" in g && (g.text === "0" || g.text === "1");

let family = "";
/** The glyph font: JetBrains Mono from the --font-mono token. */
export function glyphFont(px = GLYPH_PX): string {
  if (!family && typeof document !== "undefined") {
    const css = getComputedStyle(document.documentElement);
    family = css.getPropertyValue("--font-mono").trim() || css.getPropertyValue("--font-jetbrains-mono").trim() || "monospace";
  }
  return `${px}px ${family || "monospace"}`;
}

/**
 * One glyph at (x, y), soft. `color` is "r,g,b". Set `ctx.font` to
 * glyphFont() and textAlign/textBaseline to center/middle first.
 */
export function drawGlyph(
  g: CanvasRenderingContext2D, glyph: Glyph, x: number, y: number, rot: number, color: string, a: number, scale = 1,
  /** The glow under it (off where hundreds draw a frame: the moth's trail brings its own). */
  soft = true,
) {
  if (a <= 0.01) return;
  g.save();
  g.translate(x, y);
  if (rot) g.rotate(rot);
  if (scale !== 1) g.scale(scale, scale);
  g.globalAlpha = Math.min(1, a);
  g.fillStyle = g.strokeStyle = `rgb(${color})`;
  if (soft) {
    g.shadowColor = `rgba(${color},0.7)`;
    g.shadowBlur = 3;
  }
  if ("text" in glyph) g.fillText(glyph.text, 0, 0);
  else {
    const up = glyph.element === "fire" || glyph.element === "air";
    const s = 2.4, d = up ? 1 : -1;
    g.lineWidth = 0.8;
    g.beginPath();
    g.moveTo(0, -s * d);
    g.lineTo(s * 0.9, s * 0.75 * d);
    g.lineTo(-s * 0.9, s * 0.75 * d);
    g.closePath();
    if (glyph.element === "air" || glyph.element === "earth") {
      g.moveTo(-s * 0.85, 0.4 * d);
      g.lineTo(s * 0.85, 0.4 * d);
    }
    g.stroke();
  }
  g.restore();
}

/** "#rrggbb" → "r,g,b". */
export function hexRgb(hex: string): string {
  const n = parseInt(hex.replace("#", ""), 16);
  return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`;
}
