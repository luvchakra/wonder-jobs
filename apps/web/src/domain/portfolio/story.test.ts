import { describe, expect, it } from "vitest";
import { EMPTY_DNA } from "@/domain/career/types";
import { careerSources, defaultDraft, type PortfolioDraft, type PortfolioSources } from "./portfolio";
import { factsOf, figureOf, yearsWorked } from "./facts";
import { ruleStory, storyFacts, storyOutgrown, StoryReply, takeStory } from "./story";

const P = "USER_PROVIDED" as const;
const { industries: _i, ...head } = careerSources({
  ...EMPTY_DNA,
  name: "Asha Rao",
  headline: "Product designer",
  skills: [{ name: "Figma", level: 4 }, { name: "Research", level: 4 }],
  history: {
    contact: { email: "asha@example.com", phone: "+91 98765 43210" },
    summary: "I design checkouts for small shops. Before that I ran a print studio.",
    experience: [{ id: "e1", employer: "Acme", title: "Designer", startDate: "2022-04", current: true, bullets: [{ id: "b1", text: "Raised sign-ups by 32% with Figma prototypes", provenance: P }, { id: "b2", text: "Ran Research with 40 shops", provenance: P }], provenance: P }],
    education: [], certifications: [], projects: [], publications: [], researchInterests: [],
  },
} as never);
void _i;
const src: PortfolioSources = { ...head, hasPhoto: false, onNetwork: false };
const base = defaultDraft(src);
const facts = (d: Partial<PortfolioDraft> = {}) => storyFacts({ ...base, ...d }, src, new Date("2026-12-25"));
const AT = "2026-12-25T10:00:00Z";
const take = (r: object) => takeStory(StoryReply.parse(r), facts(), base, AT);

describe("what a story is written from", () => {
  it("only sections everyone who opens the page sees, and no name, email or phone", () => {
    expect(JSON.stringify(facts().data)).toContain("Acme");
    expect(JSON.stringify(facts().data)).not.toMatch(/Asha|asha@|98765/);
    expect(JSON.stringify(facts({ audience: { ...base.audience, experience: "connections", highlights: "connections" } }).data)).not.toContain("Acme");
  });
  it("says so when a section it used is later closed", () => {
    const story = { by: "ai" as const, at: AT, from: ["about" as const, "experience" as const] };
    expect(storyOutgrown({ ...base, story })).toEqual([]);
    expect(storyOutgrown({ ...base, story, audience: { ...base.audience, experience: "hidden" } })).toEqual(["experience"]);
  });
});

describe("what is taken from the model", () => {
  const key = () => facts().data.sections.find((s) => s.section === "experience")!.entries[0].key;
  it("drops a figure nobody gave it, a link, and an entry that isn't theirs", () => {
    const p = take({ tagline: "I design checkouts.", about: "I raised sign-ups by 45%.", closing: "See https://x.com", notes: [{ key: key(), text: "Sign-ups rose 32%." }, { key: "exp:other", text: "Led a team." }], offers: [{ title: "Design", text: "For 900 shops." }] })!;
    expect(p).toMatchObject({ tagline: "I design checkouts.", about: base.about, closing: "", notes: { [key()]: "Sign-ups rose 32%." }, offers: [] });
  });
  it("is nothing at all when neither the opening nor About stands", () => {
    expect(take({ tagline: "Trusted by 500 firms", about: "" })).toBeNull();
  });
  it("suggests a look only the first time, and only one that exists", () => {
    expect(take({ tagline: "Hello", template: "gallery" })?.template).toBe("gallery");
    expect(take({ tagline: "Hello", template: "nope" })).not.toHaveProperty("template");
    expect(takeStory(StoryReply.parse({ tagline: "Hello", template: "gallery" }), facts(), { ...base, story: { by: "ai", at: AT, from: [] } }, AT)).not.toHaveProperty("template");
  });
});

it("without a model, every word is the member's own", () => {
  const p = ruleStory(facts(), base, AT);
  expect(p.tagline).toBe("I design checkouts for small shops.");
  expect(p.about).toBe("Before that I ran a print studio.");
  expect(p.offers!.map((o) => [o.title, o.detail])).toEqual([["Figma", "Raised sign-ups by 32% with Figma prototypes"], ["Research", "Ran Research with 40 shops"]]);
});

describe("figures", () => {
  it("counts overlapping jobs once and never guesses a missing date", () => {
    const now = new Date("2026-12-25");
    expect(yearsWorked(["Jan 2020 – Dec 2022", "Jun 2021 – Dec 2022"], now)).toBe(3);
    expect(yearsWorked([undefined, "Present"], now)).toBe(0);
    expect(factsOf({ sections: [] }, now)).toEqual([]);
  });
  it("picks the number a sentence is about, never a year", () => {
    expect(figureOf("Raised checkout success by 32% across 1,200 merchants")).toBe("32%");
    expect(figureOf("Won ₹4 crore in funding in 2023")).toBe("₹4 crore");
    expect(figureOf("Speaker at PyCon 2024")).toBeUndefined();
  });
});
