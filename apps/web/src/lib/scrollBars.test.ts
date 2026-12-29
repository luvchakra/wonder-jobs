import { describe, expect, it } from "vitest";
import { atPageEnd, offsets, scrolledBy, settle, slide } from "./scrollBars";

const TOP = 64;
const BOTTOM = 64;

describe("the bars as the page scrolls", () => {
  it("hide slowly: the top bar first, then the bottom one", () => {
    let h = 0;
    h = slide(h, 40, 400, TOP, BOTTOM);
    expect(offsets(h, TOP, BOTTOM)).toEqual({ top: 20, bottom: 0 });
    h = slide(h, 120, 520, TOP, BOTTOM);
    expect(offsets(h, TOP, BOTTOM)).toEqual({ top: 64, bottom: 16 });
    h = slide(h, 1000, 1520, TOP, BOTTOM);
    expect(offsets(h, TOP, BOTTOM)).toEqual({ top: 64, bottom: 64 });
  });

  it("come back slowly when scrolling back: the bottom bar first, then the top", () => {
    let h = TOP + BOTTOM;
    h = slide(h, -80, 900, TOP, BOTTOM);
    expect(offsets(h, TOP, BOTTOM)).toEqual({ top: 64, bottom: 24 });
    h = slide(h, -200, 700, TOP, BOTTOM);
    expect(offsets(h, TOP, BOTTOM)).toEqual({ top: 0, bottom: 0 });
  });

  it("are always shown at the top of the page", () => {
    expect(slide(TOP + BOTTOM, 10, 30, TOP, BOTTOM)).toBe(0);
  });

  it("settle to the nearer end when scrolling stops halfway through a bar", () => {
    expect(settle(20, TOP, BOTTOM)).toBe(0);
    expect(settle(40, TOP, BOTTOM)).toBe(64);
    expect(settle(110, TOP, BOTTOM)).toBe(128);
  });

  it("take a page that got shorter at its end, or bounced there, for no scroll at all", () => {
    expect(scrolledBy(900, 866, 866)).toBe(0);
    expect(scrolledBy(900, 866.4, 867)).toBe(0);
    expect(scrolledBy(900, 866, 900)).toBe(-34);
    expect(scrolledBy(840, 866, 866)).toBe(26);
  });

  it("at the end of the page, a bottom bar on its way out goes all the way", () => {
    expect(settle(70, TOP, BOTTOM)).toBe(64);
    expect(settle(70, TOP, BOTTOM, true)).toBe(128);
    // Only the top bar has moved: as anywhere else on the page.
    expect(settle(40, TOP, BOTTOM, true)).toBe(64);
    expect(settle(20, TOP, BOTTOM, true)).toBe(0);
  });

  it("keep the bottom bar on a page too short to lose its room and stay scrolled", () => {
    // 10px of the bottom bar has gone; closing the other 54 would leave the page at 66, or at 60.
    expect(atPageEnd(130, 130, 74, TOP, BOTTOM)).toBe(true);
    expect(atPageEnd(118, 118, 74, TOP, BOTTOM)).toBe(false);
    expect(atPageEnd(900, 1000, 74, TOP, BOTTOM)).toBe(false);
  });
});
