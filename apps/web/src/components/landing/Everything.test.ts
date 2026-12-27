import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { describe, expect, it } from "vitest";
import { SOCIAL_ACCOUNTS } from "@/domain/platform/social";
import { QuietLanding } from "./QuietLanding";
import { MarketingFooter } from "./Sections";
import { CareerSection, LearnSection, PeopleSection } from "./Everything";

/** What the invitation emails mention (owner, 2026-12-26): both landing pages name each one. */
const FEATURES = [/courses/i, /certificate/i, /communit/i, /event/i, /co-founder/i, /internships/i, /teaching/i, /skills to build/i, /résumé/i, /mock interview/i, /portfolio page/i, /scholarships/i, /student projects/i, /track/i, /connect/i, /message/i];

describe("landing pages", () => {
  const full = [LearnSection, PeopleSection, CareerSection].map((S) => renderToStaticMarkup(createElement(S))).join(" ");
  const quiet = renderToStaticMarkup(createElement(QuietLanding));
  it.each(FEATURES)("both name %s", (f) => {
    expect(full).toMatch(f);
    expect(quiet).toMatch(f);
  });
  it.each(SOCIAL_ACCOUNTS)("both footers link to $label", ({ href, label }) => {
    for (const html of [quiet, renderToStaticMarkup(createElement(MarketingFooter))]) {
      expect(html).toContain(`href="${href}"`);
      expect(html).toContain(label);
    }
  });
  it("say a certificate is of completion, not a qualification", () => {
    expect(full).toMatch(/certificate of completion/);
    expect(full).toMatch(/isn&#x27;t an industry qualification/);
  });
});
