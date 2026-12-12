# Star-survey apply log

## 2026-11-23 — apply: foundations (color, type, spacing, shape, motion) + reset bug — 324 raw → tokens

Page edge reviewed first: the owner picked 12 / 24 / 48 (phone / tablet / desktop) over the proposed 16 / 24 / 48.

What changed:
- `globals.css` is the token set only: the 12 colors, 7 sizes, 3 trackings, tablet/desktop breakpoints, `--width-panel`, `--radius-sm`, durations and easings in `@theme`; fonts and the three glows in `@theme inline` (so an element's own `--glow-color` and next/font's variables resolve where used); `--glow-color` defaults to signal on `:root`. The unlayered `* { margin:0; padding:0 }` reset is gone (preflight does it), with the 365 lines of dead CSS from the old site. Calm stops spin / pulse / ping / twinkle and sets `scroll-behavior: auto`.
- Fonts: Rajdhani 500/600/700, Inter, JetBrains Mono via next/font on `<html>` (`--font-rajdhani`, `--font-inter`, `--font-jetbrains-mono`); Courier New removed. `layout.tsx` is a server component now.
- `shared/lib/motion.ts`: `DUR`, `EASE`, plus `prefersReducedMotion()` and `scrollBehavior()`. The app is wrapped in `<MotionConfig reducedMotion="user">`; every framer transition uses DUR/EASE, exits use the exit easing one step faster; rail and section scrolls are instant when calm.
- Merge maps applied to rail, info readout, layout, orb, C.O.R's bubble, GameHUD, section pages, Card, Button, Diamond, Scene fade: cyan → signal (headings → text), white/α → text / muted / faint, darks → surface / void, sizes → micro…hero, tracking → wide / spaced / spread, semibold → bold, md: → tablet:, steps 1.5 / 2.5 / 5 → 2 / 3 / 4 (6 from tablet), radii off, blur → xs, glows → glow-hover / glow-active / glow-dot, 540px → `--width-panel`.
- Page edge 12 / 24 / 48: info readout `left-3 bottom-3 tablet:left-6 tablet:bottom-6 desktop:left-12 desktop:bottom-12`; GameHUD bars `p-3 tablet:p-6 desktop:p-12`; rail stays top-4.
- C.O.R's bubble: moods on the palette (neutral signal, happy gold, curious flame, alert ember; alert eyebrow cream), glows in her mood only while typing, `px-3 py-2` replaces the inline padding workaround.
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

## 2026-11-23 — apply: components (containers, controls, content blocks, press burst) — ~120 raw → tokens, ~2 000 lines of old UI deleted

What changed:
- New shared parts: `Ticks` (2px corner L's: frame 12 / 8 on phones, plate and button 8, sm button 6), `Frame` + `Plate` (see-through void/35 or reading void/60, signal/6 wash, 4px frost, 1px signal/35 line; `alive` = signal/80 + glow-active; optional eyebrow + title header), `MenuList` (tablist of rows: mono index, title, meta; selected gold with the 3px bar and gold/8; arrows / Home / End), `Leader` + `leaderPath()` (one 45° elbow, draws in over DUR.enter, whole when calm), `Button` (action / quiet, sm 24 / md 32 / lg 40, ticks on action, 44px hit pad on coarse pointers, disabled faint, loading scan line, `href` renders a link with new-tab rel), `PressBurst` (eight firework petals from the press point, clipped, .7 → 0 over DUR.slow with EASE.exit, in the object's --glow-color, action alternating gold / flame; calm: a rim flash), content parts `Eyebrow` / `EntryTitle` / `Meta` / `Body` / `Chip`, `EntryDetail` (links as quiet sm Buttons with ↗), `Readout`.
- `.projected` in globals.css: component roots at 90%, nested ones don't compound.
- Data: `Entry` replaces `DeckTab`; Experience, Projects, Open Source are entry lists; Skills is Education (EntryDetail) + four Readouts; intros left-aligned.
- Layout: the intro is a reading Frame with the section title in its header (h1); Menu list + an alive Detail frame (tabpanel) under it; Skills in a reading Frame. Side by side, the 1280 split, the accordion and the row → detail leader are Layouts (step 3).
- InfoBar: LAUNCH SHIP is the action lg Button, alive at rest. GameHUD: Disengage quiet md; the dev controls are quiet sm Buttons on a Plate.
- Rail labels carry the press burst and aria-current. The orb's Diamond is an AR node: 1px signal ring + gold diamond outline, lit while dragged and on Play, press burst.
- C.O.R speaks on a reading Plate, alive in her mood color while typing, with a leader from the plate to the butterfly drawn in her own frame loop.
- Deleted: gem/Card (flip, tarot, CrystalChrome), gem/Button, effects/crystal/**, animations/HoverSparkles, the old unused ui/Text.tsx.
- `cn()` now knows the token names (tailwind-merge was dropping `text-micro` next to a text color; that also fixes step 1's rail labels).

Left on purpose:
- Entry eyebrows and links: not in the data, never guessed (question sent).
- The SilkSandbox's own dev buttons; Leader between a selected row and its Detail and from the rail / orb (Layouts, Shell, Orb steps).
- Press burst petals use drawFirework's petal shape with one palette color, not a chiyogami pattern (the pattern sets wait on Effects' 8 designs).

## 2026-11-23 — apply: layouts + shell & navigation — 3 names → one SECTIONS table, the 350vh scroller → hash addresses

What changed:
- `home/sections.ts`: the one SECTIONS table {id, rail, title, layout} (ABOUT, WORK, SKILLS, PROJECTS, OPEN SOURCE, PLAY) and SITE_LINKS. Rail labels, section frame titles and the info readout title read it; pages keep only their content (`getSectionContent(id)`).
- `home/sectionNav.ts`: the section is the URL hash (default about). `goToSection` pushes history; hashchange / popstate sync it back; `document.title` = "<title> · Richard Nunez". The invisible scroller and every `.overflow-y-auto` scrollTo are gone.
- Input: rail clicks; ↑ ↓ ← → PageUp PageDown (not while a list or field has focus); a wheel flick or a 50px swipe steps one section, then input stays quiet for DUR.scene and for the rest of a trackpad flick; a panel that can still scroll keeps the wheel. The orb's dial follows the section (animated over DUR.scene, instant when calm) and its drag points at a section.
- Layouts: readout (About, Skills: one 540 reading Frame, Skills' education and readouts below a rule), menu-detail (intro Frame; from 1280 the Menu list 280 + 20 + alive Detail 460 with a gold leader from the selected row, redrawn per selection; below 1280 one Frame whose selected row opens in place, height over DUR.enter), launch (Play: none). The column runs from the content top to 160 / 200 / 180 px above the bottom; frames scroll inside (Frame `scrollClassName`: header and ticks stay put).
- Comms (`home/base/Comms.tsx`): GITHUB ↗ · RÉSUMÉ ↗ · CONTACT as quiet sm Buttons on a Plate top-right; below 1100 one LINKS button opening a small reading Frame (Esc / outside closes). Links without a URL show disabled.
- Hand-off: the shell stays mounted and fades out over DUR.scene (calm DUR.base), inert while hidden; the HUD fades in after; Disengage reverses it and the hash is kept.
- GameHUD: production shows Disengage ("← EXIT" below 600) and C.O.R; the dev plate, controls hint and progress render only in `next dev`.
- Landmarks while there: `<nav aria-label="Sections">` (rail), `<aside aria-label="Links">` (comms), one `<main id="content">` (the column; layout.tsx and page.tsx no longer nest mains).

Left on purpose:
- Comms from 1100 wide, not tablet, and its right edge on the page edge (hypotheses sent).
- Orb still the old dial + diamond (OrbStick is step 5); the rail isn't a tablist yet, Esc-to-disengage and skip link wait for Accessibility (step 4).
- Site link URLs: none given; disabled until the owner sends them.

## 2026-11-23 — apply: accessibility — 0 raw → tokens (wiring only; the colors were set in step 1)

What changed:
- Skip link (`shared/ui/SkipLink.tsx`): "Skip to content", first in the body, sr-only until focused (void, signal line, mono micro). It focuses `<main id="content">` directly: the hash is the section, so following `#content` would leave the section.
- Rail: `role=tablist` (horizontal) with one `role=tab` per section, `aria-selected`, `aria-controls="content"`. Only the current tab is in the tab order; ← → ↑ ↓ / Home / End move between sections with the selection following focus. Dots and stems are aria-hidden. Touch gets a 44px hit pad.
- `<main id="content">` exists in every section, including Play, where it holds an sr-only h1 (the section title) and the one sr-only paragraph describing the game. `tabIndex=-1`, so the skip link and focus moves can land on it. One h1 per section (the Frame title); the info readout's big title repeats it and is now aria-hidden (it was a second h2); the role line under it is a `<p>`.
- The sky is aria-hidden (the canvases and the orb, which only repeats the rail for pointers until the OrbStick in step 5).
- Keys: PageUp / PageDown step sections even while a list has focus; arrows stay with the rail and the lists. A focused panel that can still scroll keeps the arrows and Page keys, the same rule the wheel follows.
- Scrolling panels: when a Frame's content overflows, its scroll box joins the tab order as a region named by the Frame's title, with the signal focus ring.
- Focus: if focus was inside the section that left (Page keys, wheel), the new `<main>` takes it. LAUNCH SHIP moves focus to the game HUD's region ("Game"), not onto Disengage, so a stray Enter or Space mid-flight doesn't end it. Esc disengages; focus comes back to LAUNCH SHIP.
- C.O.R: one polite live region reads her whole line once. The typewriter plate is aria-hidden, and the same line twice in a row isn't re-read.

Checked (headless Chrome, production build, real key events): Tab order skip link → rail tab → comms → section controls → scroll regions, focus ring on each; skip link → main; rail → and End; LAUNCH → HUD focus, shell inert; Esc → shell back, focus on LAUNCH, hash kept; PageDown from a menu row → the next section's main. 1440×700 and 390×844.

Left on purpose:
- No confirm on Esc: nothing is lost on disengage (the moth resumes where it left off; art saves as it's made). Evidence sent.
- The game's sr-only description is worded from the pitch and the controls hint; the owner may reword it (question sent).
- Disabled comms links aren't focusable, so screen-reader users only meet them while browsing, not tabbing. Fine until the URLs land (step 9).
- In-game controls are keyboard-ready but the game itself isn't screen-reader playable; out of scope.
- No screen-reader pass with a real reader (NVDA / VoiceOver) yet; checked through the DOM and roles only.

## 2026-11-23 — apply: orb stick — the half-off-screen dial + diamond → OrbStick (0 raw colors: tokens only)

What changed:
- `home/base/OrbStick.tsx` replaces `home/base/Orb.tsx` and `gem/Diamond.tsx` (both deleted, the `gem/` folder with them). It sits fixed and fully on screen bottom-right on the page edge (12 / 24 / 48 + safe-area insets), 136 / 168 / 200 px. The ring is a see-through frame (void/35, signal/35 line, signal/6 wash, frost). The stick disc is gold/10 with a gold/89 line. Button 2 is a ▴ in signal at the ring's top. The side button is a 44px "?" in flame, left of the ring.
- Zones follow the brief: where the pointer goes down picks them. Inside 70% of the radius is the stick (a tap = button 1: up within 250 ms and under 6 px), the ring within ±50° of 12 o'clock is button 2, and the rest of the ring does nothing. Pointer Events with capture, touch-action none.
- Site:
  - 6 section notches around the ring, the current one gold. The stick aims at the nearest notch (past 35% of the disc), the aimed section's rail label shows above the orb in gold, and release goes there (`goToSection`, so the hash and history follow).
  - Button 1 opens the next entry in a Menu list (side by side or accordion), scrolls a Readout down 80% of its box, and launches on Play. Button 2 does the reverse. Entries clamp at the ends.
- Game (`game/play/orbInput.ts`; SkyPlay reads it every frame like WASD):
  - The stick steers analog, with a 0.12 dead zone. Past 85% it fires the thruster.
  - Button 1 ties the silk and the next tap lets go (slingshot); steering stays free while the silk holds.
  - Button 2 recalls and the side button asks C.O.R.
  - Space, the mouse and R still work as before.
- The orb sits outside the shell, so it stays through the hand-off and the game. It is z 30 on the site, z 50 in play (the game canvas is 40). Notches hide in play.
- Press feedback: the pressed zone glows in its role color (gold, signal, flame) for 200 ms, the stick and side get the PressBurst, and `navigator.vibrate(10)` where supported. While steering, the stick follows the pointer (30% of the radius) and eases home over 200 ms (calm: snaps).
- Keyboard: the stick, button 2 and the side button are real buttons, labelled with the recipe's texts ("Silk / next", "Recall / previous", "C.O.R, help"). Enter or Space on the stick is button 1. No slider: the rail and arrows already move sections.
- Wheel and swipe gestures that start on the orb never step sections (`data-own-swipe`).
- The entry selection moved into the section store (`useSectionStore.entry`, `entryIndex`), so the orb and the Menu list share it.
- The info readout gets a max-width per tier so its title wraps before the orb and its side button. "SELECTED WORKS" ran into the "?" at 390.

Checked:
- Production build, real pointer events in headless Chrome at 1440: a drag to 2 o'clock went to #work. Taps on the stick stepped entries 0 → 1 → 2 and clamped there, the ring top stepped back, a press on the ring's side did nothing, a drag to 10 o'clock went to #play, and a tap there launched the game with the orb on top.
- Dev build, game state read live: the stick moved the moth east, full deflection set boosting, a tap held the silk, and button 2 recalled.
- Screenshots at 390 and 1280.
- Two taps missed in headless runs: the release reached the page 740 ms after the press while the 3 fps software renderer was busy, past the 250 ms tap window. This is a test-rig artifact, but a slow phone mid-transition could see the same thing; worth a try on a real device.

Left on purpose:
- The orb's states beyond docked and field down. Transmitter (load) and recall (beam in, pulse) belong to the Opening and Projection steps (6, 7).
- The moth in his tank: the stick disc is empty for now. He's drawn on the game canvas and parked low-right on the homepage. Moving him into the tank and letting him swim is Avatars work (step 6).
- The side button on the site is shown but disabled: C.O.R's site guide needs her site lines (open, Scope). In the game it works.
- The left-handed mirror (a hypothesis, not built).
- The orb-node → info-readout leader waits for the overlay step.

## 2026-11-23 — apply: the overlay (projection, avatars) — 0 raw → tokens (signal / signal-mixes only; the canvas uses the signal rgb)

What changed:
- `shared/lib/projection.ts`, the projection's one source:
  - The orb's centre (reported by OrbStick).
  - The pulse: a ring from the orb at 1.4 px/ms, exposed as `--pulse-r` on `<html>` plus `data-pulsing` while it runs.
  - A shared clock: shimmer drift at 5 fps and a timed pulse every 12 s.
  - Pulses fire on appear (0.3 s after load), on every section change (`goToSection`, back/forward), and on the timer.
- `shared/ui/effects/Projection.tsx`: the layers inside every Frame (Plate, Menu list, Detail, C.O.R's plate), every Button and the orb ring. Each measures its parent against the orb (`--ox/--oy`, `data-far` 0/1/2).
  - Scanlines: a repeating-radial-gradient centred on the orb, 1px every 3px at signal 7%, drifting outward 1px/s in 5 steps a second.
  - Edge: a copy of the line just inside it with an feTurbulence/feDisplacementMap shimmer, 0.5 / 1.4 / 2.5 px by distance from the orb. Each pulse re-seeds it.
  - Pulse: a 4px signal/50 band on the surface, plus the line lit (signal/95 with an outer and inner glow), masked to a 14px band around the ring. Text is never covered by a fill.
  - Dropouts: every 5–18 s (÷ farness 0.7–1.6) one border side or one corner tick flickers out for 0.4–1 s.
  - The rail's line gets the far shimmer (it has no surface for rings).
- Rewrite in place (`shared/lib/useRewrite.ts`):
  - A section switch no longer swaps the page. `<main>` and its two windows stay put: the first Frame (readout or intro) and the Menu + Detail.
  - Each window turns into the new section when the ring reaches its nearest point, with one soft flicker (.12 → .7 → .5 → 1 over 320 ms). Windows the new section lacks fade out on arrival; new ones fade in.
  - The info readout bottom-left is rewritten the same way, so it updates first, being nearest the orb. The column's top moves over DUR.enter.
  - Focus that was inside a rewritten window goes to `<main>`.
- Avatars (`game/fx/avatarProjection.ts`): a pass per wing on the luna moth and on C.O.R's butterfly.
  - The art draws at 85%.
  - Rings from the orb's screen position (1px every 3px, signal 10%, the same drift) are clipped to the wing, drawing only the arc that crosses it.
  - A 1px signal rim at 90%, displaced by low-frequency noise: 0.25 px in the tank, 0.5 → 2.5 px by distance from the orb when flying.
  - The pulse lights the rim (1.5px, a glow) as the ring crosses.
  - Every 5–18 s one wing's rim drops out for 0.4–1 s.
  - Her flames draw over the pass (her own light).
- The moth's tank (Orb: docked): on the site the moth lives in the orb stick's disc, sized to 60% of it, and swims to a new random spot every 1.5–4 s. He doesn't follow the stick.
  - The ring's frost is masked off the disc so he shows clear through it.
  - The play field's edges hold him only in play, since the tank can sit past them.
  - Launch takes him out (the field drops). Disengage swims him back.

Checked: headless Chrome, production build, 1440×900. Rings on every frame and the orb, a dropout caught on the Detail's right edge, the pulse running (`--pulse-r` 1311 px 450 ms into a switch), About → Projects rewritten in place. The moth in his tank, zoomed ×3; the moth and C.O.R in flight with rims, zoomed ×3. Typecheck and lint clean, build passes.

Left on purpose:
- Leaning extras not built: the dashed tracking ring, the teal ghost when fast (open: offset by one frame of velocity or fixed px?), the callsign tag (it needs a callsign: copy from the owner).
- No visible ring travelling over the sky: the pulse shows only on surfaces, as on the mockup.
- The Opening's transmitter state and the recall beam (step 7); C.O.R's landing pulse comes with her landings (step 7).
- Performance not measured on a real device. The cost: a repaint of each projected surface 5×/s (drift and shimmer), a style update per frame during a ~1 s pulse, and a clipped arc pass per wing per frame. Worth a look on an integrated GPU.

## 2026-11-23 — apply: Opening + C.O.R on the site — the black load cover → the transmitter; C.O.R's site guide (0 raw colors: tokens, signal / gold / flame)

What changed:
- Opening (`home/opening/`):
  - The orb starts as the transmitter, centred at 1.5×. Its moving parts turn at their own speeds (SVG, rotating about the centre): a dashed outer ring, a gear (a toothed ring), a gold triangle and a square, and a link ring going out every 2.4 s.
  - A two-half cocoon sits in the tank and opens (the halves swing apart and fade) once the sky has drawn its first frames, with the moth already in the tank under it.
  - It holds until the site is ready to show (fonts + the sky's first frames; the content is static) + 1 s, then docks over DUR.scene.
  - Docking, space turns on: the sky's cover flickers off, then each part of the site (rail, comms, content, info readout) flickers on when the pulse from the orb reaches it.
  - SKIP › (bottom-centre) and Esc dock at once.
  - `html[data-opening]` keeps the parts dark from the first paint; there's a `<noscript>` fallback.
  - Calm: the orb waits in its corner, nothing turns, and everything fades in together.
- The moth's tank: he's placed in it from the first frame, and beams back whenever he's away (back from play: "recall", with a pulse as the field comes up).
- C.O.R on the site (`home/cor/`): the fire butterfly on her own canvas (z 50, never takes pointer events), drawn with the game's art and the step-6 projection pass.
  - She sparks out of the orb once space is on. Flights are varied bezier curves, 0.6–2.4 s by distance, and she perches on the top edge of her target, following it.
  - The tour runs once (`localStorage cor-tour`): welcome (at the orb) → orb → comms (résumé, or LINKS on narrow screens) → rail (on the current dot, not over its label) → one entry (goes to #work) → mission (goes to #play, on LAUNCH SHIP).
  - NEXT moves on, from her plate or the orb's button 1. SKIP TOUR is on every stop but the last. The orb's ? replays the tour (enabled on the site now).
  - After the tour, a section change sends her to that section's spot (a pulse on landing). Idles every 8–20 s: a loop (40%), a rest on a frame's top corner (35%), or a visit to the orb (25%). Phones get the orb visit only.
  - Her plate: a reading Plate (C.O.R eyebrow, signal dot, typewriter at the game's rate) with a signal leader to her. It sits wherever around her covers the least (frames, info readout, rail, comms, orb, LAUNCH). It shows 4–9 s by length, or until NEXT on the tour.
  - One polite live region reads each line once.
  - Calm: no flights or idles; she's at the spot, lines whole.
- Lines: only the welcome, exactly as the Opening gives it. Every other tour line and every spot line is empty (`home/cor/corSite.ts`). Production skips empty tour stops, so today the tour is the welcome alone, and she lands on spots silently. Development shows `[line needed: <stop>]` so the whole tour can be walked.
- On the site the game's butterfly and her glitter aren't drawn (C.O.R is her own there); in play she is the game's butterfly as before.

Checked: headless Chrome at 1440×900 (production and dev).
- Production: the transmitter → dock → the welcome on the orb; Esc with reduced motion (corner orb, still, welcome whole); NEXT → Play → LAUNCH → Esc → moth beamed back into his tank and C.O.R landed on LAUNCH SHIP.
- Dev: the full tour stop by stop, with the right sections and her plate off the content (on Play it went above the title, not over LAUNCH). `cor-tour` = done after.
- Typecheck and lint clean, build passes.

Fixed along the way:
- The orb's centre was recorded mid-dock on slow frames (the tank stayed mid-screen); it now reports again on `transitionend`.
- The plate covered the Play title: the column's `<main>` was counted as one big block.

Left on purpose:
- Every C.O.R line but the welcome (the owner's); step 9.
- "LAUNCH: the moth flies to the centre": he still jumps to where play resumes and the camera follows him there.
- Her REPLAY TOUR on the plate (leaning): the orb's ? does it for now. "? calls C.O.R to what you're looking at" (leaning) isn't built.
- Idle weights and timing are the brief's numbers, untuned.

## 2026-11-23 — apply: projection gaps (follow-up to step 6) — lines and marks, the orb's buttons, the game's lines

The owner asked what wasn't projected yet; this closes the gaps except fireworks (the owner is reworking them).

What changed:
- Lines and marks (`shared/ui/effects/useProjectedLine.ts`, `ProjLine`, `.proj-line` in globals.css): things with no surface for rings get the rest. A shimmer by distance from the orb (the same three filters), and the pulse lighting them as the ring reaches their nearest point (signal fill and glow for 320 ms).
  - Applied to: the rail's line, every dot and every stem; the info readout's rule; every Leader path (row → detail); C.O.R's leader on the site; in the game, C.O.R's leader, her target ring and her off-screen arrow.
- `projection.ts` gained `onPulse()` (pulse starts only, separate from orb moves).
- The orb: the stick disc and the ? button carry `<Projection/>`. The disc skips the rings: the ring's own rings already cross it, and doubling them doubled their alpha. The ▴ is part of the ring, which already has it.
- The game canvas:
  - The silk (all phases, the burn front, the knots) and the red strings are drawn through `shimmerPoint`: low-frequency noise of 0.5 → 2.5 px by distance from the orb, as the UI's lines.
  - After the silk, `pulseBand` lays a signal band around the pulse ring over what's already drawn on the overlay canvas (source-atop), so the strings, silk and guides light as it passes while the empty sky stays empty.
  - Live fireworks draw after the band, so they keep their own colours.
- C.O.R perches with her body above the edge (she sat across an entry's title).

Checked: production build, headless Chrome, 1440×900.
- During a section switch every `.proj-line` lit in turn (rail dots, stems, line, info rule, leader). All 16 got a shimmer level.
- The game ran with silk out and no errors.
- Typecheck and lint clean.

Still not projected, on purpose:
- Text (the brief: text never).
- Chips and Menu rows: they sit on a projected Frame.
- The transmitter's parts (they're the source).
- The canvas HUD bits on the top layer: the slingshot pips and tie-progress arrows (small), and the tie-progress text (text).
- The constellation labels (3D text in the sky scene).
- The settled art layer.
- Fireworks (the owner's rework).
- The rail has no rings: it has no surface. It gets shimmer, pulse and its dots, but no dropouts.

## 2026-11-23 — apply 8: fireworks + game calm, the rail's moons, the game's nodes

Owner's calls this step: all 18 firework designs instead of picking 8 (they'll cut what they don't like while playing); the red string and the star nodes projected, the stars themselves not; the rail redesigned as a projected line with gaps for lunar-phase pips.

What changed:
- `fireworkSpec.ts`: the 7 colour sets, weighted warm 5 / cool 2, rolled per firework; GOLD #FFD03B; patterns shippo / seigaiha / asanoha / ichimatsu (plain only on rays, beads, accents) per the brief's RING_PATTERNS, centres from the four. `DESIGN_COUNT` = 18: design i = centre ⌊i/6⌋ × ring i mod 6, its layout and patterns fixed per design. `DESIGN_POOL` / `CLASSIC_DESIGNS` gone. `drawFirework.ts`: plaid, stripes, dots draw code removed.
- Game calm (`game/calm.ts`): fireworks open at settleAt with a 300 ms fade; warp off; glitter and embers × 0.25.
- Star nodes (`drawNodes`, was `drawOutlines`): a projected ring outside each star not lit yet, carrying the near / still-needed / other-constellation cues; in play only (always without WebGL). The flame shader's rim and muted cues are no longer set. Guides' rings shimmer. Helpers in `fx/avatarProjection.ts`: `markDropout`, `traceProjectedCircle`.
- Red string: 90% alpha and dropouts on top of the shimmer and pulse it had.
- Rail (`NavBar.tsx`): line segments with gaps; `MoonPip` per section, a 12px projected surface (`<Projection/>`: rings, shimmer, pulse, dropouts on its outline) with the phase for its distance from the current section, lit toward it; it changes phase when the pulse reaches it (`useRewrite`). The sliding gold dot is gone.

Checked: tsc, lint (0 errors), build; headless: the rail at 1440 (About current: full gold moon, then gibbous → new), the game with nodes, five forced pops in the new colours, no exceptions; a script over 6,000 seeds: 18 distinct centre+ring pairs, only the four patterns, cool ≈ 1 in 6.

Left: Step 9 content (URLs, C.O.R lines), step 10 docs.

## 2026-11-23 — apply: dropout flickers (owner's polish)

- `shared/lib/flicker.ts`: three flicker curves (stutter, waver, fade), weighted 5 / 4 / 2, with `flickerAt`, `pickFlicker`, `flickerKeyframes`.
- `Projection.tsx`: a frame side's colour follows the curve per frame (color-mix, so the shimmer copy follows); a tick plays it as Web Animations keyframes with the jump.
- Canvas: `dropoutWing` returns the rim's opacity and jump per frame (moth, butterfly, C.O.R on the site); `markDropout` plays a hashed curve for strings and star nodes.

Checked: tsc, lint, build; headless over 40 s on Work: flickers ran on the rail's moons, frames, ticks and the orb, none stuck partway.

## 2026-11-24 — prototype: the projection cracks (owner's direction)

- `shared/ui/effects/debris.ts`: crack a side (`crackSide`) or a mark (`crackMark`); the bits spill, fall, fade; `onPulse` sends each crack's rebuild when the ring reaches it (15 s fallback); `healHost` on unmount. One canvas, loop only while cracked; max 3 open.
- `Projection.tsx`: 75% of dropouts try a crack first, else flicker. Ticks and `[data-flicker]` marks (the rail moons) can crack.
- Checked: tsc, lint, build; headless (sky GL dropped for speed): a frame's bottom side, a tick and a moon cracked, spilled in their colours, rebuilt on the timed pulse and came back whole.

## 2026-11-24 — cracks: softer bits, two-pass repair (owner's notes)

- Bits 7 px (was 10), elements drawn at 2.4 px; a 3 px glow, jitter, noisy alpha, binary flipping as it falls. Falling code no longer flies back: it falls and fades.
- Repair in two passes: the pulse rebuilds the gap in scrambling code; `echoPulse()` (projection.ts, `--pulse-r2`, a thinner fainter ring in the scan layer) follows 400 ms behind and restores the line. The echo only goes out when something's cracked. A crack stays open at least 1.5 s.
- Checked: tsc, lint, build; headless (prod, test hook removed after): the spill, the coded gap (frozen to shoot it) and the restore.

## 2026-11-24 — cracks everywhere + the code trail (owner's direction)

- `shared/lib/glyphs.ts`: the code's glyphs and soft drawing, shared by the page and the game.
- `debris.ts`: `crackLine` (bars and SVG paths), `spillBits` for the game; cracks mend when their owner hides.
- `useProjectedLine`: dropouts (8–24 s): crack 75%, else flicker; a hidden pointer never flickers into view.
- `game/fx/canvasCracks.ts`: canvas crack registry, two-pass repair on the pulse + echo; `markDrop` (strings, nodes), `dropoutWing` (rims) crack 75%; `fateString` and `traceProjectedCircle` leave the stretch out.
- `fx/glitter.ts`: the trail draws teal code over a halo.
- Checked: tsc, lint, build; headless in play (test hooks on a temp build, removed): nodes and C.O.R's plate cracked and spilled, the nodes rebuilt on the pulse, the trail is code; a stale crack from the site no longer lingers in play.

## 2026-11-25 — step 9, first pass (owner's sheet)

- C.O.R: the owner's tour lines (orb → avatar → comms → rail → entry → mission) and the About landing; Celestial Operations everywhere.
- Content: GitHub and résumé links; Work without CiviForm (not a job), eyebrows Justice Through Code and L&L Hawaiian Barbecue; Open Source is CiviForm (two PR links) and Scrapy (PR link, body pending); Projects link their repos.
- Avatar rim 80%; orb tap 350 ms.
- Pending on the owner: Contact, four landing lines, the game lines' voice, the new entries (drafts in the sheet), the callsign.
- Checked: tsc, lint, build.

## 2026-11-25 — step 9, second pass

- Projects: the owner's eyebrows (Housing, IsItWalkTime, Star-Survey).
- Contact: the owner chose a site-only address, assembled in the browser, with a copy button. Built: `CONTACT_EMAIL` in parts in `sections.ts`; the button joins and copies the address (mailto if the clipboard is blocked). Disabled until the address is set.
- Moth callsign "Townsperson#B" (for now) is recorded in the sheet; the tag itself waits on todo 5.
- Drafts in the sheet for review: the five remaining landing lines and all 63 game lines in C.O.R's site voice. Code keeps the current lines until they're marked Done.
- Checked: tsc, lint, build. The enabled Contact path is untested until an address exists.

## 2026-11-25 — C.O.R's hold menu (owner's backlog, not in the handoff)

- The orb's ? now has a tap and a hold. Tap: site = C.O.R flies to the section's spot (NEXT during the tour), game = ask her (as C). Hold past 350 ms: a fan of plates on a quarter arc up-left of the ?, slide and let go to pick; let go in the middle and it stays open as a plain menu. Keyboard: hold Enter/Space, ↑ or the menu key; arrows, Enter, Esc.
- Items: site = Replay tour, Index, Hush; game = Hint, Nearby, Index, Hush. Index and Nearby are disabled until the lore index (todo 2).
- Hush: site speaks only on the tour or when called; game drops lines under priority 3.
- First version had a label plus a hint line per item; four items overlapped on the arc, so items are one-line labels with the hint as tooltip and screen-reader text.
- Checked in headless Chrome: tap, hold, pick by direction, release-in-middle, Esc, keyboard, game items and Hint.

## 2026-11-26 — Momentum, first pass (owner's backlog, not in the handoff)

- The owner picked A (glide), C (knot kick), E (swing release), the camera lead, and a wake and warp that grow at top speed, all in the projection's look. They want to "gain and then maintain" momentum, like Tribes skiing.
- Sim (`sim/flight.ts`, tunable in `tuning.ts` and on the sandbox sliders):
  - Glide drag 0.99 while coasting or thrusting; the old 0.97 only when steering against the motion (the brake).
  - Soft top speed: thrust can't pass it, but speed from gravity, knots or slingshots bleeds off at 4 units/s² instead of being clipped.
  - Knot kick: +2 speed along the heading, top speed +2 for 1.5 s.
  - Swing keep: on a knot you leave at no less than 90% of the fastest you went circling that star. This is option E for this silk model, where the tie already lets go on the knot.
- Look:
  - Rush: 0 at cruise (8), 1 at 24.
  - Camera: leads by 0.5 s of travel (at most 20% of the screen), makes up its own follow lag, and pulls back up to 15% at full rush.
  - Wake: up to 2.5× longer and denser at full rush.
  - Projection streaks: the live game's speed warp. The art warp has no background to bend in play, so the wake is drawn as the projection's 1px-every-3px teal scanlines along the path, dropping out like the rims. Nothing shows at cruise.
  - The moth's rim strains (more shimmer) with rush.
- Checked:
  - A numbers run: coasting from 20 bleeds to cruise in 3 s, where it used to take 0.5 s.
  - tsc, lint and build.
  - Headless Chrome at the thruster's speed and, on a temporary 26 top speed, at full rush.

## 2026-11-26 — The survey Index (owner's backlog, not in the handoff)

- A new game-only screen, opened from C.O.R's hold menu (Index). It's built from the section parts: a header Frame (title, tabs with found/total, Close), then Menu list + alive Detail with the gold leader from 1280 wide, and the accordion below.
- Tabs: Constellations (with the figure the player's silk made, drawn as an SVG line in signal), Stars (C.O.R's readout), Sights (her facts so far, "1 of 2 facts"), and Field notes once the owner writes them.
- Only found entries are listed (the owner chose hidden until found).
- No pause: it sits over the sky at z-50. Esc (capture phase, so it doesn't disengage), the orb's button 2, or tapping C.O.R's ? again closes it. Arrows inside it don't steer the moth.
- In the sky: unlogged sights draw at 30%. The nearest unlogged thing pings with projection rings that quicken as you close in. In range, C.O.R scans it with a beam and an arc, which logs it.
- One piece of UI copy needs the owner's wording: the empty tab says "Nothing logged yet."
- Checked in headless Chrome at 1440 and 390: tabs, the detail, the accordion, mark-read, Esc, and arrow keys kept from the game. tsc, lint and build pass.
- Step 4: Nearby (C.O.R's menu, game): for 6 s she rings every star and sight within about 1.5 screens. Logged ones get a solid faint ring, new ones a bright dashed ring. Off-screen ones get an arrow on the screen edge (filled = new).
- Step 4: a "LOGGED · <name>" stamp rises off the moth in mono teal when something enters the log.
- Step 4: a signal dot sits on the ?'s top-left corner (in play) while there are entries newer than the last time the Index was opened. The ?'s label says so too.

## 2026-11-26 — Spawn / pause transitions (owner's backlog todo 5, first pass)

- Launch: the moth bursts out of the orb's tank as projection code (glyphs: mostly 0/1, some elements and metals, signal teal). The bits arc up to where he left off, and he digitizes there in the projection's 3 px scanlines, rows in a scattered order with a faint teal line on the rows being written. He takes the stick once he's whole (about 1 s).
- Disengage: he bursts where he was flying, the bits arc down into the orb, and he digitizes back in the tank.
- No jump: the site's sky now stays where play was left (the camera only pulls back to the site height) instead of swinging back to the start constellation. A fresh load still opens on Triangulum.
- The shell: launching fades it out while it zooms to 104% (you push through the UI into the sky). Disengage brings it back settling from 104% to 100%.
- Calm (reduced motion): no bits and no zoom. The moth fades out and in.
- Checked in headless Chrome, with the page clock slowed to catch the beam mid-flight, in both directions. No page errors; tsc and lint pass.

## 2026-11-27 — Sound system with stand-in sounds (owner's backlog todo 6)

- `shared/lib/sound.ts` is the engine: Web Audio, waking on the first click or key, a quiet master volume, at most 24 tones at once, and a per-cue minimum gap.
- `shared/lib/cues.ts` is the one registry of every sound by moment. For now each cue is built from three stand-in voices (blip, chime, whoosh) until the owner picks the notes and tunes. Callers only ever call `playCue(id)`.
- Wired so far:
  - Fireworks: launch and pop, pitched by the star's colour on a pentatonic scale.
  - The constellation chain firing.
  - Silk: knot, latch, miss, recall. Slingshot and slams.
  - C.O.R speaking, in the game and on the site.
  - The scanner: ping per ring (quicker and higher closer in), scan start, logged.
  - Nearby, the Index opening and closing, and C.O.R's menu opening and picking.
  - The launch and disengage beam.
  - Orb presses and section changes.
- Mute / Sound is a new item in C.O.R's menu on the site and in the game, remembered across visits (`star-survey-muted`). The game menu now has five items and they still fit.
- Not yet: thruster and rush wind, the field-note chime, the ambience, and the P3 rows. These wait for the owner's sound decisions.
- Checked in headless Chrome through a dev-only cue log (`window.__cues`): each wired moment fires its cue, and mute saves. No page errors; tsc, lint and build pass.

## 2026-11-27 — The survey's song (Chopin, Étude Op. 25 No. 5)

- Owner's design: no space or ambient sounds, only notes and game indicators. Every unlock plays the next stretch of the étude, in the player's own order. Once the Index is complete, C.O.R plays the whole piece with a full firework display.
- `src/scripts/generate_song.mjs` reads the Chopin Institute's encoding of the first edition (`src/data/chopin-op25-no5.krn`, CC BY 4.0) and writes the melody to `game/song/etude.ts`: 341 notes over 415 beats.
  - A and A′ use the right hand's top note per beat.
  - B uses the left hand's tenor voice, an octave up.
- `game/song/song.ts` shares out the beats: 1 per star firework, 3 per sight scanned, and an even split of the rest per constellation charted (exactly 14 each). The 186 unlocks tile the piece in any order (checked with a shuffled order).
  - Notes are queued at ♩=184, so a chain plays in tempo, faster when backed up.
  - A constellation's stretch waits for its last firework.
- The unlock order is saved in the survey log (`song`). Unlocks from before the song existed are filled in silently, by date.
- Finale:
  - It fires once (`finaleAt`) when every constellation, star and sight is logged.
  - The camera frames the whole field.
  - Each unlock's firework goes off when its stretch comes round: stars ×2.5, sights ×3, a constellation ×5 over its centre.
  - Disengaging cuts it off. Dev: `window.__finale()`.
- Removed: the firework and chart cues (the song plays those now) and the whoosh voice. The beam, recall, slingshot and Nearby are now digital blips.
- Still to do: a credit line for the encoding on the site, the real note voice (it's a stand-in music box), and C.O.R's finale lines (to the sheet).
- Checked in headless Chrome:
  - Seeding: Triangulum's stars, then Triangulum.
  - An M33 scan added `o:M33` and played its 3 notes.
  - The finale played notes and fireworks and stopped on disengage. No page errors.
  - tsc, lint and build pass.

## Finale camera: a ride, not a zoom-out (2026-11-27)

- Owner: "instead of zooming out for the finale, it should flow like a rollercoaster, so we zoom around celestial object to object".
- `game/fx/finaleRide.ts`: every unlock is a stop held for its stretch of the song. The camera looks at a time-blurred average of the stops around now (0.9 s blur). It zooms out by how spread out those stops are, so it drifts through a constellation and pulls out mid-flight on long jumps.
- Frames: a star at 1.4× the play view, a sight at 2× (or its size), a constellation framed whole. It starts from where the camera was and rises to the whole field for the last chord.
- Finale fireworks sized for the closer view: stars 1.3×, sights 1.8×, constellations 3×.
- Checked in headless Chrome with a full song order: the camera goes And → Peg → (out) Pleiades → Psc → Cet → Heart, between 6 and 1.6 px per unit. No page errors.
- 2026-11-28, owner: "still zooms out doing finale". The zoom-out by stop spread was the problem: inside a constellation the camera sat 4–15× wider than play. Now the camera holds each stop's own framing (0.45 s blur); only fast swings (over 25 units/s) pull out, by at most 2.2×. Constellation frames are capped at 2.5× the play view. Measured about 10 px per unit (play is 24), dipping to about 6 on the longest jumps.
- 2026-11-28, owner (screenshot: `__finale()` on a fresh log zoomed all the way out). With nothing unlocked the ride had no stops, so it went straight to the end view (the whole field). The finale now plays the player's song order and then every object not in it yet (each constellation's stars and chart, then the sights), so the ride always visits everything. Checked on an empty log: And → Peg → Psc at about 10 px per unit, fireworks on screen, no page errors.
- 2026-11-28, owner: "cor should be muted during the finale". While the finale plays, C.O.R says nothing: her queue is hushed, no `cor.say`. Her scanner stands down too: no target, no pings, no scan or log sounds. It picks up again when the finale ends or play stops.
- Owner also reported the stars and their nodes coming apart during the finale. Not reproduced in headless Chrome: a full 140 s finale and a hot reload mid-play both stayed aligned, with no duplicate game loop. Asked the owner to check for a lost WebGL context on the suns canvas.
- 2026-11-30, owner: "let's try and get it going with just the piano, i wanna ride the tram, and see if it needs it and where". The finale now plays Edward Neeman's recording (Musopen, public domain; `public/audio/etude-neeman.mp3`, 128 kbps, 3.6 MB) instead of the music-box melody. Every stretch is timed from the beat map (`song/recording.ts`, made by `src/scripts/song_recording.mjs` from the song workspace's `tools/align.py`), so the ride follows his tempo: about ♩154 in A, ♩102 in B, and a held last chord. The finale fetches the recording the first time it runs and its clock holds at 0 until it's decoded. If the recording can't load, the melody plays on the music box at the recording's tempo. Leaving the finale cuts it. Checked in headless Chrome: the recording loads and starts after the lead-in, the ride runs at about 10 px per unit, no page errors. Unlocks during play still use the music box at ♩184.
- 2026-11-30, owner: "create the coda prototype" (Alchemy Finale: next step). `game/finale/coda.ts`, run from the console with `__coda()` in play. Triangulum on bars 130–138 of the recording (3:05–3:44). The red string is the rail: it comes in from outside the first star, runs through the three stars and ends at the middle. C.O.R and the moth lead: they sway apart and back once a bar on the rail (3/4). At each star they waltz round it in mirrored unison and meet on it as its note lands (bar 130, bar 134, bar 138's fff chord), and its firework goes up then. The score's other notes (both hands, `SCORE` in `song/recording.ts`) go up as smaller fireworks behind them. The rolled run is a spiral they climb, a burst per note, and its top note fires all three stars plus the middle. Through the ring they circle and the camera pulls back. The camera looks 0.6 s ahead of them. The rail shimmers with the song's loudness (an analyser on the song bus, `songLevel()`). The coda's fireworks don't persist in the player's art. Checked in headless Chrome: 3 star notes, 28 bursts (16 in the run), no page errors, art unchanged. Note: the full finale's fireworks are still kept in the player's art (`finaleFirework` uses the persistent tuning).
- 2026-11-30, owner (rode the coda): "kinda janky, but fun… not to have the moth/cor wait for the notes, but to kinda zoom ahead, lay the eggs/bombs then the firework plays the note. the red string is looking good, just doesn't have to play/trigger off the moth, but the firework/notes." Now C.O.R and the moth fly the rail without stopping, 1.2 s ahead of the music. They loop round each star in mirrored unison as they pass it and drop an egg wherever a note will sound: on the star for its note, behind them on the rail for the rest, up the spiral for the run. Each egg glows, pulses quicker as its note nears, and hatches into its firework on the note. The string follows the music: lit as far as the notes have reached, plucked by each firework where it goes up, only a faint shimmer from the loudness. Fireworks are smaller (a star's note 1.1×, a score note 0.25×, the top 1.6× on the stars and 2.2× in the middle). The camera frames between the leaders and the fireworks. Checked headless: 32 eggs (3 stars, 28 notes, the top), no page errors, art unchanged.
- 2026-11-30, owner's screen recording of the coda. Huge cyan arcs over the run and the ring were the moth's wake: the spiral was wide and fast (top speed about 27 units/s against his boost's 16). Now the run climbs one even turn and the ring drifts to a stop as they draw in: about 9 units/s in the run, about 4 in the ring (the rail stays quick, about 23: their run ahead). Also seen: the whole view sat bottom-right by the orb even before the coda (DevTools responsive mode, so possibly the window size; not yet checked), and bars 134–137 look empty because our score holds the trills as plain notes, so few eggs are laid there.
- 2026-11-30, owner: "it's off center because of the responsive mode… lets stick with using the recording, so they match for the trills."
  - Trills: bars 134–137 now go by the recording, not the score. The song workspace's new `tools/onsets.py` finds every note attack in it (`ONSETS` in `song/recording.ts`). There's an egg on every chord heard there (12, sized by how hard it's struck). While the trill sounds (until bar 137's chord, 198.5 s), a shimmer of small eggs goes up 8 a second, the moth and C.O.R laying them by turns. The trill's own notes can't be told apart in the recording: they blur under the pedal, and the fast "dots" on the spectrogram are the two notes beating (15 Hz, 25 Hz). So the shimmer keeps a steady rate. 64 eggs in all, up from 32.
  - Off-centre: the overlay canvases (strings, silk, the moth, the HUD) were sized only when the window's size changed, but drawn at the current pixel ratio every frame. When the ratio changed on its own (DevTools' device mode, browser zoom, dragging the window to another monitor), the game drew scaled out from the top-left corner, toward the bottom-right. Now each frame re-fits them when the ratio changes. The art layer and the flames already did. Checked headless: switching 1× → 1.5× at the same window size re-fits the canvases (1440 → 2160 px) and the view stays put.
- 2026-11-30, owner: "the biggest issue now is the speed of the moth and bfly… they seem to have to wait or slow down for notes." The leaders were tied to the music's place on the string, so their speed was the string's length between two stars over the time between their notes. Triangulum is small and the gaps are long, so they crept between stars and whipped round the loops. Now they fly their own way at one steady speed (`CRUISE`, 10 units/s; the moth cruises at 8, boosts to 16):
  - Between two stars they waltz: an arc a bar, the moth to one side and C.O.R the other, crossing back through each other on each bar line and meeting on each star 1.2 s before its note. The arcs' height is fitted so the way takes exactly the music between the notes. A gap too long for that is flown straight and faster (this will matter for the full tour's jumps).
  - The run is three more swings from the last star to the middle, meeting there on the top note. The ring spirals out from the middle, easing to a drift. The waltz runs along the straight line between stars (the two mirror exactly; along a bend one would race), so it strays a little from the string.
  - Measured at the game's scale: 10.0 units/s for both through the waltz and the run, then easing off through the ring. Checked headless on the dev server: 64 eggs, no page errors, art unchanged.
- Tour route (owner asked for one): a clockwise loop, A Cas → And → Peg, B Aqr → PsA → Gru → Phe → Scl → Cet, A′ Psc → Ari → Per, coda Tri. It's much more even than the design page's order. But at the game's scale (6 units a degree) it needs about 34 units/s through A and B and 40–50 in A′, two to three times the moth's boost. So the full tour can't fly every star at the moth's pace: it needs faster legs, cuts, or skipping parts of each constellation. Not decided.
- 2026-12-01, owner: "speed up the moth and bfly by half a second ahead of the music. need a slightly bigger view, to see the fireworks behind and more of the scene. also let's remove most of the ui (cept the disengage) when the finale is playing."
  - The leaders fly 1.7 s ahead of the music (was 1.2), so eggs wait a little longer. The coda's camera frames 1.35× wider (`VIEW` in coda.ts).
  - While the finale or the coda plays, the UI stands back except Disengage: a `showtime` flag in the survey store, set by SkyPlay. The orb fades out (and goes inert). The HUD drops C.O.R's bubble, the Index and the dev controls. The canvas stops drawing the guides, the scanner and nearby rings, the slingshot, tie progress and LOGGED stamps. It all comes back when the show ends or you disengage. Checked headless on the dev server: the flag goes on and off with the coda, the orb fades out and back, no page errors.
- 2026-12-01, owner: "work on the path for when they touch the stars (and also it makes the hit sound when they touch the node)… one could fly behind the star while one flies through it and they spin around the node 1-3 times passing each other… then spin off towards the string… a few types of these animations throughout the tour… build them to fit the timing better rather than trying to make them cool first."
  - The finale's moves are their own module, `game/finale/moves.ts`, for the tour to reuse. Every move is a pair mirrored about its own axis, so the two always fly the same speed. Each has one knob that absorbs the timing:
    - travel: waltz arcs, one a bar (knob: the arcs' height);
    - spin: round a star, counter-rotating so they pass each other every half turn, ending side by side heading on (knob: 1–3 turns; a single turn can tighten to half its radius);
    - orbit: a free spin for the ring.
  - Moves hand over with a 0.25 s blend, so there are no corners. A spin starts at whichever angle and direction carries on best from the way they came in.
  - The coda is now planned with it. At each star, a spin with as many turns as leave the next travel room to fly at cruise (this time: 1 tight, 1, 3 over the fff chord). Then travel to the next star, or swings into the middle for the run, and the ring.
  - Measured: 10 units/s, between about 7 and 12.6 through the hand-overs. Checked headless: 64 eggs, no page errors, art unchanged.
  - The star bump's sound no longer plays during the finale or the coda (the moth flies through stars on purpose there). Not tried by ear.
  - Not done yet: drawing the one "behind" under the star (top-down, it has to be faked with draw order).
- 2026-12-01, owner: "speed up the moth and cor another half second. and then add the partner behind." The leaders fly 2.2 s ahead of the music. During the show C.O.R is drawn on the lower game canvas, under the stars' flames, so she passes behind each star while the moth flies through it. Not yet seen on screen (the owner is testing).
- 2026-12-01, owner: "put cor's layer in between the star and the firework (when she does the walk behind the star) and then go ahead and try to map the full tour… we run through the tour a few times polishing the animations, effects, and timings."
  - C.O.R drops under the stars' flames (over the fireworks) only while she's passing a star; the rest of the time she's on top as usual.
  - The full tour, `game/finale/tour.ts`, run from the console with `__tour()` in play. The whole recording, one constellation a scene, cutting between them:
    - A: Cas → And → Peg; B: Aqr → PsA → Gru → Phe → Scl → Cet; A′: Psc → Ari → Per; then the coda (Tri).
    - Each part's time is shared among its constellations by size, snapped to bar lines.
    - A scene enters from the side nearest the last one and takes the run of stars it has time for at 14 units/s, in line order: 2 to 5 stars a scene.
    - Each star gets a spin on a beat. A star only snaps to a beat that leaves the way in enough time; B ends on held notes where one beat lasts about 2 s.
    - Eggs come from every score note in the scene, laid by the leaders as in the coda.
  - SkyPlay runs a list of scenes (the coda is a one-scene list). At each cut the camera jumps and the trails reset.
  - The coda shares the star planner (`planStars` in moves.ts); its flight is unchanged.
  - Checked by script on the real sky: every star spins, and speeds stay at 9.6–17.7 units/s (cruise 14 plus the hand-over blends).
  - Rode headless start to finish: 13 scenes in order, no page errors, art unchanged.
  - Seen on the ride, not fixed yet: the fireworks behind often sit at the screen's edge (at 14 units/s, 2.2 s ahead is about a screen apart), and the string's pluck ripples read as red zigzags.

## Opening: SKIP › before the sky loads (2026-12-01)

- Bug: SKIP › clicked before the sky had mounted left space black for good. `spaceOn()` looked up `#space-cover` by id, found nothing, and the cover mounted later and stayed.
- Fix: the Scene now owns its cover and calls `coverOff()` once the Opening has docked and the sky has drawn, in either order. An early skip turns the site on at once and the sky flickers on when it's ready (about 4 s in a headless check).

## Finale tour as one path (2026-12-01)

- Owner: "make the tour one path. so it doesn't have to jump around… hit every constellation, with nodes still having notes just they dont have to be in unlock order… the string could route between nodes, and cor and the moth can fly out and lay the eggs."
- `finale/tour.ts` now builds one scene from 0 s to the coda (183.3 s), and the coda follows on without a cut (`CodaScene.follows`; SkyPlay only cuts to a scene that doesn't follow).
- The string threads each constellation along its own lines, from the star nearest where it comes in to the star nearest the next constellation. It runs straight from star to star, under the pair's waltz.
- Each part of the song starts on its first star: A at 0 s, B (Aqr) on beat 133, A′ (Psc) on beat 292.
- The geometry sets the pace. The bare distances need about 15 u/s through A and 14 through A′, and about 12 through B, so each part flies at its own steady pace: at least 10 (`CRUISE_MIN`), at most 18 (`CRUISE_MAX`). Where a part has more stars than fit, the string leaves out the ones that save the least way, keeping one per constellation. The result is 27 stars with notes and spins, and about 920 eggs.
- moves.ts `planStars` now skips a spin when the spin, or the travel after it, would be shorter than two hand-over blends (0.5 s). Very short legs made C.O.R and the moth jerk up to 36 u/s.
- Checks: the path harness gives 9–22.6 u/s (short blend bumps at hand-overs) and no camera jumps, the coda hand-over included. The headless ride on :3000 went through to the end with no errors and the art unchanged.
- Still open: the plucks' zigzags (seen again in the coda), and fireworks at the top edge when the leaders run far ahead.

## Show camera on the notes (2026-12-01)

- Owner: "change that to the note that is just about to be played, or I guess the egg/node". The camera used to aim 55% of the way from the music's place on the string to the leaders.
- `coda.ts` `nextNotes` now aims at the eggs hatching up to 2 s from now:
  - Sooner eggs pull harder, falling off over 1 s and reaching nothing at 2 s.
  - Star eggs pull double.
  - A hatched egg lets go over 0.5 s, so the camera stays on the burst.
  - The music's place on the string pulls with weight 2 to steady it.
  - Each egg's pull eases in and out. An egg dropping out the moment it hatched jolted the camera to 85 u/s.
- Path harness (camera eased as SkyPlay does): camera speed is 20.5 u/s at the 99th percentile and 30.6 at most. The leaders sit a median 0.41 of the way to the screen edge, 0.72 at the 90th percentile, and are never off screen.
- The LOOK settings are at the top of `nextNotes`.

## Show: slower, still string, no knots (2026-12-01)

- Owner: "take off the string music fhz, it's too much noise… slow the tour/song down by like 15-20%… to a waltz… take off the string knots".
- Tempo:
  - `song_recording.mjs` also writes `public/audio/etude-neeman-show.mp3`: the recording at 0.83× (`SHOW_TEMPO`, about 17% slower), pitch kept, made with ffmpeg's rubberband (percussive detector, long window).
  - `RECORDING.show` holds its URL and tempo. The show's clock (`excerptTime`) runs at that tempo, so everything the show times stays in the original recording's seconds and nothing was re-timed.
  - SkyPlay's show substeps advance the recording by `FIXED_DT × SHOW_TEMPO`.
  - In real time the pair now fly at most about 15 u/s (18 in recording time). The tour runs about 3:41 and the whole show about 4:30.
  - Checked headless: the clock advances 0.826 recording s per real s, the show copy loads (200), no errors.
  - The old persistent finale still plays the original speed.
- String: the show's rail is now a still line. The loudness shimmer and the plucks' ripples are gone; it still lights as the notes reach it and flares on each burst.
- Knots: during the show the constellation strings are drawn without their knots (`RenderScene.knots`). Normal play keeps them.

## No knots on the strings (2026-12-02)

- Owner: "take off all the knots". The constellation strings (red string of fate) are drawn plain everywhere: in play, on the site and in the show. The show-only `RenderScene.knots` flag is gone.
- Kept: the silk's tie markers while tying (the two small loops where the butterfly has knotted a star), since they're the game's feedback.
- Now unused: `fx/fateKnots.ts`'s `pickKnot`, `src/data/fate_knots.json` and `src/scripts/tie_knots.mjs`. `drawFateString` still takes a knot. Not deleted yet.

## String lit to the pair (2026-12-02)

- Owner: "have the red line keep up with the moth/cor rather than the notes".
- `coda.ts` `leadersS`: the string is lit up to the point on it nearest the middle of C.O.R and the moth. The search only looks within 60 u (`FIND`) of where the music says they are (AHEAD of it), so a far stretch of string passing close can't catch it.
- SkyPlay also draws a following scene's string once they're on it, so the coda's string lights as they reach it, before its music starts.
- Checked over the whole show: the tip is within 1.3 u of the pair's middle 95% of the time (3.9 u at most). No jumps; it runs back in one frame.

## Show camera on the string, zoomed in (2026-12-02)

- Owner: "can we have it follow the string instead? I also wanna zoom in slightly".
- `codaPose` now aims at the lit end of the string (`leadersS`), which is where C.O.R and the moth have got to. Aiming at the eggs (`nextNotes`/`LOOK`) is removed. After the coda's fff chord the camera still moves to its middle.
- `VIEW` went from 1.35 to 1.2 (about 11% closer).
- Path harness, in recording time:
  - camera speed is 17.8 u/s at the 99th percentile and 19.5 at most (31 before);
  - the pair sit a median 0.09 of the way to the screen edge, 0.44 at most;
  - bursts land a median 0.51 of the way out, 0.83 at the 90th percentile, and 0.2% off screen.

## Show opening and camera behind the pair (2026-12-02)

- Owner: "aim it a little behind them, toward the fireworks… The camera start centered and still. the duo take off with the red string, and start laying eggs. then the camera follows the notes timing along the string's path".
- `tour.ts` `showPose` (SkyPlay's show camera):
  - The camera looks at the string where C.O.R and the moth were 0.8 s ago (`CAM_LAG`), taken from the scene they were in then, so the coda's hand-over stays smooth.
  - At the opening the lag is AHEAD: the camera holds still where they take off until the first notes hatch. It then follows the notes along the string, closing in to `CAM_LAG` over 6 s (`CAM_CATCH`).
- The opening:
  - The tour scene now starts 3.7 s before the recording: a 1.5 s still hold (`HOLD`), then take-off AHEAD (2.2 s) before the music.
  - They come up to speed over 1.5 s (`RAMP`) and fly in at part A's pace (no more 10 → 17 jump at the first star). They lay the first notes' eggs in the air.
  - `startExcerpt` accepts a negative start; the recording comes in on its 0 s.
- Found in the browser: the camera is held inside the play field, and the take-off point lay past its north edge, so the camera never centred on them. `buildTour(sky, field)` now turns the take-off point in (15° steps) until it's 64 × 40 u (`OPEN_ROOM`) inside the field.
- Checked: in the harness the pair sit still at the camera's centre, ramp 0 → 17 u/s, and the camera starts moving as the first note hatches. After the opening, camera speed is at most 18.7 u/s, bursts land a median 0.32 of the way to the screen edge (0.2% off), and the pair are at most 0.68 of the way out. Headless screenshots of the opening on a temporary :3005 server match; no errors.

## Show camera just before the next note (2026-12-02)

- Owner asked whether the camera was on the string's tip and not "just before the next note", then: "yeah" to aiming it there.
- `CAM_LAG` went from 0.8 to 1.8 s: the camera is on the string where the pair were 1.8 s ago, just before where the next notes hatch (they hatch AHEAD = 2.2 s behind the pair).
- Path harness:
  - bursts land a median 0.09 of the way to the screen edge (0.20 at the 90th percentile);
  - the pair sit a median 0.48 of the way out, and past the edge 0.36% of the time (at most 1.03, on wide swings);
  - camera speed is at most 18.2 u/s.
- 2.0 s puts the pair at most 1.10 of the way out.

## Show camera on the notes, closer (2026-12-02)

- Owner: "zoom in more, follow the notes along the string, and not worry if we can't view the duo all the time… the fireworks to the music is the star of the show".
- `CAM_LAG` = AHEAD (2.2 s): the camera follows the string where the notes are going off. At the opening it holds still until the first notes hatch, then follows them (no catch-up any more).
- `VIEW` went from 1.2 to 1.0 (about 17% closer).
- Path harness:
  - bursts land a median 0.10 of the way to the screen edge (0.23 at the 90th percentile), none off screen;
  - C.O.R and the moth are out of frame 23% of the time, a median 0.67 of the way out;
  - camera speed is at most 18.2 u/s.
- At 0.9 the pair are out of frame 28% of the time, with the bursts no more central.
- Not checked in the browser this round.

## String runs ahead, fires first (2026-12-02)

- Owner: "turn up the speed of the red string, so its very ahead of the duo. Kinda like it fires off first. the duo follows and lays the eggs, then the first notes play and the camera follows".
- `coda.ts` `stringLead`: the string is lit to where C.O.R and the moth will be 3 s later (`STRING_LEAD`).
- Opening (`HOLD` 2 s):
  1. A second of stillness.
  2. The string fires 1 s before they take off, shooting out to its lead over 1.2 s (`STRING_FIRE`), at up to 84 u/s.
  3. The pair follow and lay the eggs.
  4. The notes start and the camera follows them along the string.
- Path harness:
  - the tip runs a median 40 u ahead of the pair in the tour;
  - it pauses at each star while the pair 3 s ahead spin round it;
  - it never jumps or runs back (one frame);
  - three single-frame flicks to about 150 u/s (about 2.5 u) in the coda's three-turn spins.

## Camera holds through spins (2026-12-02)

- Owner: "the camera does this little spin around stars… instead of spinning the camera during that lets just pause/hold the view until the spin is done".
- Cause: the camera followed the point on the string nearest the pair. During a spin they circle the star, so that point swung back and forth past it.
- `coda.ts` `cameraS`: while they're in a spin leg, the camera holds on that star's place on the string; otherwise it follows them as before. All 25 tour spins and 3 coda spins are matched to their star.
- Path harness over the show: the camera's backward running along the string fell from 123 u (823 frames) to 4 u. Two single-frame flicks remain in the coda (about 2.5 u each), smoothed by the camera's ease.

## Static at the end of the show (2026-12-02)

- Owner: "there is this sharp sound that triggers at the end of the finale, like static, right at the end, just before it goes back to the game".
- Cause: the rubberband-stretched show copy ended in about 40 ms of garbage (a sample-to-sample jump of 33, far past full scale). The original ends in silence.
- Fix in `song_recording.mjs`: the stretched copy is cut 0.25 s short of its end (`atrim`), and its last 0.5 s is faded out (silence after the final chord's ring).
- Regenerated the copy, now 270.9 s:
  - the last 2 s are silent;
  - across the whole file the peak is 0.50 and the biggest sample jump is 0.081;
  - the show still ends inside it (at 269.4 s);
  - the original mp3 and `recording.ts` are unchanged.

- **Sound wakes only on a real gesture** (2026-12-02): `shared/lib/sound.ts` creates/resumes the AudioContext only while `navigator.userActivation.isActive`, and also listens on `pointerup` and `click`. A browser-shortcut keydown or a touch's `pointerdown` isn't a gesture, so the context was made suspended ("The AudioContext was not allowed to start"), and on touch screens nothing it listened to ever counted. Checked in Chrome with the gesture-required autoplay policy: mouse click and touch tap both start it running, no warning.

## Perf plan, last items (2026-12-05)

- **Debris canvas sized to what it draws** (`shared/ui/effects/debris.ts`): it was a full-screen fixed canvas from the first crack on, and compositing it cost ~3.5 ms a frame even while still. Now it covers the open cracks' hosts and the falling code (12 px of room, snapped to a 64 px grid so falling code reallocates it a few times, not every frame), drawn in viewport px through a translated transform, and `display: none` when nothing is cracked or falling. Checked headless on a prod build: a rail crack opened a 128×128 canvas that grew to 128×448 as its code fell, back to 128×128, then hidden on repair; the bits were drawn inside it ~120 px under the rail.
- **Lighter first load**:
  - Constellation names are drawn once to a canvas in the page's own Rajdhani 700 and shown on a plane (`ConstellationZones.tsx` `ZoneLabel`). drei's `Text` brought troika (248 KB, 85 KB gzipped) and its own font file; both are gone (`public/fonts/` removed). Checked: the labels render in place.
  - The background catalogue is packed binary (`public/data/sky_stars.bin`, planar Int16/Int16/Uint8/Uint8 columns, `fetchSkyStars` in `SkyStars.tsx`): 215 KB raw / ~131 KB gzipped, was 657 KB JSON / 215 KB gzipped and ~14 ms to parse. Value for value identical to the old JSON (35,820 stars, 0 mismatches).
  - Not done: the Opening's own deadline (R7). The owner is redesigning the loading screen.
- **Milky Way haze**: already baked to a texture; measured ~0 ms (results-site-remains). Nothing left to do there.
- **Firework sprites at 1×**: tried and reverted. In a four-run A/B of the show (1.5× / 1× alternating, prod build, Intel UHD) 1× was no faster (the show's fps varies far more by moment than by sprite size), so the sharper 1.5× stays.
- **C.O.R**: on a selected entry she sits beside its left edge, level with its first line (`"side"` perch), instead of on its top edge, where she looked to be on the entry above. The site landing lines marked Done in the sheet (Work, Skills, Projects, Open Source, Play) are in; each section's line is said the first time she lands there in a visit, since a tap of ? now calls her on every entry.

## C.O.R's arc (2026-12-06, bd6e3db)

Owner's mock-up: the orb's ? grows into a band up the ring's upper left (9 o'clock to about 11, 30 px out, 24 px wide), a button and a slider in one. Button 2 stays gone.
- Click: site = she comes over (tour: NEXT); game = disengage, except while her finale offer is up (then it takes it). Owner dropped double-click for hints: the slider does that job.
- Slide: a step per 12° round the orb, the grip turns up to 16° and springs back. Site: up/down the section's entries (wrapping), she follows on release. Game: Nearby, stepping through unlogged things in reach, nearest first; the picked one gets corner brackets (off screen: a bigger edge arrow).
- Hold (350 ms, still): her menu, rising from the press point. Keys on the ?: Enter/Space click, ↑/↓ slide, hold Enter/Space or the menu key opens the menu.
- Asking her moved to Hint in her menu (OrbPress "ask") and C.
- Phones: the band ends at 314° (334° elsewhere): in list sections the content frame reaches down past the orb's top and covered the band's upper quarter.
- Her menu (owner, same day, "under and wide"): rows of plates running left from the ?, the first row level with it and the rest below, first item nearest the ?; rows wrap at 290 px or the screen's left edge (phones: 3 rows). Slide-to-pick hit-tests the plates themselves, so a hold anywhere on the arc can slide onto any plate. Keys in the menu: ←/↓ next, →/↑ back.
- Owner's correction: in the game a click of the arc means "disengage" from the tying, not the game: it recalls the silk (as R / Recall); her finale offer still takes priority. Leaving the game (Esc, Disengage) now recalls the silk too: before, a sling or a tie under way stayed anchored and the silk trailed from the stars to the tank on the site.

## Sounds cut to the song (2026-12-06)
Owner: "take off all the sounds except unlocks and the finale". Every cue in `shared/lib/cues.ts` is off (`CUES_ON` is empty; `playCue` returns early): silk, slam, C.O.R talking, scanner, Nearby, Index/menu, beam, site UI. Still sounding: the étude stretches on unlocks (star fireworks, constellations charted, sights scanned) and the finale, both through `game/song/song.ts`. A star scanned into the Index (scan.logged) was a cue, so it's quiet now. To bring one back, add its id to `CUES_ON`.
- Constellation charted (2026-12-07, owner): one note, not a jingle ("bing-bing-bing--bing" for Triangulum): a beat's rest after its stars' pops, then the next melody note, ringing 2 beats. It used to play 14 beats. The unlocks now play 246 of the étude's 415 beats, so the piece isn't finished when the Index is; the finale still plays the whole recording.
- Unlock notes off the étude (2026-12-07, owner): "the only stars that NEED to have a chopin note are the ones on the final tour" (the finale plays the recording). A constellation's chain now plays a phrase sized to its stars (bars of three from the end back: B F#-B-D#, Am, C, Em, repeating), then its charting plays E after a beat's rest, ringing 2 beats. Sights: E-G-B. `song/etude.ts` (the melody) isn't used any more; kept with its generator in case.
- Unlock notes softer (2026-12-07, owner: "very sharp"): `playNote` now shapes the piano sample darker (low-pass 1.5 kHz, was 2.8), eases the hammer in over 25 ms, lets it ring (damper 0.45 s, was 0.08), plays a little quieter (0.15, was 0.22), and sends it to a space: an echo every 0.34 s that darkens as it fades, and a 2.4 s hall. Tunings in `NOTE` / `ECHO_*` / `HALL_*` at the top of sound.ts. The finale's recording stays dry.
- Finale tour (2026-12-07, owner): the finished constellations' red strings dim to 15% while the tour plays (time constant 0.6 s) and fade back after; the tour's own strings (drawRail) stay full. `STRINGS_ON_SHOW` / `STRINGS_FADE` in SkyPlay; `RenderScene.strings`.
- 2026-12-08: the unlock notes are quieter and softer (owner: "lower the volume, and touch softer"): gain 0.15 → 0.085 (about −5 dB, the echo with it), low-pass 1500 → 1100 Hz, the hammer 25 → 45 ms. The finale's recording is untouched.
- 2026-12-08: the scanner's ping is music notes, not rings (owner: "music notes, 1-2 at a time, light, like they are popping out from the center"): a single or beamed eighth note pops out of the target's centre (a small overshoot), drifts up and out with a sway and fades over 1.4 s; one every 1.8 s far off, every 0.7 s close (so at most two out). Same teal, fainter far, brighter close. Calm: one still note. The scan beam, its arc and the logged ring are unchanged (`fx/scanPing.ts`).
- 2026-12-08: surveying a star now sounds too (owner: "add the unlock sound to surveying star nodes"): a new song key `s:<gameId>`, once per star, plays that star's own note from its constellation's phrase (the one it played when its firework went off). Sights keep E-G-B.
- 2026-12-08: a music note now and then in C.O.R's fire trail (owner): every 3–7 s (at random) one warm note pops out of her among the embers, rises and sways, and fades over 1.8 s; none in calm. The note glyph is shared with the scanner's ping (`fx/noteGlyph.ts`).
- 2026-12-08: the new-story script is in the game (owner: the game is a learning tool; C.O.R the guide, the owner her creator, the player her student). From the sheet's "New-story draft" column where it has text, otherwise "Your line": the first-flight tour (now with its approach, after-the-chart, scan and last-word lines), the one-time tutorial lines (one table, `TUTORIAL` in scripted.ts, shared with the tour), session start, reactions, chatter, directions, asking, the star scan prefix, the finale offer, and the slam lines (two sets: 16+ speed gets the big-hit pair). Menu: "Skip lesson", Index · "What we've learned". Field notes: C.A.L.E.B's three study and progress notes (3, 7, 13 constellations), no poem yet. The site's tour, landings and Play copy are not changed yet.
- 2026-12-09: the new-story script on the site too (owner: "apply them too"): the tour (welcome as her guide, the creator's links, the projects, the mission as "your first lesson"; the orb's two plates split the draft at "project myself right here!"), the landings for Work, Projects and Play, the Play section (title "Lesson: The Autumn Sky", readout "LESSON · Autumn Sky", the screen-reader description) and this site's project blurb. Left: the LAUNCH button's label still says ship (not in the sheet).
- 2026-12-09: the launch button says PLAY (owner), was LAUNCH SHIP.
- 2026-12-09: the guide is C.O.R (Celestial Operations Research), no longer C.O-R.I / Cori (owner: no real person's name, not even half). Renamed everywhere in the repo: her lines, labels, docs, code (`game/cor/`, `home/cor/`, `CorBubble`, `CorMenu`, `corMenu`), and the localStorage keys (`cor-tour`, `cor-memory`), so a returning visitor sees the tour again. Her hello drops "call me Cori".
- 2026-12-09: the finale has a lead-in and jumps (owner). Taken up, C.O.R says "I have something to show you, follow my lead." (owner's line; sheet C.O.R · Game row 86); 2.6 s later she and the moth burst into bits (the beam's new "gone"), the show starts and they build again at its start ("in": the bits come in from round the landing). They wait there side by side, 1.5 units either side of the string (OPEN_SIDE), and close in as they take off; they used to start stacked on one point. At its end they jump the same way back to where the moth was when it started, the camera cut there. C.O.R gets the beam too (her own corBeam).
- 2026-12-09: C.O.R's button shows a butterfly in profile (home/base/CorIcon.tsx, drawn here, currentColor) in place of the ? (owner; their reference was a stock image, so not traced). Two Done lines still say "?": the finale offer ("Tap ? to hear it!") and the first lesson's end ("hold ? to find it"), left for the owner.
- 2026-12-09: the finale's exchanges (owner's words, FINALE_TALK in cor/scripted.ts): as they build at its start, C.O.R "Ok, let's begin!" then C.A.L.E.B "Yeah.. ok, I'll do my best."; back where they were after it, C.O.R "Wasn't that fun! Thank you so much for helping me pull it off!" then C.A.L.E.B "Yeah, it was fun... thank you..". The moth speaks for the first time: a line can be his (`who: "moth"`), in her bubble anchored on him, eyebrow C.A.L.E.B, signal teal. The opening hold is 3.8 s (was 2) so the exchange fits before the music; the bubble now shows in the finale, and she goes quiet when the music starts (scripted-only before: no remarks, no scanning, other queued lines dropped).
- 2026-12-09: the Opening's bumper is the Alchemy mark's transition bumper (owner), replacing the transmitter's spinning parts (rings, gear, triangle, square). Ported from the design workspace's bumper-study.html (Transition bumper) to home/opening/Bumper.tsx, in the site palette: signal, gold, ember (owner picked ember over flame for the third tone). The orb is kept as it is: the bumper's eye opens on it (its opening is the orb's clip, `--orb-reveal`), sized so the orb's ring meets the lids. The Opening docks once the bumper has played (about 8.8 s) and the site is ready, then 0.7 s. Skip/Esc still dock at once; calm: no bumper. Its liquid is an SVG filter redrawn each frame while the site loads: watch the load on slow machines.
- 2026-12-09: the Opening, in order (owner's screencast: an artifact at the start, C.O.R in halfway, laggy): the bumper's markup is hidden until its first frame (its markup is its last pose, which flashed before the script ran); its clock moves only on drawn frames, at most 1/30 s each, so a busy page (the sky loading) slows it instead of skipping steps; the moth isn't drawn on the site until the orb has docked and settled (1.05 s after the dock; new `settled` in the Opening store), then beams into his tank (fx/beam "in"); C.O.R arrives 0.45 s after him, beamed in just off the orb's upper left, and starts the tour once she's whole. Before, the moth showed in the eye before the orb and trailed the orb as it docked, and she sparked out of the orb mid-move.
- 2026-12-09: the bumper without the liquid (owner: "try no liquid, just shape/timing"): plain 2.5 lines in signal, soft blur glows on its circles (the study's liquid-off look). Measured: the liquid's SVG filter cost ~35 ms a frame at 556 px vs ~17 ms (refresh-bound) without. The page's own loading still freezes the main thread ~3.5 s in all on the dev server (6 freezes over 50 ms, worst 1.75 s), which stops any main-thread animation; a Web Worker on an OffscreenCanvas would keep the bumper moving through them.
- 2026-12-09: C.O.R's button and arc are back in the bumper's ending (owner): they were hidden for the whole transmitter. Now, 0.6 s into the eye's opening (new `orbOpen` in the Opening store), the orb's own button pops in and its arc's edge draws up from it (0.8 s, WAAPI on pathLength 1), as in the study; then the orb docks with them. Calm: shown from the start.
- 2026-12-09: The bumper's start no longer sticks (owner: "a hard stuck, then loads well"). The sky's five bakes (Milky Way, cirrus, nebulae, DSOs) waited on the driver for their shaders, about 2.6 s of main thread at load. They now compile in parallel first (`render/bake.ts`, three's compileAsync, compiled for their render target) and SkyPlay counts the sky ready only once they have drawn. The faint stars and the cirrus grain are built with less work, with identical output (checked against the old code). Dev server, headless on the UHD: the longest freeze at load went from ~2.9 s to ~0.8 s.
- 2026-12-09: C.O.R's game menu merges two pairs (owner). Hint now also rings what's around (was Nearby). Mute now also hushes her: one toggle sets both, and its label shows Sound when both are on. The menu goes from 7 items to 5 (plus Finale / Skip lesson when they apply). The arc's slide still steps through Nearby. Labels and tooltips are reused from the old items; they can be renamed in the Sheet.
- 2026-12-09: Recall is out of C.O.R's menu (owner): a click of her button already brings the silk back (R and right-click still do too).
- 2026-12-09: The game's dev HUD is trimmed (owner): no dev controls plate (zoom, zone lines, unlock/reset) and no keys hint. The nodes-scanned line moves to the bottom left, clear of the orb (dev builds only, as before). Next.js's dev badge is off (`devIndicators: false`; build errors still show).
- 2026-12-09: Site copy from the Sheet (owner, Content · Copy, Done rows). About is reworded around 15 years of professional kitchens. Work: new intro, readout "CAREER · Teaching & Kitchens", L&L title "Expediter" with a present-tense body. Skills are regrouped (Languages & Data, Back-End & ML, Front-End, Tools), adding Next.js, Three.js, Zustand, Ollama. Projects: Alchemy Lab and PinCrawl ("Prototyped with Alchemy Lab.") replace IsItWalkTime and Star-Survey. Open Source: new intro (fixes, accessibility, docs), CiviForm body describes the two fixes, and Scrapy has its body.
- 2026-12-09: The Play title is "Interactive Learning Prototype:" (owner, Sheet), so it no longer repeats the readout line "LESSON · Autumn Sky".
- 2026-12-09: Play's title and readout line swap places (owner): the small line reads "Interactive Learning Prototype:" and the title "LESSON · Autumn Sky".
- 2026-12-09: The owner's answers, first batch.
  - **Credits:** a Credits tab in the Index (always shown, last), `game/index/credits.ts`: Neeman's recording (public domain), the Chopin Institute encoding (CC BY 4.0, beat map), Salamander piano (CC BY 3.0), HYG v4.1 (CC BY-SA 4.0), d3-celestial lines (BSD; identified by the file's format, to confirm). Index entries can carry links now.
  - **Mute:** `shared/ui/MuteToggle` (checkbox + crossed-out note) under the links plate on the site and under Disengage in the game; sound only.
  - **Wording:** the finale's menu label is "A Waltz back"; her two "?" lines say "butterfly icon"; touch-only players (no fine pointer) get orb wording for the controls, near, ask and ask-again lines (drafts, in the sheet).
  - **Copy:** Play's readout line loses its colon; the Columbia program link is on Teaching and Education.
- 2026-12-09: The ghost is out again (owner: "not liking the ghost effect", reverted in ce47e2a). The mute toggle is just its icon now (owner): a note, crossed out when muted, as a toggle button (aria-pressed), with no box or checkbox.
- 2026-12-09: Background stars in 8° tiles (owner: "go ahead"), each its own Points with a padded bounding sphere, so off-screen tiles are culled; one shared material. Gain is small: stars alone, 1080p on the UHD, 55–60 → 58–60 fps; whole site and play within run-to-run noise (±3 fps). The cloud grain item was already done (fcf7122, Dec 5).
- 2026-12-09: No C.A.L.E.B, and the moth never speaks (owner: "just take off cabel"). The finale keeps only C.O.R's two lines, `CorLine.who` is gone, and her bubble is always hers. The slam line loses the name: "Bonk! Haha, you okay?". The field notes stay as the moth's written notes.
- 2026-12-09: Codex's two startup fixes (its audit through 45d9310).
  - **No WebGL / a slow sky:** the Opening docks without waiting for the sky (`noSky` when WebGL can't start; otherwise at most 12 s after the bumper) and the page doesn't mount the Scene without WebGL. PLAY and the orb's launch wait for `skyReady`. The bake restores its render target and clears its pending count even if a render throws (try/finally).
  - **Hydration (#418) with reduced motion:** the Opening and OrbStick use the SSR-safe `useMedia` instead of framer's `useReducedMotion`. The Bumper doesn't start for its one hydration render when calm.
  - **Checked** on the production export served locally: reduced motion (no errors), WebGL off (docks at 10 s, PLAY disabled, no errors), and a normal load.
- 2026-12-10: Phone controls, from the owner's playtests (players struggled to turn, overshot; micro circles on the orb jolted forward instead of turning).
  - **Floating stick** (game only): its centre is where the thumb lands, full tilt 40 px from there, the centre trailing the thumb past that. The site's section aiming is unchanged.
  - **Tilt is the speed asked for:** from a crawl (10%) just past the dead zone up to full speed at 85% tilt. Flight steers the velocity toward it at 2× accel (`stickSteer`), so turns bend instead of fighting momentum. Over top speed the stick only turns; letting go glides as before. Keys are unchanged.
  - **Thruster:** only after the thumb has held at the stick's edge (95%) for 200 ms.
  - **Measured** (sim, at cruise): 90° turn within 10° in 0.19 s (keys 0.80 s), drift 0.8 vs 3.6 units. A 14 px thumb circle turns the stick full circle on a 390×844 touch emulation. The thruster dwell is not yet tested on a device.
- 2026-12-10: The stick uses the whole orb (owner): full tilt is the orb's radius of thumb travel (68 px on a 390 px phone, was 40), the stick's edge then meets the rim, and that is where the thruster fires (97% tilt, at once; the 200 ms hold is gone). Still floating from where the thumb lands; small circles still turn it full circle.
- 2026-12-10: The stick's speed-up is gentler (owner: "jumps gears too quickly"). Flight splits the stick's steering: along the stick it speeds up at `stickAccel` 0.5× accel (rest to cruise ~0.8 s, was ~0.16 s); across it (turning) and braking/reversing keep `stickSteer` 2×. Sim: 90° turn at cruise in 0.15 s.
- 2026-12-10: On the orb, lifting the thumb lets go (owner: "tap to latch, hold and spin around, then release and detach"). OrbStick sends a `lift` press when a steering drag ends; SkyPlay ends the stick's silk hold then, like the mouse's release: the slingshot if wound up, else the silk reels in. Ignored while the butterfly is still taking the silk out (that would drop it); a second tap still lets go. C.O.R's lines already say "let go to slingshot". Not tested in a browser (the silk state is only visible in dev).
- 2026-12-10: C.O.R no longer seems to scan twice (owner). Latching onto a charted, unlogged star completes the scan her scanner may have started on the way in: one readout, the LOGGED flash and sound, and its note unlocked (the latch path gave no note before). A star already in the survey log, this visit or an earlier one, is no longer read out on latch ("Scan complete, logging it!" was said again each visit); C / Hint still reads it.
- 2026-12-11: While tied to a star (silk anchored) the orb stick pushes like the keys (thrust scaled by tilt) instead of steering the velocity, so it no longer fights the silk and the star's pull round the swing (owner's playtests). Free flight keeps the velocity steering.
- 2026-12-11: **The touch layout** (owner, from the phone playtests: thumbs ran off the orb; latch on its own button). It applies in the game on touch-only screens (no fine pointer). Site and desktop are unchanged.
  - **Stick:** the right half of the screen is the stick (a portal over the canvas, under the HUD). It floats from where the thumb lands, with a faint ring there, and its reach is the orb's radius.
  - **The orb is the readout:** it takes no touches. Its stick mirrors the thumb, its rim lights (flame) while the thruster fires, and a gauge round it shows the thruster's energy (gold while free, faint when dry), fed from the game each frame (`orbInput.gauge`).
  - **Silk** (88 px, bottom left) is held like the mouse: press to latch, let go to slingshot (`silkDown` / `silkUp`). C.O.R's button sits above it: tap = the silk back or her finale offer, hold = her menu, which now runs right (`CorMenu side`). Her arc is hidden.
  - **Removed:** the orb's lift-to-let-go (2026-12-10). Touches on the sky no longer latch on touch-only screens.
  - **C.O.R's touch lines** name the layout: "Drag anywhere on the right to fly… hold Silk", "Hold Silk — I've got it.", "let go of Silk to slingshot". Drafts, on Review in the Sheet.
  - **Design handoff:** this departs from the orb-and-arc controller on touch screens. Reported here for the design workspace.
  - **Checked** on the dev server at 390×844 with a coarse pointer: dragging steers, a circle turns the moth, the rim fires the thruster (`data-boost`), Silk latches (follow → flying → anchored) and lets go, and C.O.R's menu opens to the right. No errors.
- 2026-12-11: The latch is fire and forget (owner): once sent, the butterfly carries the silk out and latches whether or not the press (Silk, mouse, Space) is still held. Letting go during fetch/flying used to drop it; C.O.R's tap still calls her back. After the latch, holding works as before (taut; let go to reel, swing or slingshot). The touch lines say "tap Silk" (drafts). The desktop lines still say "hold click or Space" (owner's Done copy, now loose: a click is enough). Not browser-tested: the dev server was down.
- 2026-12-12: White blotches in the sky on a phone (owner's screenshot, near Pegasus): the sky shaders squared signed values with `pow(x, 2.0)`, which GLSL leaves undefined for x < 0. Desktop GPUs give x²; some phone GPUs give NaN, which draws as solid white. Cirrus (MBM 53–55 and the plane terms, right at the game's start), the Milky Way, two DSO shaders and the nebula bake now use `sq(x) = x * x`: the same on desktop, defined everywhere. Checked: production build, every sky shader compiles, no console errors. Not checked on a phone.
- 2026-12-12: Letting go always slingshots (owner: "boost, let go, lose the knots"). Releasing a hold (Silk, the mouse, Space, the orb's second tap) while the silk is latched flings the moth along its heading, tier 0 at least (`slingBase`, +2 speed, top speed up to the thruster's, 2 s of free thrust), and the silk lets go. A constellation half tied starts over. Pressing (holdStart) still launches only when wound up round a charted star. Grace: a release within 0.35 s of the latch (`RELEASE_GRACE`) is the latching press ending, so no launch. Sim check: a release at 0.1 s keeps the tie; at 1 s it slingshots (7.7 → 9.7) and lets go.
- 2026-12-12 · Play page quick guide (owner: "build the guide"): the launch layout now has one Frame, "How to play", with the loop in four steps (Fly; Latch & wrap; On to the next; Let go → slingshot) and a "Stuck?" line, each with an original projected-style icon. Worded per device: touch (no fine pointer) or keys and mouse. A list on phones, four across from desktop (max 960). `home/base/HowToPlay.tsx`, `home/base/Layout.tsx`. Copy: drafts in the sheet, Content · Copy rows 67–80 (Review).
