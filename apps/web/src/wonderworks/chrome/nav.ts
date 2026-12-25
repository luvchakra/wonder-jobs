import { Bookmark, CalendarCheck, CalendarClock, CalendarHeart, GraduationCap, Handshake, IdCard, LayoutList, LifeBuoy, Search, Sparkles, UserRound, Users, type LucideIcon } from "lucide-react";
import type { ModuleManifest } from "@/wonderworks/manifest";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Whether this item is the current page — defaults to the href and anything under it. */
  match?: (pathname: string) => boolean;
}

/** A match for a page and everything under it. */
export const under = (...paths: string[]) => (p: string) => paths.some((x) => p === x || p.startsWith(`${x}/`));

export const RESOURCES_NAV: NavItem[] = [
  // Signed-in accounts only (WJ-309). Signed-out visitors get sign-in, password reset and Contact us instead.
  { href: "/help", label: "Help & Guide", icon: LifeBuoy },
];

export function isActivePath(pathname: string, item: NavItem) {
  return item.match ? item.match(pathname) : pathname === item.href || pathname.startsWith(item.href + "/");
}

/* ------------------------------------------------------------------ WonderWorks modules (docs/WONDERWORKS_PLATFORM.md §4.1) */

const PIPELINE_ICONS: Record<string, LucideIcon> = { LayoutList, Handshake, CalendarCheck, CalendarClock, CalendarHeart };
// The pages under You that belong to every module (account, settings, workspaces), so opening one keeps the module's tabs.
const SHARED_YOU = ["/app/career-dna", "/app/recruiters", "/app/resume-studio", "/app/settings", "/app/automation", "/app/hiring", "/app/profile", "/app/notifications"];

type Tab = keyof ModuleManifest["routes"];

/**
 * A module's places: WonderWorks' Find, Saved and You, the module's own Pipeline tab (its label and icon from the
 * manifest), and the two that are the same page in every module: Network (owner, 2026-11-20), where members connect with
 * each other, and Skill Up (owner, 2026-12-23: "just below the network, can you add an option for skills up"), the courses. By default each tab is its own page, and You also holds the module's company pages
 * and the pages every module shares (account, settings, workspaces). A module may set its own match for any of its own
 * tabs (`undefined`: the tab's route and anything under it).
 */
export const NETWORK_HREF = "/app/network";
export const NETWORK_TAB: NavItem = { href: NETWORK_HREF, label: "Network", icon: Users };
/**
 * With Find, Network (communities included) and Skill Up, one of the product's core places (owner, 2026-12-23: "interlink
 * find, communities, courses and portfolio … make these as core features"): the same page in every module, in the sidebar's
 * top group and, on a phone, in the account menu. Not a place of the bottom bar. Communities have no entry of their own
 * (owner, 2026-12-24: "network and communities are actually the same feature"): they are the first icon on Network's page.
 */
export const PORTFOLIO_TAB: NavItem = { href: `${NETWORK_HREF}/portfolio`, label: "Portfolio", icon: IdCard };
/** Skill Up: WonderWorks' courses, the same page in every module. Below Network in the sidebar, the middle of the bottom bar. */
export const SKILL_UP_HREF = "/app/skill-up";
export const SKILL_UP_TAB: NavItem = { href: SKILL_UP_HREF, label: "Skill Up", icon: GraduationCap };
/**
 * Ask Wonder, one tap from every page (owner, 2026-12-25: "can you make this feature more accessible"): its own entry in the
 * sidebar, a round button above a phone's bottom bar, and ⌘K / Ctrl+K. The same page in every module.
 */
export const ASK_HREF = "/app/ask";
export const ASK_TAB: NavItem = { href: ASK_HREF, label: "Ask Wonder", icon: Sparkles };
/** The places that belong to no module: on them the Modules list marks none (owner, 2026-12-25: "why part time job is selected by default"). */
export const onSharedPlace = (pathname: string) => under(ASK_HREF, NETWORK_HREF, SKILL_UP_HREF)(pathname);
export function moduleTabs(m: Pick<ModuleManifest, "id" | "routes" | "pipeline">, match: Partial<Record<Tab, NavItem["match"]>> = {}): NavItem[] {
  const r = m.routes;
  const pick = (t: Tab, dflt: NavItem["match"]) => (t in match ? match[t] : dflt);
  const tabs: NavItem[] = [
    { href: r.find, label: "Find", icon: Search, match: pick("find", (p) => p === r.find || p.startsWith(`${r.find}/listing/`)) },
    { href: r.saved, label: "Saved", icon: Bookmark, match: pick("saved", (p) => p === r.saved) },
    NETWORK_TAB,
    SKILL_UP_TAB,
    { href: r.pipeline, label: m.pipeline.label, icon: PIPELINE_ICONS[m.pipeline.icon] ?? LayoutList, match: pick("pipeline", (p) => p === r.pipeline) },
    { href: r.you, label: "You", icon: UserRound, match: pick("you", (p) => p === r.you || p.startsWith(`${r.you}/`) || p.startsWith(`/app/m/${m.id}/company`) || p === "/app/runs" || under(...SHARED_YOU)(p)) },
  ];
  return tabs.map((t) => (t.match ? t : { href: t.href, label: t.label, icon: t.icon }));
}

/** The section (and its tabs) a page belongs to, when it belongs to one. */
export function sectionFor(pathname: string, sections: { title: string; items: NavItem[] }[]) {
  return sections.find((x) => x.items.some((i) => isActivePath(pathname, i)));
}

/** Network mode's way back (owner, 2026-11-22): the last app page outside Network, kept for this tab only. */
const RETURN_KEY = "wj.appReturn";
export function rememberAppPath(path: string) {
  if (!path.startsWith("/app") || path === NETWORK_HREF || path.startsWith(`${NETWORK_HREF}/`) || path.startsWith(`${NETWORK_HREF}?`)) return;
  try {
    sessionStorage.setItem(RETURN_KEY, path);
  } catch {
    // Storage blocked (a private window): the way back falls back to the module's first place.
  }
}
export function appReturnPath(fallback: string): string {
  try {
    const path = sessionStorage.getItem(RETURN_KEY);
    if (path && path.startsWith("/app") && !path.startsWith(NETWORK_HREF)) return path;
  } catch {
    // As above.
  }
  return fallback;
}
