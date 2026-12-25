import { describe, expect, it } from "vitest";
import { homeFirst } from "./country";
import { planSearch, type PlannableSource } from "./planner";

const o = (id: string, location: string, workplaceType = "on_site") => ({ id, locations: [location], workplaceType });
const ids = (l: { id: string }[]) => l.map((x) => x.id).join("");

describe("the person's own country first (Therapists, 2026-12-25)", () => {
  const list = [o("a", "Albany, New York, United States"), o("b", "Pune, India"), o("c", "Lyon, France"), o("d", "Online", "remote"), o("e", "Indore, India")];
  it("moves it up, keeps each group's order and leaves nothing out", () => {
    expect(ids(homeFirst(list, "IN"))).toBe("bdeac");
    expect(ids(homeFirst(list, "FR"))).toBe("cdabe");
  });
  it("changes nothing when the country isn't known", () => {
    expect(homeFirst(list, undefined)).toBe(list);
  });

  const src = (id: string, geography: string[]): PlannableSource => ({ id, name: id, status: "active", available: true, geography });
  const sources = [...["A", "B", "C", "D", "E"].map((x) => src(`us${x}`, ["US"])), src("zOverture", ["IN"]), src("zOsm", ["IN"])];
  const wave1 = (extra: object, locations: string[] = []) => planSearch({ searchMode: "balanced", query: { text: "counselling", locations }, ...extra }, sources, {}).waves[0].map((p) => p.id);
  it("asks that country's sources before another country's can fill the search", () => {
    expect(wave1({})).not.toContain("zOsm");
    expect(wave1({ homeCountry: "IN" }).slice(0, 2)).toEqual(["zOsm", "zOverture"]);
  });
  it("a chosen place decides instead", () => {
    expect(wave1({ homeCountry: "IN" }, ["New York"])).toEqual(["usA", "usB", "usC", "usD"]);
  });
});
