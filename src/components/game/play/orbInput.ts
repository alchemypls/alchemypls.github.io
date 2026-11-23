/**
 * The orb stick's line into the game (Responsive): the stick vector and the
 * button presses. OrbStick writes it; SkyPlay reads it every frame, like WASD.
 */
export type OrbPress = "button1" | "button2" | "side";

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
