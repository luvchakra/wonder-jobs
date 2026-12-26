/**
 * The few quiet buttons a portfolio gives whoever is looking, each leading on into WonderWorks (owner, 2026-12-26: "give
 * any buttons … applicable to them and that can take them back to the overall portal … keep it subtle and useful").
 * What someone gets depends on who they are to the page's owner; the live page and the preview ask the same function.
 */
import { interestLabel } from "@/domain/skills/courseCatalogue";
import { topicsIn } from "@/domain/network/topics";
import { LEVEL, type PortfolioContent, type SectionId, type ViewerLevel } from "./portfolio";

export interface Way {
  label: string;
  href: string;
}
export interface Ways {
  /** Beside the name, and again beside "Get in touch". */
  hero: Way[];
  /** Under one section, about what it holds. */
  at: Partial<Record<SectionId, Way>>;
  /** After the page, before the comments. */
  end: Way[];
}

export interface Looking {
  level: ViewerLevel;
  signedIn: boolean;
  /** The owner's network profile, when this viewer may open it. */
  networkId?: string;
  /** Their conversation with the owner, for a connection. */
  messages?: string;
  /** Skill Up topics that have a course this viewer could open. */
  topics: readonly string[];
}

const EDITOR = "/app/network/portfolio";

export function waysFor(content: Pick<PortfolioContent, "sections">, v: Looking): Ways {
  if (v.level === LEVEL.self) return { hero: [{ label: "Edit my portfolio", href: EDITOR }], at: {}, end: [] };
  const ways: Ways = { hero: [], at: {}, end: [] };
  const profile = v.networkId && `/app/network/${encodeURIComponent(v.networkId)}`;
  if (profile && v.level === LEVEL.connection) {
    if (v.messages) ways.hero.push({ label: "Send a message", href: v.messages });
    ways.hero.push({ label: "View network profile", href: profile });
  } else if (profile) ways.hero.push({ label: "Connect on WonderWorks", href: profile });

  /** Under the first of these sections the page has that no other button took, else after the page. */
  const put = (way: Way, ...under: SectionId[]) => {
    const id = under.find((u) => !ways.at[u] && content.sections.some((s) => s.id === u));
    if (id) ways.at[id] = way;
    else ways.end.push(way);
  };
  // Courses on what this person is good at, when there are any; else on what they learned or like.
  const about = content.sections.filter((s) => s.id === "skills" || s.id === "courses" || s.id === "interests").sort((a, b) => Number(b.id === "skills") - Number(a.id === "skills"));
  const found = about.flatMap((s) => s.items.flatMap((i) => topicsIn(i.title)).filter((t) => v.topics.includes(t)).map((topic) => ({ topic, id: s.id })))[0];
  if (found) put({ label: `Courses on ${interestLabel(found.topic)}`, href: `/app/skill-up?topic=${found.topic}` }, found.id);
  else if (v.topics.length) put({ label: "Browse Skill Up courses", href: "/app/skill-up" }, "courses", "skills");
  put({ label: "Find communities", href: "/app/network/communities" }, "communities", "interests", "posts");

  if (v.level === LEVEL.connection) ways.end.push({ label: "See what's new in your network", href: "/app/network" });
  else if (v.level === LEVEL.public && v.signedIn) ways.end.push({ label: "Join the network", href: "/app/network/profile" });
  ways.end.push({ label: v.signedIn ? "My own portfolio" : "Create your own portfolio", href: EDITOR });
  if (!v.signedIn) ways.end.push({ label: "What is WonderWorks?", href: "/" });
  return ways;
}
