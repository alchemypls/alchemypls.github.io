/**
 * The orb stick's line into the game (Responsive): the stick vector and the
 * button presses. OrbStick writes it; SkyPlay reads it every frame, like WASD.
 */
/**
 * button1: the stick · button2: recall (C.O.R's menu) · side: a click of
 * C.O.R's arc (the silk back, or take her finale offer) · ask: Hint (her
 * menu, C) · silkDown / silkUp: the touch layout's Silk button, held like the
 * mouse (press: latch; let go: the slingshot if wound up).
 */
export type OrbPress = "button1" | "button2" | "side" | "ask" | "silkDown" | "silkUp";

export const orbInput = {
  /** Stick, -1…1 each, screen axes (y down); 0 inside the dead zone. */
  x: 0,
  y: 0,
  /** Past 85% of the disc: the thruster (Shift). */
  boost: false,
  /** Presses waiting for the next frame. */
  presses: [] as OrbPress[],
  /** The thruster's gauge, written by the game each frame (the touch layout's orb shows it). */
  gauge: { frac: 1, free: false, dry: false },
};

export function pressOrb(p: OrbPress) {
  orbInput.presses.push(p);
}
