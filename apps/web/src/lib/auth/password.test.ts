import { describe, expect, it } from "vitest";
import { toBase64Url } from "./config";
import { hasPassword, passwordError, startedFromEmail } from "./password";

const token = (claims: object) => `h.${toBase64Url(JSON.stringify(claims))}.s`;

describe("passwords while signed in", () => {
  it("knows a Google-only account has none, and asks for the current one whenever it isn't sure", () => {
    expect(hasPassword({ app_metadata: { providers: ["google"] } })).toBe(false);
    expect(hasPassword({ app_metadata: { providers: ["email"] } })).toBe(true);
    expect(hasPassword({ app_metadata: { providers: ["google", "email"] } })).toBe(true);
    expect(hasPassword({ app_metadata: { providers: ["google"] }, user_metadata: { password_set: true } })).toBe(true);
    for (const unsure of [null, undefined, {}, { app_metadata: {} }, { app_metadata: { providers: [] } }]) expect(hasPassword(unsure)).toBe(true);
  });

  it("lets only a session from an emailed link set a password without the current one", () => {
    for (const method of ["recovery", "otp", "magiclink"]) expect(startedFromEmail(token({ amr: [{ method, timestamp: 1 }] }))).toBe(true);
    for (const method of ["password", "oauth"]) expect(startedFromEmail(token({ amr: [{ method, timestamp: 1 }] }))).toBe(false);
    for (const bad of [token({}), token({ amr: [null, "recovery"] }), "", "nonsense"]) expect(startedFromEmail(bad)).toBe(false);
  });

  it("says plainly what went wrong", () => {
    expect(passwordError("Invalid login credentials")).toContain("not your current password");
    expect(passwordError("Current password required when setting new password.")).toContain("not your current password");
    expect(passwordError("New password should be different from the old password.")).toContain("different from your current one");
    expect(passwordError("Auth session missing!")).toContain("Sign in again");
    expect(passwordError("Too many attempts. Give it a minute and try again.")).toContain("minute");
    expect(passwordError("")).toContain("Try again");
  });
});
