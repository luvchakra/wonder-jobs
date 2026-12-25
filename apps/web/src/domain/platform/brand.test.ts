import { describe, expect, it } from "vitest";
import { brandColors, brandCss, brandText, builtInLogo, cardColors, cleanBrand } from "./brand";
import { contrast } from "./brandColors";

const text = (t: string, raw: Record<string, unknown>) => brandText(t, cleanBrand(raw));

describe("brandText", () => {
  it("leaves every word alone when nothing is set, or what is set is the built-in name", () => {
    const t = "WonderWorks and Wonder: write to connect@wonderapps.biz";
    expect(text(t, {})).toBe(t);
    expect(text(t, { name: "WonderWorks", assistant: "Wonder" })).toBe(t);
  });
  it("renames the product without touching the assistant, and the other way round", () => {
    expect(text("Ask Wonder in WonderWorks", { name: "Northstar" })).toBe("Ask Wonder in Northstar");
    expect(text("Ask Wonder in WonderWorks", { assistant: "Nova" })).toBe("Ask Nova in WonderWorks");
  });
  it("keeps the sentence right around the new name", () => {
    expect(text("WonderWorks' own check, on a WonderWorks account", { name: "Orbit" })).toBe("Orbit's own check, on an Orbit account");
    expect(text("WonderWorks’ team", { name: "Compass" })).toBe("Compass' team");
    expect(text("A Wonder run", { assistant: "Ada" })).toBe("An Ada run");
  });
  it("uses the name exactly as typed, even with characters a replacement would read", () => {
    expect(text("Open WonderWorks", { name: "Cash $& Co" })).toBe("Open Cash $& Co");
  });
  it("makes a hashtag one word", () => {
    expect(text("#hiring #WonderWorks", { name: "North Star" })).toBe("#hiring #NorthStar");
  });
  it("leaves other names with Wonder in them alone", () => {
    expect(text("Wonder Apps, Wonder Woman, wonderful, I wonder", { assistant: "Nova" })).toBe("Wonder Apps, Wonder Woman, wonderful, I wonder");
  });
});

describe("cleanBrand", () => {
  it("drops what can't be used instead of breaking a page", () => {
    expect(cleanBrand({ name: "  ", main: "red", second: "#12345", font: "toString", contactEmail: "nobody", logo: { v: "../x", w: 1, h: 1 }, other: 1 })).toEqual({});
    expect(cleanBrand(null)).toEqual({});
    expect(cleanBrand("x")).toEqual({});
  });
  it("keeps a name to one line without markup, within its length", () => {
    expect(cleanBrand({ name: "Acme\r\nBcc: x <b>" }).name).toBe("Acme Bcc: x b");
    expect(cleanBrand({ name: "x".repeat(99) }).name).toHaveLength(30);
  });
});

describe("colours", () => {
  // Light, dark, saturated and grey: white text sits on 500 and darker, and brand text on white and the palest steps.
  it.each(["#ffe600", "#00e5a0", "#ffffff", "#000000", "#7c3aed", "#ff5a1f", "#808080", "#0b63ce"])("stay readable from %s", (main) => {
    const c = brandColors(cleanBrand({ main, second: main, accent: main }))!;
    for (const step of [500, 600, 700, 800, 900] as const) expect(contrast(c.scale[step], "#ffffff")).toBeGreaterThanOrEqual(4.5);
    for (const step of [500, 600, 700] as const) expect(contrast(c.scale[step], c.scale[50])).toBeGreaterThanOrEqual(4.5);
    for (const step of [600, 700] as const) expect(contrast(c.scale[step], c.scale[100])).toBeGreaterThanOrEqual(4.5);
    for (const value of [c.second, c.accent]) expect(contrast(value, "#ffffff")).toBeGreaterThanOrEqual(4.5);
    for (const step of [200, 300] as const) expect(contrast(c.scale[step], "#0f172a")).toBeGreaterThanOrEqual(4.5);
  });
  it("keep a colour that is already readable exactly as chosen", () => {
    expect(brandColors({ main: "#0b63ce" })!.scale[500]).toBe("#0b63ce");
  });
  it("add no style when no colour or typeface is set, and nothing but checked values when they are", () => {
    expect(brandCss(cleanBrand({ name: "Acme" }))).toBe("");
    const css = brandCss(cleanBrand({ main: "#0b63ce", second: "red;}</style>", font: "inter" }));
    expect(css).toContain("--wj-brand-500:#0b63ce");
    expect(css).toContain("var(--font-inter)");
    expect(css).not.toMatch(/[<>]|red/);
  });
  it("leave the share cards as they were when none is set", () => {
    expect(cardColors({}).background).toBe("linear-gradient(140deg, #1E1B4B 0%, #312E81 55%, #5B21B6 100%)");
  });
});

it("the built-in logo, which has the name drawn in it, goes once the name or a picture changes", () => {
  expect(builtInLogo({})).toBe(true);
  expect(builtInLogo({ main: "#0b63ce" })).toBe(true);
  expect(builtInLogo({ name: "Acme" })).toBe(false);
});
