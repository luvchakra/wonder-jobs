/**
 * The small window a course's video plays in while the member uses the rest of the app (owner, 2026-12-29: "the video should
 * keep playing in a small window near bottom right … very similar to how YouTube works"): the sums behind its movements.
 */
export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}
export interface Corner {
  x: "left" | "right";
  y: "top" | "bottom";
}
/** Where it lands each time a video shrinks. */
export const HOME: Corner = { x: "right", y: "bottom" };

/** A finger has moved this far before it's a drag and not a tap. */
export const DRAG_STARTS = 10;
/** Let go past this much of the way, the video goes to the small window; before it, back to its place. */
const ENOUGH = 0.25;
/** A quick flick down is enough by itself, in pixels a millisecond, once it has gone a little way. */
const FLICK = 0.5;
const FLICK_FROM = 24;

/** A first movement that pulls the video down, rather than scrolls the page up or goes sideways. */
export const pullsDown = (dx: number, dy: number) => dy > 0 && dy >= Math.abs(dx);

/** How far a video pulled down by `dy` is on its way from its place on the page to the small window, 0 to 1. */
export const pulled = (from: Box, to: Box, dy: number) => Math.min(1, Math.max(0, dy / Math.max(1, to.top - from.top)));

/** The box `share` of the way between the two. */
export function between(from: Box, to: Box, share: number): Box {
  const mix = (a: number, b: number) => a + (b - a) * share;
  return { left: mix(from.left, to.left), top: mix(from.top, to.top), width: mix(from.width, to.width), height: mix(from.height, to.height) };
}

/** Whether a pull that ends here, at this speed downwards (pixels a millisecond), shrinks the video. */
export const shrinks = (share: number, dy: number, speed: number) => (speed < -FLICK ? false : share >= ENOUGH || (speed > FLICK && dy > FLICK_FROM));

/** The CSS transform that shows a box laid out at `at` as if it were at `as`; its origin is the top left. */
export const shownAs = (at: Box, as: Box) => `translate(${as.left - at.left}px, ${as.top - at.top}px) scale(${as.width / (at.width || 1)}, ${as.height / (at.height || 1)})`;

/** The corner a moved window settles in: the nearest to where it was heading (`vx`, `vy` in pixels a millisecond). */
export function cornerFor(b: Box, screen: { width: number; height: number }, vx = 0, vy = 0): Corner {
  const REACH = 150;
  const x = b.left + b.width / 2 + vx * REACH;
  const y = b.top + b.height / 2 + vy * REACH;
  return { x: x < screen.width / 2 ? "left" : "right", y: y < screen.height / 2 ? "top" : "bottom" };
}
