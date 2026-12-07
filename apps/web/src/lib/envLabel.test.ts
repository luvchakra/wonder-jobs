import { describe, expect, it } from "vitest";
import { envLabel } from "./envLabel";

describe("envLabel", () => {
  it("is off when the variable is unset or blank (production)", () => {
    expect(envLabel(undefined)).toBeNull();
    expect(envLabel("   ")).toBeNull();
  });

  it("shows a short, upper-case label", () => {
    expect(envLabel("test")).toBe("TEST");
    expect(envLabel(" staging-environment ")).toBe("STAGING-");
    expect(envLabel("<b>qa</b>")).toBe("BQAB");
  });
});
