/**
 * Phones: as the page scrolls down the top bar slides away, then the bottom bar; scrolling back brings
 * the bottom bar back first, then the top (owner, 2026-10-22). Both follow the scroll at half its pace,
 * so they move slowly, and when scrolling stops halfway through a bar it settles shown or hidden.
 * `hidden` is how far, in pixels, the two have slid away together: 0 to top + bottom.
 */
export const BAR_PACE = 0.5;

export function slide(hidden: number, delta: number, scrollY: number, top: number, bottom: number): number {
  // At the very top of the page both are always shown.
  if (scrollY <= top) return 0;
  return Math.min(top + bottom, Math.max(0, hidden + delta * BAR_PACE));
}

/** How far each bar has slid away. */
export const offsets = (hidden: number, top: number, bottom: number) => ({ top: Math.min(hidden, top), bottom: Math.min(bottom, Math.max(0, hidden - top)) });

/**
 * How far the reader has scrolled since the last look. At the end of the page a step back isn't theirs: the page got
 * shorter as the bottom bar's room closed (`--wj-page-foot`), or it bounced. `end` is the furthest the page scrolls.
 */
export const scrolledBy = (lastY: number, y: number, end: number) => (y < lastY && y >= end - 1 ? 0 : y - lastY);

/**
 * Scrolling stopped: a bar caught halfway settles to whichever end it's nearer. `atEnd`: the page is at its very end, so a
 * bottom bar already on its way out goes all the way, and only the page's last line and a small gap are left.
 */
export function settle(hidden: number, top: number, bottom: number, atEnd = false): number {
  if (atEnd && hidden > top) return top + bottom;
  const stops = [0, top, top + bottom];
  return stops.reduce((best, s) => (Math.abs(s - hidden) < Math.abs(best - hidden) ? s : best), 0);
}

/**
 * Whether the page is at its end and stays scrolled past the top bar once the bottom bar's room has closed. A page only
 * a little longer than the screen isn't: closing the room would bring it back to its top, and the bars with it.
 */
export const atPageEnd = (y: number, end: number, hidden: number, top: number, bottom: number) => y >= end - 1 && y - (bottom - offsets(hidden, top, bottom).bottom) > top;
