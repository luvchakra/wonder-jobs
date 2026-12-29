import { describe, expect, it } from "vitest";
import { NOT_KEPT, VISITOR_LIVE_PER_DAY, VISITOR_TOTAL_PER_DAY, findOpenToVisitors, indiaDay, isVisitorPath, reachFor, trackedSearch, visitorFindHref } from "./visitorFind";

describe("Find without an account", () => {
  it("is open through 31 March 2027 in India, and closed from the next minute", () => {
    expect(findOpenToVisitors(new Date("2026-12-29T10:00:00Z"))).toBe(true);
    expect(findOpenToVisitors(new Date("2027-03-31T18:29:00Z"))).toBe(true); // 23:59 IST
    expect(findOpenToVisitors(new Date("2027-03-31T18:30:00Z"))).toBe(false); // 1 April, 00:00 IST
  });
  it("knows its own pages only", () => {
    expect(["/find", "/find/events"].every(isVisitorPath)).toBe(true);
    expect(["/", "/finder", "/app/jobs", "/app/m/events"].some(isVisitorPath)).toBe(false);
    expect([visitorFindHref("jobs"), visitorFindHref("events")]).toEqual(["/find", "/find/events"]);
  });
  it("asks sources, then only reads what is stored, then stops for the day", () => {
    expect([0, VISITOR_LIVE_PER_DAY - 1, VISITOR_LIVE_PER_DAY, VISITOR_TOTAL_PER_DAY - 1, VISITOR_TOTAL_PER_DAY].map(reachFor)).toEqual(["live", "live", "stored", "stored", null]);
  });
  it("counts a search by its India day", () => {
    expect(indiaDay(new Date("2026-12-29T18:29:00Z"))).toBe("2026-12-29");
    expect(indiaDay(new Date("2026-12-29T18:30:00Z"))).toBe("2026-12-30");
  });
});

describe("what is kept of a visitor's search", () => {
  it("keeps the words and places, tidied, so the same search counts once", () => {
    expect(trackedSearch("jobs", "  Java   Developer ", ["Pune", "Delhi"])).toEqual({ module: "jobs", words: "java developer", places: "delhi, pune" });
    expect(trackedSearch("events", "", [])).toEqual({ module: "events", words: "", places: "" });
    expect(trackedSearch("jobs", "x".repeat(200), []).words).toHaveLength(80);
  });
  it("never keeps what looks like someone's details", () => {
    for (const q of ["asha@example.com", "call +91 98765 43210", "9876543210", "www.example.com/asha", "@asha"]) expect(trackedSearch("jobs", q, [q])).toEqual({ module: "jobs", words: NOT_KEPT, places: NOT_KEPT });
    expect(trackedSearch("jobs", "class of 2026 graduate", []).words).toBe("class of 2026 graduate");
  });
  it("never keeps what someone looks for in Therapists", () => {
    expect(trackedSearch("therapists", "anxiety", ["Pune"])).toEqual({ module: "therapists", words: NOT_KEPT, places: "" });
  });
});
