import { afterEach, describe, expect, it } from "vitest";
import { brandScript, setCurrentBrand } from "../current";
import { rename } from "./rename";

afterEach(() => setCurrentBrand({}));

describe("rename", () => {
  it("hands back the same props when no name is set", () => {
    const props = { children: "WonderWorks" };
    expect(rename("p", props)).toBe(props);
    setCurrentBrand({ main: "#0b63ce" });
    expect(rename("p", props)).toBe(props);
  });
  it("renames an element's words and what is read out, never its value or address", () => {
    setCurrentBrand({ name: "Acme" });
    expect(rename("input", { value: "WonderWorks", defaultValue: "WonderWorks", placeholder: "Ask WonderWorks", "aria-label": "WonderWorks" })).toEqual({ value: "WonderWorks", defaultValue: "WonderWorks", placeholder: "Ask Acme", "aria-label": "Acme" });
    expect(rename("a", { href: "https://x.test/WonderWorks", children: ["On ", "WonderWorks", 3] })).toEqual({ href: "https://x.test/WonderWorks", children: ["On ", "Acme", 3] });
  });
  it("leaves what a person wrote, a text box and a script alone", () => {
    setCurrentBrand({ name: "Acme" });
    for (const [type, props] of [["p", { "data-as-written": "", children: "WonderWorks" }], ["textarea", { children: "WonderWorks" }], ["script", { children: "WonderWorks" }]] as const) expect(rename(type, props)).toBe(props);
  });
  it("passes a component's own data through, renaming only its words", () => {
    setCurrentBrand({ name: "Acme" });
    expect(rename(() => null, { title: "WonderWorks", children: "Open WonderWorks" })).toEqual({ title: "WonderWorks", children: "Open Acme" });
  });
});

it("a name can't close the page's script", () => {
  expect(brandScript({ name: "</script><script>alert(1)//" })).not.toContain("</script>");
});
