import { describe, expect, it } from "vitest";
import { between, cornerFor, pulled, pullsDown, shownAs, shrinks } from "./smallWindow";

const page = { left: 0, top: 60, width: 390, height: 219 };
const small = { left: 162, top: 560, width: 216, height: 122 };

describe("the small window", () => {
  it("starts only on a pull down, never on a scroll or a sideways move", () => {
    expect(pullsDown(2, 12)).toBe(true);
    expect(pullsDown(0, -12)).toBe(false);
    expect(pullsDown(20, 12)).toBe(false);
    expect(pullsDown(0, 0)).toBe(false);
  });
  it("follows the finger from its place to the corner, and no further", () => {
    expect(pulled(page, small, 0)).toBe(0);
    expect(pulled(page, small, 250)).toBe(0.5);
    expect(pulled(page, small, 900)).toBe(1);
    expect(pulled(page, small, -40)).toBe(0);
    expect(between(page, small, 0.5)).toEqual({ left: 81, top: 310, width: 303, height: 170.5 });
  });
  it("shrinks past a quarter of the way or on a flick, and goes back otherwise", () => {
    expect(shrinks(0.3, 150, 0)).toBe(true);
    expect(shrinks(0.1, 50, 0.1)).toBe(false);
    expect(shrinks(0.1, 50, 0.9)).toBe(true);
    // Too short to be meant.
    expect(shrinks(0.02, 12, 0.9)).toBe(false);
    // Pushed back up at the end: they changed their mind.
    expect(shrinks(0.6, 300, -0.9)).toBe(false);
  });
  it("shows one box as another", () => {
    expect(shownAs(small, small)).toBe("translate(0px, 0px) scale(1, 1)");
    expect(shownAs({ left: 0, top: 0, width: 200, height: 100 }, { left: 10, top: 20, width: 400, height: 200 })).toBe("translate(10px, 20px) scale(2, 2)");
  });
  it("settles in the nearest corner, or the one it was thrown towards", () => {
    const screen = { width: 390, height: 844 };
    expect(cornerFor(small, screen)).toEqual({ x: "right", y: "bottom" });
    expect(cornerFor({ ...small, left: 20, top: 90 }, screen)).toEqual({ x: "left", y: "top" });
    expect(cornerFor(small, screen, -1.5, 0)).toEqual({ x: "left", y: "bottom" });
  });
});
