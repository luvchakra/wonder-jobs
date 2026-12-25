import { describe, expect, it } from "vitest";
import { askStatusText } from "./AskStatus";

describe("what a screen reader hears from Ask Wonder", () => {
  it("counts the answers and names the one Enter opens", () => {
    expect(askStatusText("focus", [{ label: "3 applications need you" }, { label: "Search jobs" }])).toBe("2 results. Press Enter for: 3 applications need you");
    expect(askStatusText("x", [{ label: "Search jobs" }])).toBe("1 result. Press Enter for: Search jobs");
  });
  it("says nothing before anything is typed", () => {
    expect(askStatusText("  ", [{ label: "Search again" }])).toBe("");
  });
});
