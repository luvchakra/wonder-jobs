import { describe, expect, it } from "vitest";
import { gatedPath } from "./browser";
import { emailChangeError, emailChangeNotice } from "./emailChange";

const AUTH = "https://proj.supabase.co/auth/v1";

describe("what the browser's auth client sends through WonderWorks", () => {
  it("sends sign-up, emailed links, resets and password sign-in to our own server", () => {
    expect(gatedPath(`${AUTH}/otp?redirect_to=${encodeURIComponent("https://x.test/auth/callback?next=/app")}`, "POST")).toBe(`/api/sign-in?do=otp&redirect_to=${encodeURIComponent("https://x.test/auth/callback?next=/app")}`);
    expect(gatedPath(`${AUTH}/signup`, "POST")).toBe("/api/sign-in?do=signup");
    expect(gatedPath(`${AUTH}/recover`, "POST")).toBe("/api/sign-in?do=recover");
    expect(gatedPath(`${AUTH}/token?grant_type=password`, "POST")).toBe("/api/sign-in?do=password");
  });
  it("leaves sessions, emailed-link completion and the account itself direct", () => {
    expect(gatedPath(`${AUTH}/token?grant_type=refresh_token`, "POST")).toBeNull();
    expect(gatedPath(`${AUTH}/token?grant_type=pkce`, "POST")).toBeNull();
    expect(gatedPath(`${AUTH}/user`, "PUT")).toBeNull();
    expect(gatedPath(`${AUTH}/logout?scope=global`, "POST")).toBeNull();
  });
});

describe("changing the sign-in email", () => {
  it("never calls the change done after one link, or on a dead one", () => {
    expect(emailChangeNotice({ code: null, error: null })?.title).toBe("One more link to open");
    expect(emailChangeNotice({ code: null, error: "Email link is invalid or has expired" })?.title).toBe("Your sign-in email hasn't changed");
    expect(emailChangeNotice({ code: "abc", error: null })).toBeNull();
  });
  it("says what went wrong in plain words", () => {
    expect(emailChangeError("A user with this email address has already been registered")).toMatch(/Another WonderWorks account/);
    expect(emailChangeError("For security purposes, you can only request this after 52 seconds.")).toMatch(/Wait a few minutes/);
    expect(emailChangeError("Unable to validate email address: invalid format")).toMatch(/doesn't look like an address/);
  });
});
