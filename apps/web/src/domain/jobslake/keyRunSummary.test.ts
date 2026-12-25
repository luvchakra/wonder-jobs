import { describe, expect, it } from "vitest";
import { runSummary } from "./keyRunSummary";

describe("a Play run's summary on Admin → Keys", () => {
  it("a run whose every source failed says Failed and why, never a count of listings", () => {
    const s = runSummary({ status: "failed", items: [{ status: "failed", message: "JSearch responded 500" }] }, "just now");
    expect(s).toBe("Failed just now: JSearch responded 500");
    expect(runSummary({ status: "failed", items: [{ status: "failed", message: "Needs setup" }, { status: "failed" }] }, "just now")).toBe("Failed just now: none of 2 sources could be read (Needs setup)");
  });
  it("says when a source answered with nothing, what was found, and which sample was asked", () => {
    expect(runSummary({ status: "done", items: [{ status: "empty", retrieved: 0 }] }, "just now")).toBe("Last run just now: answered, but no listings from 1 of 1 source");
    expect(runSummary({ status: "done", items: [{ status: "ok", retrieved: 9, asked: "software engineer in India" }] }, "2 min ago")).toBe("Last run 2 min ago: 9 listings from 1 of 1 source · sample search “software engineer in India”");
    expect(runSummary({ status: "done", items: [{ status: "ok", retrieved: 1 }, { status: "failed", message: "Timed out" }] }, "just now")).toBe("Last run just now: 1 listing from 1 of 2 sources · 1 failed (Timed out)");
  });
});
