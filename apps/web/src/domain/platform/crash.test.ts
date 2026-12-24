import { describe, expect, it } from "vitest";
import { addCrash, cleanMessage, cleanPath, deviceOf, isNoise, isStaleBuild, KEEP_GROUPS, MAILS_A_DAY, markMailed, type Crash, type CrashLog } from "./crash";

const none: CrashLog = { groups: [], mails: [] };
const broke = (n = 0, side: Crash["side"] = "server"): Crash => ({ side, where: `/r${n}`, message: "boom" });
const at = (h: number) => new Date(Date.UTC(2026, 11, 24, h));

describe("what a crash report keeps", () => {
  it("keeps the names that say what broke", () => {
    expect(cleanMessage(`relation "wonderjobs.portfolios" does not exist`)).toBe(`relation "wonderjobs.portfolios" does not exist`);
    expect(cleanMessage("Could not find the table 'wonderjobs.portfolios' in the schema cache")).toContain("'wonderjobs.portfolios'");
    expect(cleanMessage("Cannot read properties of undefined (reading 'map')")).toBe("Cannot read properties of undefined (reading 'map')");
  });

  it("drops anything personal", () => {
    expect(cleanMessage("Key (email)=(asha@example.com) already exists")).toBe("Key (email)=(…) already exists");
    expect(cleanMessage("no user asha@example.com, phone 9876543210")).toBe("no user [email], phone [n]");
    expect(cleanMessage("missing 0b8f7c1e-1111-4111-8111-aaaaaaaaaaaa")).toBe("missing [id]");
    expect(cleanMessage("bad token wjcs_a8f7e6d5c4b3a2918070")).toBe("bad token [id]");
    expect(cleanMessage(`Unexpected token 'M', "My name is"... is not valid JSON`)).not.toContain("name is");
    expect(cleanMessage("GET https://x.test/a?token=abc failed")).toBe("GET https://x.test/a failed");
  });

  it("keeps a page's address without who or what it was about", () => {
    expect(cleanPath("/app/jobs?q=nurse#x")).toBe("/app/jobs");
    expect(cleanPath("/p/asha")).toBe("/p/…");
    expect(cleanPath("/app/m/events/evt_9f3")).toBe("/app/m/events/…");
    expect(cleanPath("javascript:alert(1)")).toBe("unknown page");
  });

  it("names the browser and system only", () => {
    expect(deviceOf("Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 Chrome/143.0 Mobile Safari/537.36")).toBe("Chrome on Android");
    expect(deviceOf(null)).toBeUndefined();
  });

  it("a dropped connection or a tab from before a release is not a crash", () => {
    expect(isStaleBuild("ChunkLoadError: Loading chunk 12 failed")).toBe(true);
    for (const m of ["TypeError: Failed to fetch", "AbortError: The user aborted a request.", "Failed to load chunk /_next/x.js"]) expect(isNoise(m)).toBe(true);
    expect(isNoise("TypeError: x.map is not a function")).toBe(false);
  });
});

describe("when a crash emails", () => {
  it("once when new, not again the same day, and again a day later", () => {
    const first = addCrash(none, broke(), 1, at(0));
    expect(first.mail).toBe(true);
    let log = markMailed(first.log, first.group, at(0));
    const again = addCrash(log, broke(), 4, at(5));
    expect(again.mail).toBe(false);
    expect(again.group).toMatchObject({ count: 5, first: at(0).toISOString(), last: at(5).toISOString() });
    log = again.log;
    expect(addCrash(log, broke(), 1, at(24)).mail).toBe(true);
  });

  it("a browser flood reaches its own limit and leaves the server's emails alone", () => {
    let log = none;
    let sent = 0;
    for (let i = 0; i < 40; i++) {
      const r = addCrash(log, broke(i, "browser"), 1, at(1));
      log = r.mail ? markMailed(r.log, r.group, at(1)) : r.log;
      if (r.mail) sent++;
    }
    expect(sent).toBe(MAILS_A_DAY.browser);
    expect(addCrash(log, broke(0), 1, at(1)).mail).toBe(true);
  });

  it("stays small, and forgets what hasn't happened for 30 days", () => {
    let log = none;
    for (let i = 0; i < KEEP_GROUPS + 20; i++) log = addCrash(log, broke(i), 1, at(1)).log;
    expect(log.groups).toHaveLength(KEEP_GROUPS);
    expect(addCrash(log, broke(999), 1, at(24 * 32)).log.groups).toHaveLength(1);
  });
});
