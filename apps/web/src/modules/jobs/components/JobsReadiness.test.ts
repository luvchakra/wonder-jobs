import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { foundSoFar, RelevanceNoteBar } from "./JobsReadiness";

describe("the running search's banner", () => {
  it("says how many postings it checked so far, and in how many sources", () => {
    expect(foundSoFar(126, 9)).toBe("126 postings checked in 9 sources");
    expect(foundSoFar(1, 1)).toBe("1 posting checked in 1 source");
    expect(foundSoFar(12400, 3)).toBe("12,400 postings checked in 3 sources");
  });
});

describe("the note about a scheduled search", () => {
  it("asks whether the search is outside the member's field, never says it is", () => {
    const html = renderToStaticMarkup(createElement(RelevanceNoteBar, { notes: [{ kind: "stale_schedule", workflowId: "wf_1", name: "Daily Job Discovery", query: "product manager", suggested: "identity access management" }] }));
    const text = html.replace(/<[^>]+>/g, "").replace(/&#x27;/g, "'");
    expect(text).toBe("Your scheduled search “Daily Job Discovery” looks for “product manager”. If that isn't your field, change it here:Search for “identity access management” instead");
  });
});
