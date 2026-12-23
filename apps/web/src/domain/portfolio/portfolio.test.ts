import { describe, expect, it } from "vitest";
import { EMPTY_DNA, type CareerDNA } from "@/domain/career/types";
import { buildPortfolio, careerSources, cleanDraft, defaultDraft, interestSources, LEVEL, orderOf, portfolioHash, safeUrl, SECTION_IDS, slugProblem, slugify, visibleTo, type PortfolioDraft, type PortfolioSources } from "./portfolio";
import { ACCENTS, CATEGORIES, ON_ACCENT, suggestedTemplate, TEMPLATES } from "./templates";

const P = "USER_PROVIDED" as const;
const dna: CareerDNA = {
  ...EMPTY_DNA,
  name: "Asha Rao",
  headline: "Product designer",
  skills: [{ name: "Figma", level: 4 }],
  industries: ["Education"],
  history: {
    contact: { email: "asha@example.com", phone: "+91 98765 43210", location: "Pune", linkedinUrl: "linkedin.com/in/asha", websiteUrl: "javascript:alert(1)", addressLine1: "12 Hidden Lane", postalCode: "411001" },
    summary: "I design things.",
    experience: [{ id: "e1", employer: "Acme", title: "Designer", startDate: "2022-04", current: true, bullets: [{ id: "b1", text: "Raised sign-ups by 32%", provenance: P }, { id: "b2", text: "Ran research", provenance: P }], provenance: P }],
    education: [{ id: "d1", institution: "NID", degree: "B.Des", honors: ["Gold medal"], provenance: P }],
    certifications: [], projects: [], publications: [], researchInterests: [],
  },
};
const { industries: _i, ...head } = careerSources(dna);
void _i;
const src: PortfolioSources = { ...head, hasPhoto: true, onNetwork: true, items: { ...head.items, communities: [{ key: "com:1", title: "Design Pune", auto: true }], interests: interestSources({ industries: ["Education"], research: [], learning: ["Marketing"], modules: { events: { saved: 1, responses: 0, searches: ["pottery"] }, therapists: { saved: 4, responses: 1, searches: ["anxiety"] }, marketplace: { saved: 1, responses: 0, searches: ["used phone"] } } }) } };
const base = defaultDraft(src);
const page = (d: Partial<PortfolioDraft> = {}) => buildPortfolio(cleanDraft({ ...base, ...d }, base), src);
const section = (c: ReturnType<typeof page>, id: string) => c.sections.find((s) => s.id === id);

describe("what a portfolio shows", () => {
  it("never carries the phone or address, and the email only once it is turned on", () => {
    const all = JSON.stringify(page({ audience: Object.fromEntries(SECTION_IDS.map((s) => [s, "public"])) as PortfolioDraft["audience"] }));
    expect(all).not.toMatch(/98765|Hidden Lane|411001|asha@example|javascript/);
    expect(JSON.stringify(page({ on: ["link:email"] }))).toContain("mailto:asha@example.com");
  });

  it("leaves a hidden section and a turned-off entry out of the page altogether", () => {
    const c = page({ audience: { ...base.audience, experience: "hidden" }, off: ["skill:figma"] });
    expect(section(c, "experience")).toBeUndefined();
    expect(section(c, "skills")).toBeUndefined();
    expect(JSON.stringify(c)).not.toContain("Figma");
  });

  it("gives each viewer only the sections open to them", () => {
    const c = page({ audience: { ...base.audience, education: "connections" } });
    const ids = (l: 0 | 1 | 2 | 3) => visibleTo(c, l).sections.map((s) => s.id);
    expect(ids(LEVEL.public)).not.toContain("education");
    expect(ids(LEVEL.public)).not.toContain("communities");
    expect(ids(LEVEL.network)).toContain("communities");
    expect(ids(LEVEL.network)).not.toContain("education");
    expect(ids(LEVEL.connection)).toContain("education");
  });

  it("says an achievement once: not again under its job, unless fewer people see the achievements", () => {
    expect(section(page(), "highlights")!.items.map((i) => i.title)).toEqual(["Gold medal", "Raised sign-ups by 32%"]);
    expect(section(page(), "experience")!.items[0].points).toEqual(["Ran research"]);
    const narrow = page({ audience: { ...base.audience, highlights: "connections" } });
    expect(section(narrow, "experience")!.items[0].points).toEqual(["Raised sign-ups by 32%", "Ran research"]);
  });

  it("suggests interests from what the member does, off until chosen, and never from Therapists or shopping", () => {
    expect(section(page(), "interests")!.items.map((i) => i.title)).toEqual(["Education", "Marketing"]);
    expect(section(page({ on: ["int:pottery"], interests: ["Chess"] }), "interests")!.items.map((i) => i.title)).toEqual(["Chess", "Education", "Marketing", "Pottery"]);
    expect(JSON.stringify(src.items.interests)).not.toMatch(/anxiety|therap|phone/i);
  });

  it("is the same page, with the same hash, after a trip through storage that reorders keys", () => {
    const d = cleanDraft(base, base);
    const back = cleanDraft(JSON.parse(JSON.stringify(Object.fromEntries(Object.entries(d).reverse()))), base);
    const again = JSON.parse(JSON.stringify(src)) as PortfolioSources;
    expect(portfolioHash(buildPortfolio(back, again), back)).toBe(portfolioHash(buildPortfolio(d, src), d));
    expect(portfolioHash(buildPortfolio(d, src), { ...d, openTo: "network" })).not.toBe(portfolioHash(buildPortfolio(d, src), d));
  });
});

describe("cleaning a draft", () => {
  it("falls back to fewer people, never more", () => {
    const d = cleanDraft({ ...base, audience: { about: "everybody" }, openTo: "world", indexable: true }, base);
    expect(d.audience.about).toBe("hidden");
    expect(d.openTo).toBe("connections");
    expect(d.indexable).toBe(false);
  });
  it("keeps every section once, and gives entries ids that don't clash", () => {
    const d = cleanDraft({ ...base, order: ["skills", "skills", "nope"], work: [{ id: "x", title: "A" }, { id: "x", title: "B", image: "../etc" }] }, base);
    expect([...d.order].sort()).toEqual([...SECTION_IDS].sort());
    expect(d.order[0]).toBe("skills");
    expect(new Set(d.work.map((w) => w.id)).size).toBe(2);
    expect(d.work[1].image).toBe("");
  });
  it("takes only web addresses, and page addresses that can be one", () => {
    expect(safeUrl("github.com/asha")).toBe("https://github.com/asha");
    for (const bad of ["javascript:alert(1)", "data:text/html,x", "https://u:p@evil.com", "nope", 4]) expect(safeUrl(bad)).toBe("");
    expect(slugify("Ásha  Rao!")).toBe("asha-rao");
    expect(slugProblem("asha-rao")).toBe("");
    for (const bad of ["", "ab", "-ab", "a b c", "admin"]) expect(slugProblem(bad)).not.toBe("");
  });
});

describe("templates", () => {
  const lum = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const ratio = (a: string, b: string) => {
    const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
    return (x + 0.05) / (y + 0.05);
  };
  it("every kind of person has three, each with its own id and every section in its order", () => {
    for (const c of CATEGORIES) expect(TEMPLATES.filter((t) => t.category === c.id)).toHaveLength(3);
    expect(new Set(TEMPLATES.map((t) => t.id)).size).toBe(TEMPLATES.length);
    for (const t of TEMPLATES) expect([...orderOf(t.id)].sort()).toEqual([...SECTION_IDS].sort());
  });
  it("text reads clearly (4.5:1) in every template with every colour", () => {
    for (const t of TEMPLATES) {
      const { bg, panel, ink, muted, mode } = t.palette;
      for (const on of [bg, panel]) {
        for (const text of [ink, muted, ...Object.values(ACCENTS).map((a) => a[mode])]) expect(ratio(text, on), `${t.id} ${text} on ${on}`).toBeGreaterThanOrEqual(4.5);
      }
      for (const a of Object.values(ACCENTS)) expect(ratio(ON_ACCENT[mode], a[mode])).toBeGreaterThanOrEqual(4.5);
    }
  });
  it("starts from what the profile says", () => {
    expect(suggestedTemplate({ headline: "Product Designer", experience: 2, education: 1 })).toBe("gallery");
    expect(suggestedTemplate({ headline: "", experience: 0, education: 1 })).toBe("campus");
    expect(suggestedTemplate({ headline: "Operations manager", experience: 3, education: 1 })).toBe("executive");
  });
});
