import { describe, expect, it } from "vitest";
import type { Course } from "./courses";
import { addPlainShare, addShare, KEEP_SHARES, mySharing, newShareCode, playsForAnyone, previewText, readShareCode, readShareMark, readShareLog, SHARE_CODE, shareMessage, shareQuery, startOf } from "./sharing";

const lesson = { id: "1.2", title: "Identities and accounts", goal: "Tell an identity from an account.", seconds: 115, file: "x" };
const course: Course = { slug: "iam", title: "IAM Season 1", area: "A", summary: "The basics.", level: "beginner", interests: ["ai"], skills: [], status: "live", modules: [{ title: "M", lessons: [lesson] }] };
const at = "2026-12-23T00:00:00Z";
const entry = (code: string, item = "iam/1.2") => ({ code, item, at });

describe("sharing a course or a video", () => {
  it("starts with a message that names what is shared, and a preview that says what it teaches", () => {
    expect(shareMessage(course, lesson)).toBe("Thought you'd find this useful: “Identities and accounts”, a 2-minute video from IAM Season 1. Tell an identity from an account.");
    expect(shareMessage(course)).toContain("“IAM Season 1”. The basics.");
    expect(previewText(course, lesson, 42)).toBe("Tell an identity from an account. 1:55 min, starts at 0:42");
    expect(previewText(course)).toBe("The basics. 1 video lessons, free.");
  });

  it("starts at a moment inside the video, or at the beginning", () => {
    expect(startOf("42", lesson)).toBe(42);
    expect(startOf(42.9, lesson)).toBe(42);
    for (const bad of ["3", "114", "999", "-5", "4e1", "x", undefined, null, {}]) expect(startOf(bad, lesson)).toBe(0);
    expect(startOf("42", { ...lesson, written: true })).toBe(0);
    expect(startOf("42", undefined)).toBe(0);
    expect(shareQuery(42)).toBe("?t=42");
    expect(shareQuery(0)).toBe("");
  });

  it("makes random codes, and reads nothing else as one", () => {
    const codes = Array.from({ length: 50 }, newShareCode);
    expect(new Set(codes).size).toBe(50);
    for (const c of codes) expect(c).toMatch(SHARE_CODE);
    for (const bad of ["ABCD1234", "abc", "abcd12345", 'a"b,c{d}', 12345678, undefined]) expect(readShareCode(bad)).toBeUndefined();
  });

  it("keeps each code once, never the member's own link as one they received, and only so many", () => {
    let log = addShare(readShareLog(undefined), "sent", entry("aaaaaaaa"));
    expect(addShare(log, "got", entry("aaaaaaaa"))).toBe(log);
    log = addShare(log, "got", entry("bbbbbbbb"));
    expect(addShare(log, "got", entry("bbbbbbbb"))).toBe(log);
    for (let i = 0; i < KEEP_SHARES + 5; i++) log = addShare(log, "sent", entry(String(i).padStart(8, "0")));
    expect(log.sent).toHaveLength(KEEP_SHARES);
    expect(log.got).toHaveLength(1);
    expect(readShareLog({ sent: [entry("bad"), null, entry("cccccccc")], got: "x" })).toEqual({ sent: [entry("cccccccc")], got: [] });
  });

  it("counts people, not links: someone who opened two links to the same video is one", () => {
    const log = { sent: [entry("aaaaaaaa"), entry("bbbbbbbb"), entry("cccccccc", "iam")], got: [entry("dddddddd"), entry("eeeeeeee")] };
    const mine = mySharing(log, new Map([["aaaaaaaa", ["p", "q"]], ["bbbbbbbb", ["p"]]]));
    expect(mine).toEqual({ received: ["iam/1.2"], sent: [{ item: "iam/1.2", opened: 2 }, { item: "iam", opened: 0 }] });
  });
});

describe("a link that carries no code", () => {
  const plain = (item = "iam/1.2") => ({ item, at });
  it("is kept with what they sent, without claiming how many opened it", () => {
    let log = addPlainShare(readShareLog(undefined), "sent", plain());
    expect(readShareLog(JSON.parse(JSON.stringify(log)))).toEqual(log);
    expect(mySharing(log, new Map())).toEqual({ received: [], sent: [{ item: "iam/1.2" }] });
    // An older link to the same video still counts.
    log = addShare(log, "sent", entry("aaaaaaaa"));
    expect(mySharing(log, new Map([["aaaaaaaa", ["p"]]])).sent).toEqual([{ item: "iam/1.2", opened: 1 }]);
    expect(mySharing(log, new Map()).sent).toEqual([{ item: "iam/1.2" }]);
  });
  it("is noted once by whoever opens it, and never by the one who sent it", () => {
    const got = addPlainShare(readShareLog(undefined), "got", plain());
    expect(got.got).toHaveLength(1);
    expect(addPlainShare(got, "got", plain())).toBe(got);
    const sent = addPlainShare(readShareLog(undefined), "sent", plain());
    expect(addPlainShare(sent, "got", plain())).toBe(sent);
  });
  it("is told apart from a code inside the app", () => {
    expect(readShareMark("link")).toBe("link");
    expect(readShareMark("abcd1234")).toBe("abcd1234");
    expect(readShareMark("else")).toBeUndefined();
    expect(readShareCode("link")).toBeUndefined();
  });
});

describe("a shared video plays without an account", () => {
  it("when its course is open, or it is one of a course's free lessons; never one to pay for, or to read", () => {
    expect(playsForAnyone(course, lesson)).toBe(true);
    const forSale = { locked: true as const, offer: { free: ["1.1"] } as unknown as Course["offer"] };
    expect(playsForAnyone(forSale, lesson)).toBe(false);
    expect(playsForAnyone(forSale, { ...lesson, id: "1.1" })).toBe(true);
    expect(playsForAnyone({ locked: true }, lesson)).toBe(false);
    expect(playsForAnyone(course, { ...lesson, written: true })).toBe(false);
    expect(playsForAnyone(course, { ...lesson, file: undefined })).toBe(false);
    expect(playsForAnyone(course, undefined)).toBe(false);
  });
});

describe("a course that costs something", () => {
  it("is never called free when it's shared", () => {
    const course = { slug: "x", title: "X", summary: "About X.", modules: [{ title: "m", lessons: [{ id: "1.1", title: "L", goal: "G", seconds: 60 }] }] } as unknown as Course;
    expect(shareMessage(course)).toContain("free course");
    expect(shareMessage({ ...course, charged: true })).not.toMatch(/free/i);
  });
});
