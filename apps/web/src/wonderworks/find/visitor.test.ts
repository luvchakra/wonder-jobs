import { describe, expect, it } from "vitest";
import { inAppHref, pressOf } from "./visitor";

const base = { href: null, needsAccount: null, title: false, page: "/s/events/e1", find: "/app/m/events?search=yoga" };

describe("what a press does without an account", () => {
  it("opens a listing's public page from its title", () => {
    expect(pressOf({ ...base, href: "/app/m/events/listing/e1", title: true })).toEqual({ do: "open", url: "/s/events/e1" });
    // A post from another site opens there.
    expect(pressOf({ ...base, page: "https://x.test/post", href: "/app/m/cofounders/listing/p1", title: true })).toEqual({ do: "open", url: "https://x.test/post", newTab: true });
  });
  it("asks for an account to save, and to do anything on WonderWorks, then comes back to the listing", () => {
    expect(pressOf({ ...base, needsAccount: "save this event" })).toEqual({ do: "ask", reason: "save this event", next: "/app/network/listing/events/e1" });
    expect(pressOf({ ...base, href: "/app/m/events/listing/e1?rsvp=1" })).toMatchObject({ do: "ask", next: "/app/network/listing/events/e1" });
    expect(pressOf({ ...base, page: "/j/abc", needsAccount: "save this job" })).toMatchObject({ next: "/app/jobs/abc" });
    expect(pressOf({ ...base, page: null, href: "/app/network" })).toMatchObject({ do: "ask", next: "/app/m/events?search=yoga" });
  });
  it("lets everything else through: other sites, phone numbers, plain buttons and the other modules", () => {
    for (const href of [null, "https://employer.test/apply", "tel:14416", "/find/teaching"]) expect(pressOf({ ...base, href })).toEqual({ do: "let" });
  });
  it("knows where each public page opens in the app", () => {
    expect([inAppHref("/j/a%20b", "/f"), inAppHref("/s/marketplace/mk_1?x=1", "/f"), inAppHref("https://x.test", "/f")]).toEqual(["/app/jobs/a%20b", "/app/network/listing/marketplace/mk_1", "/f"]);
  });
});
