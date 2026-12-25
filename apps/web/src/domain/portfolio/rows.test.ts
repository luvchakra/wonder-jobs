import { describe, expect, it } from "vitest";
import type { SectionId } from "./portfolio";
import { sharedRows } from "./rows";

const of = (...ids: [SectionId, number][]) => ids.map(([id, n]) => ({ id, items: Array.from({ length: n }, (_, i) => ({ key: `${id}${i}`, title: "x" })) }));

describe("sharedRows", () => {
  it("puts short sections in twos, with a three where one would be left over", () => {
    expect([...sharedRows(of(["experience", 3], ["skills", 8], ["education", 1]))]).toEqual([["skills", "2 first"], ["education", "2 last"]]);
    expect([...sharedRows(of(["skills", 8], ["certifications", 1], ["education", 1], ["posts", 1], ["interests", 2])).values()]).toEqual(["3 first", "3 middle", "3 last", "2 first", "2 last"]);
    expect([...sharedRows(of(["skills", 8], ["certifications", 1], ["education", 1], ["interests", 2])).values()]).toEqual(["2 first", "2 last", "2 first", "2 last"]);
  });
  it("leaves a long section, and one with no short neighbour, a row of its own", () => {
    expect(sharedRows(of(["skills", 40], ["education", 1], ["experience", 2], ["interests", 2])).size).toBe(0);
  });
});
