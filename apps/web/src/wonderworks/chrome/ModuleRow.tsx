"use client";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { ChevronRight, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";
import { useModuleRow } from "@/lib/menus";
import { useSecondLayout, useUi } from "@/lib/ui";
import { useHydration } from "@/store/hydration";
import { useChromeSlots } from "./slots";
import { useModuleNav } from "./useModuleNav";
import { useNetworkMode } from "./networkMode";

/** Past this much scroll the icon row gives way to the chips; back above the lower mark, it opens again. */
const COLLAPSE_AT = 28;
const EXPAND_AT = 8;
/** The third UI's row (NotchRow), in px: a module's width, the space before the first (so the notch clears the rounded corner), and half the notch. */
const CELL = 76;
const EDGE = 34;
const NOTCH = 56;

/**
 * The second UI's module row (domain/platform/ui.ts), under the header on a module's Find page: the modules that are
 * open as round icons with their names (owner's mock, 2026-11-28: "use this for top portion"): plain circles, the
 * selected one solid accent inside an accent ring, and a chevron at the right edge while there are more to the right;
 * once the page scrolls it collapses into a sticky row of slim chips, the selected one solid. Picking
 * one does exactly what picking it in the module menu does (the same `select` the sidebar's Modules list uses).
 * Phones and tablets only: from 1024px the sidebar lists the modules. Nothing renders in the first UI.
 * Off for everyone until a platform admin turns it on (owner, 2026-12-29; Admin → Settings → App menus → Job type bar):
 * without it, the arrow beside Find's title opens the same choices.
 */
export function ModuleRow() {
  const second = useSecondLayout();
  const on = useModuleRow();
  // The third UI's row is the bottom bar's shape the other way up (NotchRow).
  const notched = useUi() === 3;
  const pathname = usePathname();
  const hydrated = useHydration((s) => s.hydrated);
  const onNetwork = useNetworkMode();
  const slots = useChromeSlots();
  const find = useModuleNav()[0];
  const { items } = slots.useSidebarModules?.() ?? { items: [] };
  const show = on && second && hydrated && !onNetwork && !!find && pathname === find.href && items.length > 1;
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    if (!show) return;
    let frame = 0;
    const read = () => {
      frame = 0;
      const y = window.scrollY;
      setCompact((was) => (was ? y > EXPAND_AT : y > COLLAPSE_AT));
    };
    const onScroll = () => {
      frame ||= requestAnimationFrame(read);
    };
    read();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [show]);
  // The selected module sits in the row's middle where the row can scroll that far (owner, 2026-11-28: "whatever is
  // selected, try to keep it in middle as much as possible"): on arrival at once, after a pick smoothly.
  const icons = useRef<HTMLDivElement>(null);
  const pills = useRef<HTMLUListElement>(null);
  const placed = useRef(false);
  const onId = items.find((m) => m.on)?.id;
  useEffect(() => {
    if (!show || !onId) return;
    const behavior: ScrollBehavior = placed.current && !window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "smooth" : "instant";
    for (const row of [icons.current, pills.current]) {
      const li = row?.querySelector<HTMLElement>(`[data-module="${CSS.escape(onId)}"]`);
      if (row && li) row.scrollTo({ left: li.offsetLeft - (row.clientWidth - li.offsetWidth) / 2, behavior });
    }
    placed.current = true;
  }, [show, onId]);
  // The header and this row are one surface: the header drops its own hairline while the row is under it (globals.css).
  useEffect(() => {
    if (!show) return;
    const root = document.documentElement;
    root.dataset.moduleRow = "";
    return () => {
      delete root.dataset.moduleRow;
    };
  }, [show]);
  // Whether the row has more to its right: the chevron at the edge shows it, and a tap moves along.
  const [more, setMore] = useState(false);
  useEffect(() => {
    const row = icons.current;
    if (!show || !row) return;
    const read = () => setMore(row.scrollLeft + row.clientWidth < row.scrollWidth - 8);
    read();
    row.addEventListener("scroll", read, { passive: true });
    window.addEventListener("resize", read);
    return () => {
      row.removeEventListener("scroll", read);
      window.removeEventListener("resize", read);
    };
  }, [show, items.length]);
  if (!show) return null;
  return (
    // Sticks under the header, and follows it up when the header slides away on scroll (useScrollBars).
    // The bar's place in the page never changes size: only the sheet inside it (data-module-bar) shrinks, over the page,
    // and the page scrolls on under the space it leaves. Were the page to move up as the row collapsed, the browser would
    // scroll back to hold its place, the row would open again, and the two would flicker (2026-12-06).
    <nav aria-label="Modules" style={{ top: "calc(var(--wj-top-h) - var(--wj-top-hidden, 0px))" }} className={cn("pointer-events-none sticky z-20 lg:hidden", notched ? "h-28" : "h-[6.5rem]")}>
      <div data-module-bar className={cn("pointer-events-auto absolute inset-x-0 top-0 overflow-hidden border-b border-line bg-surface/90 backdrop-blur transition-[height] duration-200 ease-out motion-reduce:transition-none", compact ? "h-[3.25rem]" : notched ? "h-28" : "h-[6.5rem]")}>
        {/* The third UI, scrolled: the pills' own sheet. Open, the sheet is drawn by NotchRow. */}
        {notched && <span aria-hidden className={cn("absolute inset-0 rounded-b-[26px] bg-surface", !compact && "hidden")} />}
        {/* The two rows cross-fade; only the one showing can be reached. The icons go quickly, so their names are never cut. */}
        <div ref={icons} inert={compact} aria-hidden={compact} className={cn("wj-scrollbar-none absolute inset-x-0 top-0 snap-x overflow-x-auto transition-opacity motion-reduce:transition-none", notched && "wj-notch-row h-full", compact ? "opacity-0 duration-100" : "opacity-100 duration-200")}>
          {notched ? (
            <NotchRow items={items} />
          ) : (
          <ul className="flex w-max px-2.5 pb-2">
          {items.map((m) => (
            <li key={m.id} data-module={m.id} className="shrink-0 snap-center">
              <button type="button" aria-pressed={m.on} onClick={m.select} className={cn("group flex w-[4.75rem] flex-col items-center gap-1.5 px-0.5 pt-1.5 text-[12px] leading-[1.2] text-ink transition-colors duration-150", m.on ? "font-semibold" : "font-normal")}>
                {/* A plain circle; the selected one is solid accent with a ring of the accent around it. */}
                <span className={cn("grid size-[3.25rem] place-items-center rounded-full transition-[box-shadow,transform,background-color] duration-150 group-active:scale-95", m.on ? "wj-module-on text-white" : "border border-line bg-surface-2 text-ink")}>
                  <m.icon aria-hidden className="size-6" strokeWidth={m.on ? 2 : 1.6} />
                </span>
                <span className="line-clamp-2 max-w-full text-center">{m.label}</span>
              </button>
            </li>
          ))}
          </ul>
          )}
        </div>
        {/* A hairline between the title's row and the modules, fading out at both ends (owner, 2026-12-23: "add a small
            divider here to separate the two sections"). Scrolled, the title's row slides away and the line goes with it. */}
        {notched && !compact && <span aria-hidden className="pointer-events-none absolute inset-x-4 top-0 h-px bg-gradient-to-r from-transparent via-brand-200 to-transparent md:inset-x-6" />}
        {/* More to the right: a tap moves the row along (the row itself scrolls by touch and keyboard, so this is for the pointer only). */}
        <button
          type="button"
          tabIndex={-1}
          aria-hidden
          onClick={() => icons.current?.scrollBy({ left: 228, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" })}
          className={cn("absolute right-0 top-0 flex w-9 justify-end bg-gradient-to-l from-surface from-55% to-transparent pr-1 text-ink-3 transition-opacity duration-150", notched ? "top-px h-[85px] items-start rounded-br-[26px] pt-[19px]" : "h-[4.25rem] items-center", more && !compact ? "opacity-100" : "pointer-events-none opacity-0")}
        >
          <ChevronRight className="size-5" strokeWidth={2} aria-hidden />
        </button>
        <ul ref={pills} inert={!compact} aria-hidden={!compact} className={cn("wj-scrollbar-none absolute inset-x-0 top-0 flex snap-x gap-2 overflow-x-auto px-4 py-2 transition-opacity duration-200 motion-reduce:transition-none", compact ? "opacity-100" : "opacity-0")}>
          {items.map((m) => (
            <li key={m.id} data-module={m.id} className="shrink-0 snap-center">
              <button type="button" aria-pressed={m.on} onClick={m.select} className={cn("inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-[13px] transition-colors duration-150", m.on ? "bg-brand-600 font-semibold text-white" : "bg-bg-soft font-normal text-ink")}>
                <m.icon aria-hidden className="size-4" strokeWidth={1.9} />
                {m.label}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </nav>
  );
}

/**
 * The third UI's modules (owner, 2026-12-23: "update the top bar to match the design of bottom bar"): the bottom bar
 * (NotchBar in MobileNav.tsx) the other way up. A white sheet with a curved notch in its lower edge holding the selected
 * module's raised round button; the others are plain icons over their names. The notch is part of what scrolls, so it
 * stays with its button; the sheet's rounded corners belong to the row itself (`wj-notch-row` in globals.css).
 */
function NotchRow({ items }: { items: { id: string; label: string; icon: LucideIcon; on: boolean; select: () => void }[] }) {
  const on = items.findIndex((m) => m.on);
  const at = EDGE + (on + 0.5) * CELL;
  return (
    <div className="relative w-max min-w-full">
      <div aria-hidden className="absolute inset-x-0 top-0 h-[var(--wj-notch-sheet)]">
        {on < 0 ? (
          <span className="absolute inset-0 bg-surface" />
        ) : (
          <>
            <span className="absolute inset-y-0 left-0 bg-surface" style={{ width: at - NOTCH + 1 }} />
            <span className="absolute top-0 bg-surface" style={{ left: at - NOTCH, width: NOTCH * 2, bottom: 49 }} />
            <svg viewBox="0 0 124 56" preserveAspectRatio="none" className="absolute bottom-0 h-[50px] text-surface" style={{ left: at - NOTCH, width: NOTCH * 2 }}>
              <path fill="currentColor" d="M0 56H4C17 56 22 49 25 38C30 19 44 8 62 8C80 8 94 19 99 38C102 49 107 56 120 56H124V0H0Z" />
            </svg>
            <span className="absolute inset-y-0 right-0 bg-surface" style={{ left: at + NOTCH - 1 }} />
          </>
        )}
      </div>
      <ul className="relative flex w-max" style={{ paddingInline: EDGE }}>
        {items.map((m) => (
          <li key={m.id} data-module={m.id} className="shrink-0 snap-center" style={{ width: CELL }}>
            <button type="button" aria-pressed={m.on} onClick={m.select} className={cn("group relative flex h-28 w-full flex-col items-center px-0.5 text-[11.5px] leading-[1.2]", m.on ? "pt-2 font-semibold text-brand-700" : "gap-1.5 pt-[18px] font-medium text-ink-3")}>
              {m.on ? (
                <>
                  <span className="flex h-[30px] w-[88px] items-center justify-center text-center">
                    <span className="line-clamp-2">{m.label}</span>
                  </span>
                  <span className="absolute left-1/2 top-[calc(var(--wj-notch-sheet)-32px)] grid size-[52px] -translate-x-1/2 place-items-center rounded-full bg-brand-600 text-white ring-[3px] ring-brand-300 transition-transform group-active:scale-95">
                    <m.icon aria-hidden className="size-6" strokeWidth={2} />
                  </span>
                </>
              ) : (
                <>
                  <m.icon aria-hidden className="size-6 shrink-0" strokeWidth={1.8} />
                  <span className="line-clamp-2 max-w-full text-center">{m.label}</span>
                </>
              )}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
