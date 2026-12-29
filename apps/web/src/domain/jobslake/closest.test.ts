import { describe, expect, it } from "vitest";
import { closestTo, partOf, reallyIn, wordsApart } from "./closest";

const l = (id: string, title: string, location: string, over: Record<string, unknown> = {}) => ({ id, title, description: "", skills: [] as string[], locations: [location], workplaceType: "onsite" as const, enrichment: { tags: [] as string[] }, ...over }) as never as Parameters<typeof reallyIn>[0] & { id: string };
const ids = (r: ReturnType<typeof closestTo<ReturnType<typeof l>>>) => r?.list.map((x) => x.id);

describe("the closest listings when nothing answers a search", () => {
  const list = [l("us", "Yoga teacher", "Austin, United States"), l("delhi", "Yoga teacher", "Delhi, India"), l("pune", "Music teacher", "Pune, India")];
  it("answers in full when something does, and says nothing was let go", () => {
    expect(closestTo(list, "yoga teacher", ["Delhi"])).toEqual({ list: [list[1]] });
  });
  it("lets go of the place first, the same country ahead", () => {
    const r = closestTo(list, "yoga teacher", ["Mumbai"]);
    expect(r?.closest).toBe("place");
    expect(ids(r)).toEqual(["delhi", "us"]);
  });
  it("says so when a city's list is only the rest of its country, and reads a place however it was picked", () => {
    const inCountry = [l("d", "Yoga teacher", "Delhi, India", { country: "IN" })];
    expect(closestTo(inCountry, "yoga teacher", ["Pune"])).toEqual({ list: inCountry, closest: "place" });
    expect(reallyIn(l("p", "x", "Pune, India"), ["Pune, Maharashtra, India"])).toBe(true);
    expect(reallyIn(l("b", "x", "Bengaluru, India"), ["Bangalore"])).toBe(true);
    expect(reallyIn(l("r", "x", "Remote", { workplaceType: "remote" }), ["Pune"])).toBe(true);
  });
  it("then of some of the words, in the place asked before anywhere else", () => {
    const words = [l("a", "Pottery class", "Pune, India"), l("b", "Glass painting class", "Delhi, India")];
    expect(closestTo(words, "pottery wheel glazing firing", ["Pune"])).toMatchObject({ closest: "words" });
    expect(closestTo(words, "pottery wheel glazing firing", ["Goa"])).toMatchObject({ closest: "words_place" });
  });
  it("takes a role's own word only from the title, and the field's word from tags too", () => {
    const wix = l("w", "Wix landing page", "Remote", { enrichment: { tags: ["Engineering", "Engineer"] } });
    expect(partOf(wix, "marine engineer")).toBe(0);
    expect(partOf(l("c", "Civil engineer", "Pune"), "marine engineer")).toBeGreaterThan(0);
    // Not by its synonyms: "developer" would bring these in.
    for (const t of ["Need a website developer", "Business Development Manager", "Photography exhibition website development"]) expect(partOf(l("x", t, "Remote"), "marine engineer")).toBe(0);
    expect(partOf(l("s", "Deck hand", "Goa", { enrichment: { tags: ["marine"] } }), "marine engineer")).toBeGreaterThan(0);
    expect(wordsApart("marine robotics engineer")).toEqual(["marine", "robotics"]);
    expect(wordsApart("robotics")).toEqual([]);
  });
  it("reads the description only when it has all of two words or more, and never offers an unrelated listing", () => {
    expect(partOf(l("m", "Music tutor", "Pune", { description: "Lessons on the flute and piano" }), "flute piano")).toBe(5);
    expect(partOf(l("j", "Embroidered shoes", "Jaipur", { description: "Goes with any bag" }), "bag")).toBe(0);
    expect(closestTo([l("d", "Graphic designer", "Pune")], "flute", [])).toBeNull();
    // Words like "part time" alone don't relate two listings.
    expect(partOf(l("p", "Part time driver", "Pune"), "part time baker")).toBe(0);
  });
  it("with no words, the latest elsewhere when there are none in the place", () => {
    expect(closestTo(list, "", ["Goa"])).toMatchObject({ closest: "place" });
  });
});
