import { describe, expect, it } from "vitest";
import { refineEvents } from "@/modules/events/components/Find";
import { refineServices } from "@/modules/services/components/Find";
import type { EventListing } from "@/modules/events/domain";
import type { ServiceListing } from "@/modules/services/domain";
import { closestLine, closestToRefine } from "@/wonderworks/find/closest";
import type { FacetValues } from "@/wonderworks/find/ModuleFind";

type L = { id: string; pay: number; remote: boolean };
const keep = (list: L[], v: FacetValues) => list.filter((l) => (!v.pay || l.pay >= Number(v.pay)) && (!v.remote || l.remote));

describe("the closest results when Refine would hide them all", () => {
  it("lists all of them, those missing the fewest choices first, with how many miss each", () => {
    const list = [{ id: "none", pay: 1, remote: false }, { id: "one", pay: 1, remote: true }, { id: "two", pay: 2, remote: true }];
    const r = closestToRefine(list, { pay: "5", remote: "1", level: undefined }, keep);
    expect(r.list.map((l) => l.id)).toEqual(["one", "two", "none"]);
    expect(r.missed).toEqual([{ key: "pay", count: 3 }, { key: "remote", count: 1 }]);
  });
  it("works with a module's own Refine", () => {
    const pro = { id: "p", postedAt: "2026-12-01", terms: { lane: "remote" } } as unknown as ServiceListing;
    expect(closestToRefine([pro], { rated: "1" }, (l, v) => refineServices(l, v, "relevance").kept).missed).toEqual([{ key: "rated", count: 1 }]);
    const event = { id: "e", postedAt: "2026-12-01", terms: { startsAt: "2027-06-01T10:00:00Z", online: false, tags: [] } } as unknown as EventListing;
    expect(closestToRefine([event], { where: "online" }, (l, v) => refineEvents(l, v, "relevance").kept).list).toHaveLength(1);
  });
  it("says what they don't meet, and that they may not be an ideal fit", () => {
    expect(closestLine({ noun: "events", query: "pottery", places: ["Pune"], closest: "place" })).toEqual({ title: "No events found for “pottery” in Pune. These are the closest.", body: "They're in other places, so they may not be an ideal fit." });
    expect(closestLine({ noun: "pros", query: "plumber", places: [], missed: [{ label: "Rated 4 or more", count: 12 }] })).toEqual({ title: "No pros meet everything you picked in Refine. These are the closest.", body: "They may not be an ideal fit. Not met in Refine: Rated 4 or more (12)." });
  });
});
