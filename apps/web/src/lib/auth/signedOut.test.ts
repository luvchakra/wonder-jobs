import { describe, expect, it } from "vitest";
import { pageOwnerCheck } from "./signedOut";

describe("a signed-in page shown again after sign-out (WJ-1530)", () => {
  it("asks for sign-in when nobody is signed in, whether or not it knew its account yet", () => {
    expect(pageOwnerCheck("u-a", null, true)).toBe("sign-in");
    expect(pageOwnerCheck(null, null, true)).toBe("sign-in");
  });
  it("loads again when another account signed in meanwhile", () => {
    expect(pageOwnerCheck("u-a", "u-b", true)).toBe("reload");
  });
  it("stays for its own account, and where sign-in isn't set up", () => {
    expect(pageOwnerCheck("u-a", "u-a", true)).toBe("stay");
    expect(pageOwnerCheck(null, "u-a", true)).toBe("stay");
    expect(pageOwnerCheck(null, null, false)).toBe("stay");
  });
});
