import type { MouseEvent } from "react";

/**
 * Links on a page that is only being previewed (owner, 2026-12-26: "even in this draft mode, allow the links to work").
 * The page's own menu scrolls the page inside `box`, not the window; anything else opens in a new tab, so a press never
 * leaves the editor. `ids` is what the page's ids start with there.
 */
export function followInside(e: MouseEvent, box: HTMLElement | null, ids: string): void {
  const a = (e.target as Element).closest?.("a");
  if (!a || !box?.contains(a) || e.defaultPrevented) return;
  const href = a.getAttribute("href") ?? "";
  if (!href.startsWith("#")) {
    if (!/^(https?:)?\//i.test(href)) return;
    e.preventDefault();
    window.open(a.href, "_blank", "noopener,noreferrer");
    return;
  }
  e.preventDefault();
  closeMenu(e);
  const id = href.slice(1);
  const to = box.querySelector<HTMLElement>(`#${CSS.escape(id)}`) ?? box.querySelector<HTMLElement>(`#${CSS.escape(ids + id)}`);
  if (!to) return;
  const nav = box.querySelector("nav");
  const bar = nav && getComputedStyle(nav).position === "sticky" ? nav.getBoundingClientRect().height : 0;
  const top = box.scrollTop + to.getBoundingClientRect().top - box.getBoundingClientRect().top - bar;
  box.scrollTo({ top, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  // The keyboard goes on from there, as it does after a link on any page.
  to.tabIndex = -1;
  to.style.outline = "none";
  to.focus({ preventScroll: true });
}

/** A phone's menu closes once something in it is chosen; left open it covers what it led to. */
export function closeMenu(e: MouseEvent): void {
  const a = (e.target as Element).closest?.("a");
  a?.closest("nav details")?.removeAttribute("open");
}
