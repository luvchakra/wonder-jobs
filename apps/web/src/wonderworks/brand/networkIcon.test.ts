import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { FindJobsIcon } from "./FindJobsIcon";
import { NetworkIcon, NetworkMark } from "./NetworkMark";

describe("Network's two drawings", () => {
  it("is a plain line icon in the top bar: the text's colour, no colour or shadow of its own", () => {
    const html = renderToStaticMarkup(createElement(NetworkIcon, { className: "size-6" }));
    expect(html).toContain('stroke="currentColor"');
    expect(html).toContain('fill="none"');
    expect(html).not.toMatch(/#[0-9a-f]{3,8}|var\(--|filter|style=/i);
  });
  it("keeps its two colours wherever Network stands by itself", () => {
    const html = renderToStaticMarkup(createElement(NetworkMark, {}));
    expect(html).toContain("var(--wj-brand-600)");
    expect(html).toContain("#e11d74");
  });
});

describe("Find, seen from Network", () => {
  it("is a plain line icon like the top bar's others: the text's colour only", () => {
    const html = renderToStaticMarkup(createElement(FindJobsIcon, { className: "size-5" }));
    expect(html).toContain('stroke="currentColor"');
    expect(html).not.toMatch(/#[0-9a-f]{3,8}|var\(--|filter|style=/i);
  });
});
