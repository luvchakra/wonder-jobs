import { describe, expect, it } from "vitest";
import { shareWithin } from "./SplitPane";

describe("shareWithin", () => {
  it("keeps both sides wide enough to use", () => {
    expect(shareWithin(40, 1400)).toBe(40);
    expect(shareWithin(0, 1624)).toBe(25);
    expect(shareWithin(100, 1624)).toBe(75);
    expect(shareWithin(0, 824)).toBe(40);
    expect(shareWithin(100, 824)).toBe(60);
  });
  it("stays even where there is no room to move", () => {
    expect(shareWithin(10, 600)).toBe(50);
    expect(shareWithin(90, 600)).toBe(50);
  });
});
