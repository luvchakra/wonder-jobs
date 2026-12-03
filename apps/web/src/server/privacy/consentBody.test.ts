import { describe, expect, it } from "vitest";
import { PRIVACY_NOTICE_VERSION } from "@/content/privacy";
import { parseConsentBody } from "./consentBody";

const v = PRIVACY_NOTICE_VERSION;

describe("parseConsentBody", () => {
  it("reads the age band", () => {
    expect(parseConsentBody({ noticeVersion: v, accept: true, age: "adult" })).toBe("adult");
    expect(parseConsentBody({ noticeVersion: v, accept: true, age: "guardian" })).toBe("guardian");
  });
  it("reads an older page's adult confirmation as adult", () => {
    expect(parseConsentBody({ noticeVersion: v, accept: true, adult: true })).toBe("adult");
  });
  it("refuses anything else", () => {
    expect(parseConsentBody({ noticeVersion: v, accept: true })).toBeNull();
    expect(parseConsentBody({ noticeVersion: v, accept: true, age: "child" })).toBeNull();
    expect(parseConsentBody({ noticeVersion: "old", accept: true, age: "adult" })).toBeNull();
    expect(parseConsentBody({ noticeVersion: v, accept: false, age: "adult" })).toBeNull();
    expect(parseConsentBody({ noticeVersion: v, accept: true, age: "adult", extra: 1 })).toBeNull();
  });
});
