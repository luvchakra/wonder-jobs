"use client";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { Bell, Bot, ChartNoAxesColumn, Database, Download, KeyRound, LifeBuoy, LogOut, MessageSquarePlus, Puzzle, Sparkles, User } from "lucide-react";
import { EXTENSION_STORE_URL } from "@/content/extensionRelease";
import { useExtensionInstalled } from "@/lib/useExtensionInstalled";
import { cn } from "@/lib/cn";
import { FlipAvatar } from "./FlipAvatar";
import { useCareerStore } from "@/store/career";
import { useUIStore } from "@/store/ui";
import { useHydration } from "@/store/hydration";
import { useAuthStore } from "@/store/auth";
import { signOutEverywhere } from "@/lib/auth/browser";
import { flushRemote } from "@/store/remoteStorage";
import { useInstallPrompt } from "@/lib/pwa";
import { toast } from "@/components/feedback/Toast";
import dynamic from "next/dynamic";
// Ask Wonder's palette (and the intent parser behind it) loads the first time it's opened, not with every page.
const CommandPalette = dynamic(() => import("./CommandPalette").then((m) => m.CommandPalette), { ssr: false });
import { useSelectedModule } from "./useModuleNav";
import { useChromeSlots, type ChromeSlots } from "./slots";
import { ModuleMark } from "./ModuleMenu";
import { useNetworkMode } from "./networkMode";
import { ASK_TAB, NETWORK_HREF, PORTFOLIO_TAB, SKILL_UP_TAB } from "./nav";
import { NetworkIcon } from "@/wonderworks/brand/NetworkMark";
import { LeaveNetwork } from "./LeaveNetwork";
import { CreateButton } from "./CreateButton";
import { FeedbackLink, feedbackHref } from "./FeedbackLink";
import { NotificationBell } from "./NotificationBell";
import { MessagesLink, NetworkBar } from "@/components/network/NetworkBell";
import { useMediaQuery } from "@/lib/motion";
import { arrangeMenu } from "@/domain/navigation/menus";
import { useMenu } from "@/lib/menus";
import { usePathname } from "next/navigation";
import { useSecondLayout } from "@/lib/ui";
import { isActivePath } from "./nav";
import { useModuleNav } from "./useModuleNav";
import { useCloseMenu } from "./useCloseMenu";

function useOutside(ref: React.RefObject<HTMLElement | null>, onOut: () => void) {
  useEffect(() => {
    const h = (e: MouseEvent) => {
      // The phone's floating menu button and the sidebar's menu (both portalled over the page) handle their own clicks.
      if ((e.target as Element | null)?.closest?.("[data-menu-trigger]")) return;
      if (ref.current && !ref.current.contains(e.target as Node)) onOut();
    };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [ref, onOut]);
}

/**
 * The account controls: the avatar (the account menu) and, on phones and tablets, the bell (NotificationBell), plus ⌘K. Phones and tablets: a
 * bar across the top, with the module menu. From 1024px there is no top bar (owner, 2026-11-06: "remove the concept of
 * top navbar completely, bring the avatar and notifications in sidebar bottom left"): the sidebar lists the modules,
 * its foot holds the avatar and the name (`place="side"`), and the bell sits beside the logo at its top. Only one of the two renders at a time.
 */
export function TopBar({ place = "top" }: { place?: "top" | "side" }) {
  const wide = useMediaQuery("(min-width: 1024px)");
  const cmd = useUIStore((s) => s.commandOpen);
  const setCmd = useUIStore((s) => s.setCommandOpen);
  const slots = useChromeSlots();
  const onNetwork = useNetworkMode();
  const dna = useCareerStore((s) => s.dna);
  const menu = useUIStore((s) => s.menu);
  const setMenu = useUIStore((s) => s.setMenu);
  const profileOpen = menu !== null;
  const setProfileOpen = (v: boolean | ((open: boolean) => boolean)) => setMenu((typeof v === "function" ? v(profileOpen) : v) ? "top" : null);
  const hydrated = useHydration((s) => s.hydrated);
  const mode = useAuthStore((s) => s.mode);
  const userId = useAuthStore((s) => s.userId);
  const email = useAuthStore((s) => s.email);
  const displayName = dna.name || email?.split("@")[0] || "You";
  const selected = useSelectedModule();
  // The bell's Needs attention count and the career status come from the modules (Jobs: its applications), through the chrome's slots.
  const { careerStatus } = slots.useStatus(hydrated, selected);
  const { available: canInstall, promptInstall } = useInstallPrompt();
  const profileRef = useRef<HTMLDivElement>(null);
  useOutside(profileRef, () => setProfileOpen(false));
  useCloseMenu(profileOpen, () => setProfileOpen(false));

  // The second UI's header (domain/platform/ui.ts): the place's name as the title, the module as its context line.
  const second = useSecondLayout();
  const pathname = usePathname();
  const nav2 = useModuleNav();
  // Network's own page has its title only here below 1024px; every page under it but Portfolio has an <h1> of its own.
  const NetworkTitle = pathname === NETWORK_HREF || pathname.startsWith("/app/network/portfolio") ? "h1" : "p";
  const onAsk = isActivePath(pathname, ASK_TAB);
  const place2 = onAsk ? ASK_TAB : nav2.find((item) => isActivePath(pathname, item));
  // Find is every module's first place; only there does its title carry the module menu's down arrow (owner, 2026-12-06).
  const onFind = !!place2 && place2 === nav2[0];

  const onSkillUp = place2?.href === SKILL_UP_TAB.href;
  const name2 = place2?.label ?? "WonderWorks";
  const title2 = <p style={{ "--wj-title-em": emWidth(name2) } as React.CSSProperties} className={cn("wj-top-title truncate text-ink", name2.length > 9 && "wj-top-title-long")}>{name2}</p>;

  const menuConfig = useMenu("account");
  // Platform admins get an Admin link (the WorksLake portal); everyone else never sees it.
  const [isAdmin, setIsAdmin] = useState(false);
  useEffect(() => {
    if (mode !== "user") return;
    let alive = true;
    fetch("/api/admin/me", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { admin?: boolean } | null) => alive && setIsAdmin(!!d?.admin))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [mode, userId]);

  useEffect(() => {
    // The app mounts this twice (the top bar, and the sidebar's foot): only one listens, or each press would open
    // Ask Wonder and close it again.
    if (place !== "top") return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmd(!useUIStore.getState().commandOpen);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setCmd, place]);

  // One menu, opened from the avatar or the phone's floating button (then on the page itself, by the button).
  // In the second UI it sits above the header's second row (the module line is positioned too, and comes later).
  // Never taller than the screen: on a short one (a phone on its side) its list scrolls, and Sign out stays in view.
  const accountMenu = (
    <div role="menu" className={cn("flex max-h-[calc(100dvh-var(--wj-mobile-nav-h)-5.5rem)] w-60 flex-col rounded-[16px] border border-line bg-surface p-1.5 shadow-lg wj-animate-fade-up", menu === "fab" ? "fixed bottom-[calc(var(--wj-mobile-nav-h)+4rem)] right-4 z-50" : place === "side" ? "fixed bottom-20 left-4 z-50" : second ? "absolute right-0 top-12 z-50" : "absolute left-0 top-12 md:left-auto md:right-0")}>
      {/* Who's signed in, and their career status (from their applications). */}
      <div className="shrink-0 px-3 pb-2 pt-1.5">
        <p className="truncate text-[13px] font-semibold leading-tight text-ink">{displayName}</p>
        <p className="truncate text-[11px] leading-tight text-ink-3">{careerStatus}</p>
        {mode === "user" && email && <p className="mt-0.5 truncate text-[11px] text-ink-3">{email}</p>}
      </div>
      <div className="min-h-0 overflow-y-auto overscroll-contain">
        {[
          ...arrangeMenu(
            [
              // The account holder's own things; what Wonder works from is under You, the week's activity under Pipeline.
              { id: "account", href: "/app/profile", label: "Account", icon: User },
              // For phones: the sidebar has these two from 768px. Ask moved here from the page's foot (owner, 2026-12-29).
              { id: "ask", href: ASK_TAB.href, label: ASK_TAB.label, icon: ASK_TAB.icon, phone: true },
              // Communities are on Network, which the top bar opens.
              { id: "portfolio", href: PORTFOLIO_TAB.href, label: "My portfolio", icon: PORTFOLIO_TAB.icon, phone: true },
              // One tap from anywhere (signed-in accounts only); Plan & billing and Your data are on Account itself.
              ...(mode === "user"
                ? ([
                    { id: "api_keys", href: "/app/profile#jobslake-api", label: "API keys", icon: KeyRound },
                    { id: "notifications", href: "/app/settings/notifications", label: "Notifications", icon: Bell },
                  ] as const)
                : []),
              // Which AI writes Wonder's drafts (WonderWorks AI or the candidate's own key).
              { id: "ai_provider", href: "/app/settings/ai", label: "AI provider", icon: Sparkles },
              // How much Wonder does on its own: the level, a rule per action, schedules.
              { id: "automation", href: "/app/automation/settings", label: "Automation", icon: Bot },
              // The sidebar's Analytics, for phones (no sidebar there).
              { id: "analytics", href: "/app/analytics", label: "Analytics", icon: ChartNoAxesColumn },
              // The WonderWorks helper (owner, 2026-11-28: "for the extension, create quick link to install in menu").
              { id: "helper", href: "/extension", label: "Install browser helper", icon: Puzzle },
              { id: "help", href: "/help", label: "Get Help", icon: LifeBuoy },
              // About WonderWorks itself (owner, 2026-12-23); it carries the page they were on.
              { id: "feedback", href: feedbackHref(pathname), label: "Feedback / complaints", icon: MessageSquarePlus },
            ],
            // The order and hidden items a platform admin set for everyone (Admin → Settings → App menus).
            menuConfig,
          ),
          // Platform admins only, after the rest; never hidden from them.
          ...(isAdmin ? [{ id: "admin", href: "/platform/jobs-lake", label: "Admin", icon: Database }] : []),
        ].map((m) =>
          m.id === "helper" ? (
            <HelperLink key={m.id} onPick={() => setProfileOpen(false)} />
          ) : (
            <Link key={m.href} role="menuitem" href={m.href} onClick={() => setProfileOpen(false)} className={cn("flex items-center gap-2 rounded-[10px] px-3 py-2 text-sm text-ink-2 hover:bg-bg-soft hover:text-ink", "phone" in m && "md:hidden")}>
              <m.icon className="size-4" aria-hidden /> {m.label}
            </Link>
          ),
        )}
        {canInstall && (
          <button
            type="button"
            role="menuitem"
            onClick={async () => {
              setProfileOpen(false);
              const outcome = await promptInstall();
              if (outcome === "accepted") toast.success("Installing WonderWorks", "Find it on your home screen or app launcher.");
            }}
            className="flex w-full items-center gap-2 rounded-[10px] px-3 py-2 text-left text-sm text-ink-2 hover:bg-bg-soft hover:text-ink"
          >
            <Download className="size-4" aria-hidden /> Install app
          </button>
        )}
      </div>
      <div className="my-1 shrink-0 border-t border-line" />
      <button
        type="button"
        role="menuitem"
        onClick={async () => {
          setProfileOpen(false);
          // Send any still-debounced write (e.g. just-completed onboarding) while the session
          // is still valid — signOutEverywhere wipes this account's local copy immediately
          // after, so anything not yet on the server by then never arrives.
          await flushRemote(false);
          await signOutEverywhere(userId);
          // Full reload on purpose: drops every in-memory store before another account can sign in.
          // eslint-disable-next-line @next/next/no-location-assign-relative-destination
          window.location.href = "/";
        }}
        className="flex w-full shrink-0 items-center gap-2 rounded-[10px] px-3 py-2 text-left text-sm text-ink-2 hover:bg-bg-soft hover:text-ink"
      >
        <LogOut className="size-4" aria-hidden /> Sign out
      </button>
    </div>
  );

  // Pinned to the sidebar's bottom left (owner, 2026-11-06: "fix the avatar to bottom left, so rest of menus can go
  // behind it and scroll"): the sidebar's lists scroll under it.
  if (place === "side") {
    if (!wide) return null;
    return (
      <div className="sticky bottom-0 z-10 -mx-4 mt-auto flex shrink-0 flex-col gap-1 border-t border-line bg-surface px-4 py-2 [@media(max-height:760px)]:flex-row-reverse [@media(max-height:760px)]:items-center" ref={profileRef}>
        <FeedbackLink as="side" />
        <button type="button" aria-expanded={profileOpen} onClick={() => setProfileOpen((v) => !v)} className="flex w-full min-w-0 items-center gap-2.5 rounded-[12px] p-1.5 text-left hover:bg-bg-soft">
          <FlipAvatar name={displayName} />
          <span className="min-w-0">
            <span className="block truncate text-[13.5px] font-semibold leading-tight text-ink">{displayName}</span>
            <span className="block truncate text-[11.5px] leading-tight text-ink-3">{careerStatus}</span>
          </span>
          <span className="sr-only">Profile menu</span>
        </button>
        {/* Over the page, not inside the sidebar (whose scroll would clip it); data-menu-trigger keeps clicks in it from closing it first. */}
        {profileOpen && createPortal(<div data-menu-trigger>{accountMenu}</div>, document.body)}
        {cmd && <CommandPalette open onClose={() => setCmd(false)} />}
      </div>
    );
  }
  if (wide) return null;
  // The second UI (owner's mock, 2026-11-28: "use this for top portion"): the place's name large on the left with the
  // bar's icons, plain, on its right and the avatar in a thin ring. On Find
  // the title carries the module menu as a down arrow (owner, 2026-12-06); no other place shows it.
  if (second) {
    return (
      <header data-top-bar style={{ transform: "translateY(calc(var(--wj-top-hidden, 0px) * -1))" }} className="sticky top-0 z-30 h-[var(--wj-top-h)] border-b border-line bg-surface/90 px-4 pt-2 backdrop-blur transition-transform duration-200 ease-out motion-reduce:transition-none md:px-6 lg:hidden">
       <div className="flex h-11 items-center gap-0.5">
        <div className="min-w-0 flex-1">
          {onNetwork ? (
            <NetworkTitle className="wj-top-title wj-top-title-long truncate text-ink">
              <Link href={NETWORK_HREF} className="rounded-md hover:text-brand-700">
                My network
              </Link>
            </NetworkTitle>
          ) : (
            // The page keeps its own <h1>; this names the place it belongs to.
            // A long name ("Applications", "Connections") is set smaller, so it fits beside the icons on a phone (globals.css, wj-top-place).
            // Before it, the category's icon, on every place of the bottom bar and the pages under them (owner, 2026-12-29);
            // on Find it opens the module menu, as the down arrow after the title does (owner, 2026-12-06). Skill Up, the same
            // in every category, has its own icon there, the bottom bar's (owner, 2026-12-29).
            <div className="wj-top-place relative flex min-w-0 items-center gap-1">
              {onFind && hydrated && slots.FindMenu ? (
                <slots.FindMenu title={title2} />
              ) : (
                <>
                  {onSkillUp ? <span className="wj-top-mark mr-1 shrink-0"><ModuleMark icon={SKILL_UP_TAB.icon} /></span> : !onAsk && <CurrentModule ready={hydrated} />}
                  {title2}
                </>
              )}
            </div>
          )}
        </div>
        {/* The + (CreateButton), then Network. Wrapped: both network buttons carry the first UI's own flex order. */}
        <CreateButton />
        <div className="flex shrink-0">{onNetwork ? <LeaveNetwork /> : <OpenNetwork second />}</div>
        {onNetwork ? (
          <NetworkBar />
        ) : (
          <div className="wj-top-icons flex items-center gap-0.5">
            <MessagesLink />
            <NotificationBell />
          </div>
        )}
        <div className="relative ml-1.5" ref={profileRef}>
          {/* The avatar in a thin ring of its own, set off from the bar; an accent ring while its menu is open. */}
          <button type="button" aria-expanded={profileOpen} aria-label="Profile menu" onClick={() => setProfileOpen((v) => !v)} className="wj-top-avatar grid size-10 place-items-center rounded-full">
            <FlipAvatar name={displayName} />
          </button>
          {profileOpen && (menu === "fab" ? createPortal(<div data-menu-trigger>{accountMenu}</div>, document.body) : accountMenu)}
        </div>
       </div>
        {cmd && <CommandPalette open onClose={() => setCmd(false)} />}
      </header>
    );
  }
  return (
    <header data-top-bar style={{ transform: "translateY(calc(var(--wj-top-hidden, 0px) * -1))" }} className="wj-ui1 sticky top-0 z-30 flex h-16 lg:hidden items-center gap-1 border-b md:gap-3 border-line bg-surface/85 px-3 md:px-6 backdrop-blur transition-transform duration-300 ease-out motion-reduce:transition-none">
      {/* Phones (owner, 2026-10-29): the avatar on the left (it turns over to the WonderWorks mark now and then; there's no
          separate logo), the kind menu in the centre, the bell on the right. Tablet and desktop (owner, 2026-11-06: "design
          the tablet and desktop ui"): the sidebar already carries the logo, so the kind menu starts at the content's left
          edge and the bell and avatar sit together on the right, as desktop apps do. */}
      {/* From 1024px the sidebar lists the modules, so the menu leaves the top bar (its space stays, keeping the bell and
          avatar on the right). */}
      {/* Network is the same page in every module, so there the bar names it and the module menu steps aside (owner,
          2026-11-21: "move my network to top navbar"). */}
      <div className="order-[-1] flex min-w-0 flex-1 justify-center md:justify-start lg:hidden">
        {onNetwork ? (
          <NetworkTitle className="min-w-0 truncate text-[18px] font-bold text-ink">
            <Link href={NETWORK_HREF} className="rounded-md hover:text-brand-700">
              My network
            </Link>
          </NetworkTitle>
        ) : onAsk ? (
          // Every module's page too: the bar names it, not the module opened last. The page has its own <h1>.
          <p className="min-w-0 truncate text-[18px] font-bold text-ink">{ASK_TAB.label}</p>
        ) : hydrated && slots.FindMenu && <slots.FindMenu />}
      </div>

      {/* The bell opens Notifications, a page with two tabs: what happened, and what needs you (Needs attention, counted
          on the badge). Ask Wonder is in the sidebar, a phone's account menu, and ⌘K on a computer. */}
      {/* On My network the bar carries the network's own icons (owner, 2026-11-22): Messages, then a bell for invitations. */}
      {onNetwork ? (
        <NetworkBar />
      ) : (
        <div className="flex items-center gap-0.5">
          <MessagesLink />
          <NotificationBell />
        </div>
      )}

      <div className="relative order-[-3] md:order-none" ref={profileRef}>
        <button type="button" aria-expanded={profileOpen} aria-label="Profile menu" onClick={() => setProfileOpen((v) => !v)} className="flex items-center rounded-full p-1 hover:bg-bg-soft">
          <FlipAvatar name={displayName} />
        </button>
        {profileOpen && (menu === "fab" ? createPortal(<div data-menu-trigger>{accountMenu}</div>, document.body) : accountMenu)}
      </div>
      {/* Network mode's way out (owner, 2026-11-22): right of the avatar, back to Find (owner, 2026-12-29). */}
      {/* Outside network mode the same spot opens it (owner, 2026-11-22: "add network icon on the right of avatar icon
          when not in network mode"). */}
      {onNetwork ? <LeaveNetwork /> : <OpenNetwork />}
      {cmd && <CommandPalette open onClose={() => setCmd(false)} />}
    </header>
  );
}


/**
 * The account menu's link to the WonderWorks helper (the browser extension that fills employers' forms on a computer).
 * Not installed in this browser: "Install browser helper", straight to its Chrome Web Store listing once it has one,
 * else to /extension (the download and its steps). Installed: it says so, and opens /extension (its version and
 * updates). It asks the helper only while the menu is open.
 */
function HelperLink({ onPick }: { onPick: () => void }) {
  const installed = useExtensionInstalled(800);
  const row = "flex items-center gap-2 rounded-[10px] px-3 py-2 text-sm text-ink-2 hover:bg-bg-soft hover:text-ink";
  if (installed !== true && EXTENSION_STORE_URL)
    return (
      <a role="menuitem" href={EXTENSION_STORE_URL} target="_blank" rel="noopener noreferrer" onClick={onPick} className={row}>
        <Puzzle className="size-4" aria-hidden /> Install browser helper
      </a>
    );
  return (
    <Link role="menuitem" href="/extension" onClick={onPick} className={row}>
      <Puzzle className="size-4" aria-hidden />
      {installed === true ? (
        <>
          Browser helper <span className="ml-auto text-[11px] font-medium text-success-600">Installed</span>
        </>
      ) : (
        "Install browser helper"
      )}
    </Link>
  );
}

/** About how wide a name is in the bar's bold type, in em: wide letters, narrow ones, the rest. */
const emWidth = (name: string) => Math.round([...name].reduce((w, c) => w + (/[MWmw]/.test(c) ? 0.95 : /[fijlrtI \-]/.test(c) ? 0.38 : 0.66), 0) * 100) / 100;

/**
 * The category in use, left of the place's name: a label, not a button (Find, where it is changed, has the menu). It keeps
 * its room until the stored choice is read, so the name never moves. Not in Network or Ask Wonder, which are outside the
 * bottom bar and belong to no category.
 */
function CurrentModule({ ready }: { ready: boolean }) {
  const { useSidebarModules = noModules } = useChromeSlots();
  const now = useSidebarModules().items.find((m) => m.on);
  if (!ready) return <span aria-hidden className="wj-top-mark mr-1 shrink-0" />;
  if (!now) return null;
  return (
    <span role="img" aria-label={now.label} title={now.label} className="wj-top-mark mr-1 shrink-0">
      <ModuleMark icon={now.icon} />
    </span>
  );
}
const noModules: NonNullable<ChromeSlots["useSidebarModules"]> = () => ({ items: [], soon: 0 });

/** Opens network mode from the top bar, right of the avatar. Phones only; from 768px the sidebar lists Network. */
function OpenNetwork({ second = false }: { /** The second UI: one of the bar's plain icons. */ second?: boolean }) {
  if (second)
    return (
      <Link href={NETWORK_HREF} aria-label="Open my network" title="My network" className="wj-top-icon grid size-10 shrink-0 place-items-center rounded-full text-ink-2 hover:bg-bg-soft md:hidden">
        <NetworkIcon className="size-6" />
      </Link>
    );
  return (
    <Link href={NETWORK_HREF} aria-label="Open my network" title="My network" className="order-[-2] grid size-10 shrink-0 place-items-center rounded-full hover:bg-bg-soft md:hidden">
      <span aria-hidden className="grid size-8 place-items-center rounded-full border border-line bg-surface text-ink-2 shadow-sm">
        <NetworkIcon className="size-5" />
      </span>
    </Link>
  );
}
