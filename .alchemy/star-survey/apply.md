# Star-survey apply log

## 2026-11-23 — apply: foundations (color, type, spacing, shape, motion) + reset bug — 324 raw → tokens

Page edge reviewed first: the owner picked 12 / 24 / 48 (phone / tablet / desktop) over the proposed 16 / 24 / 48.

What changed:
- `globals.css` is the token set only: the 12 colors, 7 sizes, 3 trackings, tablet/desktop breakpoints, `--width-panel`, `--radius-sm`, durations and easings in `@theme`; fonts and the three glows in `@theme inline` (so an element's own `--glow-color` and next/font's variables resolve where used); `--glow-color` defaults to signal on `:root`. The unlayered `* { margin:0; padding:0 }` reset is gone (preflight does it), with the 365 lines of dead CSS from the old site. Calm stops spin / pulse / ping / twinkle and sets `scroll-behavior: auto`.
- Fonts: Rajdhani 500/600/700, Inter, JetBrains Mono via next/font on `<html>` (`--font-rajdhani`, `--font-inter`, `--font-jetbrains-mono`); Courier New removed. `layout.tsx` is a server component now.
- `shared/lib/motion.ts`: `DUR`, `EASE`, plus `prefersReducedMotion()` and `scrollBehavior()`. The app is wrapped in `<MotionConfig reducedMotion="user">`; every framer transition uses DUR/EASE, exits use the exit easing one step faster; rail and section scrolls are instant when calm.
- Merge maps applied to rail, info readout, layout, orb, Cori's bubble, GameHUD, section pages, Card, Button, Diamond, Scene fade: cyan → signal (headings → text), white/α → text / muted / faint, darks → surface / void, sizes → micro…hero, tracking → wide / spaced / spread, semibold → bold, md: → tablet:, steps 1.5 / 2.5 / 5 → 2 / 3 / 4 (6 from tablet), radii off, blur → xs, glows → glow-hover / glow-active / glow-dot, 540px → `--width-panel`.
- Page edge 12 / 24 / 48: info readout `left-3 bottom-3 tablet:left-6 tablet:bottom-6 desktop:left-12 desktop:bottom-12`; GameHUD bars `p-3 tablet:p-6 desktop:p-12`; rail stays top-4.
- Cori's bubble: moods on the palette (neutral signal, happy gold, curious flame, alert ember; alert eyebrow cream), glows in her mood only while typing, `px-3 py-2` replaces the inline padding workaround.
- Rail: labels mono 10 caps; current gold with a glowing gold dot and stem, rest faint, hover muted; focus ring.
- Button: the undefined `--btn-*` colors replaced by the Controls classes (primary → action gold, the rest → quiet signal), Shape's glow map, focus ring. Still the old component; step 2 replaces it.
- Game canvas: every `10px monospace` → JetBrains Mono read from `--font-mono`; HUD readouts on gold / text / muted / faint. Constellation names: Rajdhani 700 from `public/fonts/rajdhani-700.woff` (troika takes woff, not CSS fonts; OFL license beside it), in signal; zone lines cream.
- Thruster bar out of play (Controls: the trail shows boost). The slingshot wind-up pips, which it also drew, are their own `drawSlingshot` and stay. The SilkSandbox keeps the bar.

Left on purpose:
- Brought forward from Responsive: phones show the rail's dots + only the current label. At the 10px floor six labels overlapped at 390px wide.
- Not mapped, step 2 deletes them: the tarot back (purples, gold filigree, its label), `effects/crystal/**`, HoverSparkles, `ui/Text.tsx` (Type: "not in this pass").
- Dev-only sandboxes (SilkSandbox, NebulaSandbox) keep their own colors and debug fonts; out of scope.
- Not in this step: component opacity 0.9, Ticks, Frame (Containers, step 2); game calm flag and fx amounts (Effects, step 8); GameHUD dev gating (Shell, step 3).
- Character colors untouched (Effects): butterfly fire, luna moth green and purple body, the moth's halo, red string, glitter, embers. Two brief lines conflict with that; sent as questions.
- Moth wings: still the open question.

## 2026-11-23 — apply: foundations follow-up (owner's answers) — 3 raw → tokens

- The moth is overlay: his halo is signal now (the projection look comes with Avatars). His purple edges and eye rims are plum.
- Dev stuff out, first pass: the scanner readout (HUD, `scannerState` in the store, the per-frame check in SkyPlay) and the thruster gauge (`drawEnergyBar`, the sandbox's too). Slingshot pips stay via `drawSlingshot`.

Left on purpose: the dev controls (zoom, lines, unlock, reset), the controls hint and the progress line are still there; they go bit by bit (Shell: dev builds only).
