"use client";
import { WonderStarMark, WonderStarWord } from "@/wonderworks/brand/Logo";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import {
  Activity,
  ArrowLeft,
  Building2,
  ChevronDown,
  CreditCard,
  Database,
  GraduationCap,
  LayoutDashboard,
  Menu,
  Search,
  Settings,
  X,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/cn";

export interface AdminLink {
  href: string;
  label: string;
}
export interface AdminMenu {
  id: string;
  label: string;
  icon: LucideIcon;
  links: AdminLink[];
  /** The rail's section heading this menu starts (Data, Running, Accounts…); menus after it share it. */
  section?: string;
}

const LAKE = "/platform/jobs-lake";

/**
 * The WonderWorks admin rail (owner, 2026-11-02: "rename, reorganize, merge based on new design. make it generic
 * WonderWorks design, instead of jobs specific terms. keep the menus to minimum while not losing any function").
 * Overview also holds Feedback / complaints (what members and visitors wrote to us), Founding members (who carries the badge, and the rule for it) and AI usage (what WonderWorks AI costs by feature, its monthly limit and switches; owner, 2026-12-25). Three sections. Data: where listings come from (Sources), what they are (Listings), and who offers them
 * (Organisations: companies, schools, practices, organisers, shops). Learning: Skill Up's courses and
 * their tests (owner, 2026-12-23: "add section for managing courses") and how they're used (Analytics). Platform: keeping it running (Operations),
 * money (Billing) and settings. Pages that belong to another page are reached from it (SUB_PAGES), not the rail:
 * Add a source from Sources and Import, Storage limits from Databases; DDBs (each module's own data database) are under Sources. Alerts are on Health,
 * source credentials on Source keys, and the WorksLake protocol under Feature switches. Paths keep their old names (`/platform/jobs-lake/...`); only what people read changed.
 */
export const ADMIN_MENUS: AdminMenu[] = [
  {
    id: "overview",
    label: "Overview",
    icon: LayoutDashboard,
    links: [
      { href: LAKE, label: "Overview" },
      { href: `${LAKE}/feedback`, label: "Feedback / complaints" },
      { href: `${LAKE}/founding-members`, label: "Founding members" },
      { href: `${LAKE}/ask-wonder`, label: "AI usage" },
      { href: `${LAKE}/visitor-searches`, label: "Visitor searches" },
    ],
  },
  {
    id: "sources",
    section: "Data",
    label: "Sources",
    icon: Database,
    links: [
      { href: `${LAKE}/import`, label: "Import" },
      { href: `${LAKE}/sources`, label: "All sources" },
      { href: `${LAKE}/keys`, label: "Source keys" },
      { href: `${LAKE}/data-db`, label: "DDBs" },
      { href: `${LAKE}/search-coverage`, label: "Search coverage" },
    ],
  },
  {
    id: "listings",
    label: "Listings",
    icon: Search,
    links: [
      { href: `${LAKE}/jobs`, label: "Browse" },
      { href: `${LAKE}/quality`, label: "Quality" },
      { href: `${LAKE}/insights`, label: "Source insights" },
      { href: `${LAKE}/playground`, label: "Try a search" },
      { href: `${LAKE}/moderation`, label: "Moderation" },
    ],
  },
  {
    id: "organisations",
    label: "Organisations",
    icon: Building2,
    links: [
      { href: `${LAKE}/companies`, label: "Directory" },
      { href: "/platform/companies", label: "Verification" },
      { href: `${LAKE}/ratings`, label: "Ratings" },
      { href: "/platform/careers", label: "Our careers page" },
    ],
  },
  {
    id: "courses",
    section: "Learning",
    label: "Courses",
    icon: GraduationCap,
    links: [
      { href: `${LAKE}/courses`, label: "All courses" },
      { href: `${LAKE}/course-requests`, label: "Requests" },
      { href: `${LAKE}/course-sales`, label: "Sales & coupons" },
      { href: `${LAKE}/skill-up`, label: "Tests & exams" },
      { href: `${LAKE}/learning-analytics`, label: "Analytics" },
    ],
  },
  {
    id: "operations",
    section: "Platform",
    label: "Operations",
    icon: Activity,
    links: [
      { href: `${LAKE}/health`, label: "Health" },
      { href: `${LAKE}/runs`, label: "Runs" },
      { href: `${LAKE}/scheduler`, label: "Scheduler" },
      { href: `${LAKE}/databases`, label: "Databases" },
      { href: "/platform/jobs-apply", label: "WonderWorks helper" },
    ],
  },
  {
    id: "billing",
    label: "Billing",
    icon: CreditCard,
    links: [
      { href: "/platform/billing/payments", label: "Payments" },
      { href: "/platform/billing/plans", label: "Plans & features" },
      { href: "/platform/billing/prices", label: "Prices" },
      { href: "/platform/billing/api", label: "WorksLake API" },
      { href: "/platform/billing/history", label: "History" },
    ],
  },
  {
    id: "settings",
    label: "Settings",
    icon: Settings,
    links: [
      { href: `${LAKE}/branding`, label: "Branding" },
      { href: `${LAKE}/platform-keys`, label: "Platform keys" },
      { href: `${LAKE}/menus`, label: "App menus" },
      { href: `${LAKE}/notifications`, label: "Notifications" },
      { href: `${LAKE}/settings`, label: "Feature switches" },
    ],
  },
];

/** Pages reached from another page rather than the rail, and the rail link they sit under (it stays highlighted). */
export const SUB_PAGES: Record<string, string> = {
  [`${LAKE}/add`]: `${LAKE}/sources`,
  [`${LAKE}/storage`]: `${LAKE}/databases`,
  // Discounts change what a price charges, so they're reached from Prices (the Billing menu keeps 5 links with Payments).
  "/platform/billing/discounts": "/platform/billing/prices",
  // A reference page, reached from Feature switches, so Settings has room for Platform keys (owner, 2026-11-06).
  [`${LAKE}/protocols`]: `${LAKE}/settings`,
};

/** The page a path belongs to: the longest link that it is, or sits under. The Overview matches only itself. */
export function activeHref(pathname: string): string | undefined {
  for (const [sub, parent] of Object.entries(SUB_PAGES)) if (pathname === sub || pathname.startsWith(`${sub}/`)) return parent;
  let best: string | undefined;
  for (const m of ADMIN_MENUS)
    for (const l of m.links) {
      const hit =
        l.href === LAKE
          ? pathname === LAKE
          : pathname === l.href || pathname.startsWith(`${l.href}/`);
      if (hit && (!best || l.href.length > best.length)) best = l.href;
    }
  return best;
}

function Nav({
  pathname,
  onNavigate,
}: {
  pathname: string;
  onNavigate?: () => void;
}) {
  const current = activeHref(pathname);
  const currentMenu = ADMIN_MENUS.find((m) =>
    m.links.some((l) => l.href === current),
  )?.id;
  const [open, setOpen] = useState<Set<string>>(() => new Set());
  const toggle = (id: string) =>
    setOpen((s) =>
      s.has(id) ? new Set([...s].filter((x) => x !== id)) : new Set([...s, id]),
    );
  const row =
    "flex w-full items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-[13px] transition-colors";
  return (
    <nav aria-label="Admin" className="flex flex-col gap-0.5">
      {ADMIN_MENUS.map((m) => {
        const Icon = m.icon;
        const here = m.id === currentMenu;
        const heading = m.section ? (
          <p
            key={`${m.id}-section`}
            className="mt-4 mb-1 px-2.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-white/40"
          >
            {m.section}
          </p>
        ) : null;
        if (m.links.length === 1) {
          const l = m.links[0];
          return (
            <div key={m.id}>
              {heading}
              <Link
                href={l.href}
                onClick={onNavigate}
                aria-current={current === l.href ? "page" : undefined}
                className={cn(
                  row,
                  here
                    ? "bg-white/12 font-medium text-white"
                    : "hover:bg-white/6 hover:text-white",
                )}
              >
                <Icon className="size-4 shrink-0" aria-hidden />
                {m.label}
              </Link>
            </div>
          );
        }
        // The menu you're in stays open; the others open and close as you choose.
        const isOpen = here || open.has(m.id);
        return (
          <div key={m.id}>
            {heading}
            <button
              type="button"
              onClick={() => !here && toggle(m.id)}
              aria-expanded={isOpen}
              className={cn(
                row,
                here
                  ? "font-medium text-white"
                  : "hover:bg-white/6 hover:text-white",
              )}
            >
              <Icon className="size-4 shrink-0" aria-hidden />
              <span className="flex-1 text-left">{m.label}</span>
              <ChevronDown
                className={cn(
                  "size-3.5 shrink-0 transition-transform",
                  isOpen && "rotate-180",
                )}
                aria-hidden
              />
            </button>
            {isOpen && (
              <ul className="mb-1 ml-[18px] flex flex-col gap-0.5 border-l border-white/10 pl-3">
                {m.links.map((l) => (
                  <li key={l.href}>
                    <Link
                      href={l.href}
                      onClick={onNavigate}
                      aria-current={current === l.href ? "page" : undefined}
                      className={cn(
                        "block rounded-[8px] px-2.5 py-1.5 text-[13px] transition-colors",
                        current === l.href
                          ? "bg-white/12 font-medium text-white"
                          : "hover:bg-white/6 hover:text-white",
                      )}
                    >
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        );
      })}
    </nav>
  );
}

function Brand() {
  return (
    <Link href={LAKE} className="flex items-center gap-2.5">
      <span
        className="grid size-9 place-items-center rounded-[10px] bg-white"
        aria-hidden
      >
        <WonderStarMark className="h-6 w-auto" />
      </span>
      <span className="text-[15px]">
        <WonderStarWord dark /> <span className="font-semibold text-white">Admin</span>
      </span>
    </Link>
  );
}

/** The platform admin's chrome: one dark rail with every admin menu, on every admin page; a menu sheet on phones. */
export function AdminShell({
  actor,
  children,
}: {
  actor: string;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const [sheet, setSheet] = useState(false);
  // The way back to the app (owner, 2026-11-01), at the end of the menu list (owner, 2026-11-03).
  const back = (label: string, className?: string) => (
    <Link
      href="/app"
      className={cn(
        "flex items-center justify-center gap-2 rounded-[10px] bg-white px-3 text-[13px] font-semibold text-[#15132b] shadow-sm transition-colors hover:bg-brand-50",
        className,
      )}
    >
      <ArrowLeft className="size-4 shrink-0" aria-hidden />
      {label}
    </Link>
  );
  const footer = (
    <div className="border-t border-white/10 px-2 pt-4 text-[11px] text-white/55">
      <p className="truncate" title={actor}>
        Signed in as {actor}
      </p>
    </div>
  );
  return (
    <div className="flex min-h-dvh bg-bg">
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col gap-6 bg-[#15132b] px-3 py-5 text-white/80 lg:flex">
        <div className="px-2">
          <Brand />
        </div>
        <div className="flex-1 overflow-y-auto">
          <Nav pathname={pathname} />
        </div>
        {/* Back to WonderWorks at the sidebar's bottom, above who's signed in (owner, 2026-11-06: "move this button to
            bottom of sidebar"; it closed the menu list from 2026-11-03). */}
        <div className="mb-3 mt-3 px-2">{back("Back to WonderWorks", "py-2.5")}</div>
        {footer}
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 bg-[#15132b] text-white/80 lg:hidden">
          <div className="flex items-center justify-between px-4 py-3">
            <Brand />
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSheet((v) => !v)}
                aria-expanded={sheet}
                aria-label={sheet ? "Close menu" : "Open menu"}
                className="grid size-10 place-items-center rounded-[10px] hover:bg-white/10"
              >
                {sheet ? (
                  <X className="size-5" aria-hidden />
                ) : (
                  <Menu className="size-5" aria-hidden />
                )}
              </button>
            </div>
          </div>
          {sheet && (
            <div className="flex max-h-[75dvh] flex-col gap-4 overflow-y-auto px-3 pb-4">
              <Nav
                key={pathname}
                pathname={pathname}
                onNavigate={() => setSheet(false)}
              />
              {back("Back to WonderWorks", "py-2.5")}
              {footer}
            </div>
          )}
        </header>
        <main className="mx-auto w-full max-w-[1280px] flex-1 lg:mx-0 px-4 py-5 md:px-6 lg:px-8 lg:py-7">
          {children}
        </main>
      </div>
    </div>
  );
}
