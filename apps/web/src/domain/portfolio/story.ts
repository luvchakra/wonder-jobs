/**
 * The first version of a portfolio (owner, 2026-12-25: "use AI in creating one basically a raw version of the portfolio,
 * and then based on the template selected, that raw version should get changed to that particular format"). It is words
 * and a suggested template, with no design: every template lays out the same words its own way.
 *
 * What it is written from is `storyFacts`: only entries the member shows, in sections everyone who may open the page can
 * see, without their name, email, links or phone. A model only proposes (`takeStory` checks every piece: a figure that
 * isn't in those facts, or an entry that isn't theirs, drops the piece); `ruleStory` makes one with no model at all.
 */
import { z } from "zod";
import { SECTION_IDS, buildPortfolio, maySee, LEVEL, orderOf, type CustomEntry, type PortfolioDraft, type PortfolioSources, type SectionId, type StoryNote } from "./portfolio";
import { factsOf } from "./facts";
import { TEMPLATES } from "./templates";

/** What writing a page changes in the draft. */
export type StoryPatch = Partial<Pick<PortfolioDraft, "tagline" | "about" | "offers" | "notes" | "closing" | "template" | "order" | "accent" | "font">> & { story: StoryNote };

const LEVEL_OF = { public: LEVEL.public, network: LEVEL.network, connections: LEVEL.connection } as const;
const USED: readonly SectionId[] = SECTION_IDS.filter((s) => s !== "links" && s !== "offers");

export interface StoryFacts {
  from: SectionId[];
  data: {
    headline: string;
    summary: string;
    statuses: string[];
    /** Counts the page itself shows ("8 years of experience"), so the words may use them. */
    counts: string[];
    sections: { section: SectionId; entries: { key: string; title: string; where?: string; when?: string; text?: string; points?: string[]; tags?: string[] }[] }[];
  };
}

const cut = (s: string | undefined, n: number) => (s && s.length > n ? `${s.slice(0, n).trimEnd()}…` : s);

/** The facts, from the page as those who may open it at all would see it, kept short: they are paid for by the word. */
export function storyFacts(d: PortfolioDraft, src: PortfolioSources, now = new Date()): StoryFacts {
  // The member's own earlier words about themselves are theirs to be written from; an earlier version's aren't facts.
  const page = buildPortfolio({ ...d, tagline: "", closing: "", notes: {}, offers: [], about: d.story ? "" : d.about }, src);
  const open = page.sections.filter((s) => USED.includes(s.id) && maySee(s.audience, LEVEL_OF[d.openTo]));
  const most: Partial<Record<SectionId, number>> = { skills: 25, experience: 6, work: 8, highlights: 10, courses: 10, posts: 4 };
  return {
    from: open.map((s) => s.id),
    data: {
      headline: page.headline,
      summary: cut(open.find((s) => s.id === "about")?.text, 1500) ?? "",
      statuses: page.statuses,
      counts: factsOf({ sections: open }, now).map((x) => `${x.n} ${x.label}`),
      sections: open.flatMap((s) =>
        s.items.length
          ? [{ section: s.id, entries: s.items.slice(0, most[s.id] ?? 8).map((i) => ({ key: i.key, title: cut(i.title, 220)!, ...(i.sub ? { where: i.sub } : {}), ...(i.when ? { when: i.when } : {}), ...(i.text ? { text: cut(i.text, 400) } : {}), ...(i.points?.length ? { points: i.points.slice(0, 5).map((p) => cut(p, 220)!) } : {}), ...(i.tags?.length ? { tags: i.tags.slice(0, 8) } : {}) })) }]
          : [],
      ),
    },
  };
}
/** Too little to write anything true from. */
export const nothingToTell = (f: StoryFacts) => !f.data.summary && !f.data.sections.some((s) => ["experience", "work", "education", "highlights", "skills", "courses"].includes(s.section));

/** Whether a section the words were written from has since been closed to some of those who open the page. */
export const storyOutgrown = (d: Pick<PortfolioDraft, "story" | "audience" | "openTo">): SectionId[] => (d.story?.from ?? []).filter((id) => !maySee(d.audience[id], LEVEL_OF[d.openTo]));

const Text = z.string().nullish().catch(null);
export const StoryReply = z.object({
  tagline: Text,
  about: Text,
  offers: z.array(z.object({ title: z.string(), text: z.string() })).nullish().catch(null),
  notes: z.array(z.object({ key: z.string(), text: z.string() })).nullish().catch(null),
  closing: Text,
  template: Text,
});
export type StoryReply = z.infer<typeof StoryReply>;

const figures = (s: string) => (s.match(/\d+(?:[.,]\d+)*/g) ?? []).map((n) => n.replace(/,/g, "").replace(/\.0+$/, ""));
const tidy = (s: string | null | undefined, n: number) => {
  const t = (s ?? "").replace(/[ \t]+/g, " ").replace(/\s*\n\s*\n\s*/g, "\n\n").trim();
  return t.length <= n ? t : "";
};
const entry = (id: string, title: string, detail: string): CustomEntry => ({ id, title, detail, url: "", image: "" });

/** The model's proposal, checked piece by piece against the facts it was given; null when nothing usable is left. */
export function takeStory(reply: StoryReply, f: StoryFacts, d: PortfolioDraft, at: string): StoryPatch | null {
  const known = new Set(figures(JSON.stringify(f.data)));
  // A figure nobody gave it, a link, an address or a leftover blank: that piece isn't used.
  const ok = (s: string) => !!s && figures(s).every((n) => known.has(n)) && !/https?:|www\.|\S@\S|\[[^\]]*\]|<[a-z/]/i.test(s);
  const keep = (s: string | null | undefined, n: number) => {
    const t = tidy(s, n);
    return ok(t) ? t : "";
  };
  const keys = new Set(f.data.sections.filter((s) => s.section === "experience" || s.section === "work").flatMap((s) => s.entries.map((e) => e.key)));
  const notes = Object.fromEntries((reply.notes ?? []).flatMap((n) => (keys.has(n.key) && keep(n.text, 400) ? [[n.key, keep(n.text, 400)]] : [])));
  const offers = (reply.offers ?? []).flatMap((o) => (keep(o.title, 60) && keep(o.text, 300) ? [[keep(o.title, 60), keep(o.text, 300)]] : [])).slice(0, 4);
  const tagline = keep(reply.tagline, 160);
  const about = keep(reply.about, 1600);
  if (!tagline && !about) return null;
  const t = TEMPLATES.find((x) => x.id === reply.template);
  return {
    tagline,
    about: about || d.about,
    offers: offers.map(([title, text], i) => entry(`s${i}`, title, text)),
    notes,
    closing: keep(reply.closing, 120),
    // It may suggest a look only for the first version; after that the member's choice stands.
    ...(t && !d.story ? { template: t.id, accent: "", font: "", order: orderOf(t.id) } : {}),
    story: { by: "ai", at, from: f.from },
  };
}

const has = (text: string, word: string) => new RegExp(`(^|[^\\p{L}\\p{N}])${word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^\\p{L}\\p{N}])`, "iu").test(text);

/**
 * A first version with no model: the member's own sentences, chosen and placed, never new ones. "What I do" is the
 * skills their work shows most often, each with the line of theirs that shows it.
 */
export function ruleStory(f: StoryFacts, d: PortfolioDraft, at: string): StoryPatch {
  const of = (id: SectionId) => f.data.sections.find((s) => s.section === id)?.entries ?? [];
  const lines = [...of("highlights").map((e) => e.title), ...[...of("work"), ...of("experience")].flatMap((e) => [...(e.points ?? []), ...(e.text ? [e.text] : [])])].filter((l) => l.length <= 300 && !l.endsWith("…"));
  const used = new Set<string>();
  const offers = of("skills")
    .map((s) => ({ skill: s.title, seen: lines.filter((l) => has(l, s.title)) }))
    .filter((s) => s.seen.length)
    .sort((a, b) => b.seen.length - a.seen.length)
    .flatMap(({ skill, seen }) => {
      const line = seen.find((l) => !used.has(l));
      if (!line) return [];
      used.add(line);
      return [entry("", skill, line)];
    })
    .slice(0, 3)
    .map((o, i) => ({ ...o, id: `s${i}` }));
  // The profile's opening sentence, when it's short enough to open the page; About then carries on from there.
  const first = (f.data.summary.match(/^[^\n]+?[.!?](?=\s|$)/)?.[0] ?? "").trim();
  const opens = !d.tagline && first.length >= 20 && first.length <= 140 && !f.data.summary.endsWith("…");
  const rest = f.data.summary.slice(first.length).trim();
  return { tagline: opens ? first : d.tagline, about: opens && rest ? rest : d.about, offers: offers.length > 1 ? offers : [], notes: d.story ? {} : d.notes, closing: d.closing, story: { by: "rules", at, from: f.from } };
}
