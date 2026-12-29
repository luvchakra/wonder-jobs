import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ResultsGrid } from "./parts";

const li = (text: string | number) => createElement("li", { key: text }, text);
/** What the list holds, in order: "1 2 3 row 4". */
function order(results: number, row = true): string {
  const props = { label: "Results", between: row && li("row"), children: Array.from({ length: results }, (_, i) => li(i + 1)) };
  return [...renderToStaticMarkup(createElement(ResultsGrid, props)).matchAll(/<li>(\w+)<\/li>/g)].map((m) => m[1]).join(" ");
}

// Owner, 2026-12-29: "Show these at least after three entries, not just below the first one."
describe("the row among Find's results", () => {
  it("comes after the third result", () => {
    expect(order(6)).toBe("1 2 3 row 4 5 6");
    expect(order(3)).toBe("1 2 3 row");
  });
  it("is left out when there are fewer than three", () => {
    expect(order(2)).toBe("1 2");
    expect(order(1)).toBe("1");
  });
  it("changes nothing where a list has no such row", () => {
    expect(order(4, false)).toBe("1 2 3 4");
  });
});
