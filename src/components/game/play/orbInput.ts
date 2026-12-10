/**
 * The orb stick's line into the game (Responsive): the stick vector and the
 * button presses. OrbStick writes it; SkyPlay reads it every frame, like WASD.
 */
/** button1: the stick · button2: recall (C.O.R's menu) · side: a click of C.O.R's arc (the silk back, or take her finale offer) · ask: Hint (her menu, C) · lift: the thumb lifted off the stick after steering. */
export type OrbPress = "button1" | "button2" | "side" | "ask" | "lift";

export const orbInput = {
  /** Stick, -1…1 each, screen axes (y down); 0 inside the dead zone. */
  x: 0,
  y: 0,
  /** Past 85% of the disc: the thruster (Shift). */
  boost: false,
  /** Presses waiting for the next frame. */
  presses: [] as OrbPress[],
};

export function pressOrb(p: OrbPress) {
  orbInput.presses.push(p);
}
