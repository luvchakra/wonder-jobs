"use client";
import { createContext, useContext, useState, type MouseEvent, type ReactNode } from "react";
import { Button } from "@/components/common/Button";
import { Modal } from "@/components/common/Modal";
import { isVisitorPath } from "@/domain/growth/visitorFind";

/**
 * Find for someone without an account (owner, 2026-12-29: ask for an account "only if there is a need for saving some
 * data or purchase some data"). The modules' own Find and cards are shown as they are; this wraps them and decides what a
 * press does. A listing opens its public page, an outside one its own site, and Share works. Save, and anything done on
 * WonderWorks itself (apply, book, RSVP, message), asks for an account first and comes back to that listing.
 */
const Visitor = createContext(false);
export const useVisitor = () => useContext(Visitor);

export type Press = { do: "let" } | { do: "open"; url: string; newTab?: boolean } | { do: "ask"; reason: string; next: string };

/** Where a listing opens inside the app, from its public page's address. */
export function inAppHref(page: string, fallback: string): string {
  const job = /^\/j\/([^/?#]+)/.exec(page);
  if (job) return `/app/jobs/${job[1]}`;
  const other = /^\/s\/([a-z]+)\/([^/?#]+)/.exec(page);
  return other ? `/app/network/listing/${other[1]}/${other[2]}` : fallback;
}

/**
 * What a press on the page does. `page`: the public address of the listing whose card was pressed (null outside a card);
 * `find`: this module's Find in the app, with the words searched, for a listing with no page of its own there.
 */
export function pressOf(p: { href: string | null; needsAccount: string | null; title: boolean; page: string | null; find: string }): Press {
  const next = p.page ? inAppHref(p.page, p.find) : p.find;
  if (p.needsAccount) return { do: "ask", reason: p.needsAccount, next };
  if (p.href === null) return { do: "let" };
  if (!p.href.startsWith("/") || p.href.startsWith("//") || isVisitorPath(p.href.split(/[?#]/)[0])) return { do: "let" };
  if (!p.href.startsWith("/app")) return { do: "open", url: p.href };
  if (p.title && p.page) return { do: "open", url: p.page, ...(p.page.startsWith("/") ? {} : { newTab: true }) };
  return { do: "ask", reason: "continue", next };
}

export function VisitorFind({ find, children }: { /** This module's Find in the app. */ find: string; children: ReactNode }) {
  const [ask, setAsk] = useState<{ reason: string; next: string } | null>(null);
  const onClickCapture = (e: MouseEvent<HTMLElement>) => {
    const at = e.target instanceof Element ? e.target : null;
    const link = at?.closest("a[href]") ?? null;
    const card = at?.closest("dialog") ? null : (at?.closest("[data-visitor-page]") ?? null);
    const words = document.querySelector<HTMLInputElement>("form input")?.value.trim();
    const press = pressOf({
      href: link?.getAttribute("href") ?? null,
      needsAccount: at?.closest("[data-needs-account]")?.getAttribute("data-needs-account") ?? null,
      title: !!link?.closest("h3"),
      page: card?.getAttribute("data-visitor-page") ?? null,
      find: words ? `${find}?search=${encodeURIComponent(words)}` : find,
    });
    // An outside link in a card opens by itself, without the card noting an application the visitor can't track.
    if (press.do === "let") {
      if (link && card) e.stopPropagation();
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    if (press.do === "ask") setAsk(press);
    // A full page load, so nothing kept for this visit is carried into the app.
    else if (press.newTab || e.metaKey || e.ctrlKey) window.open(press.url, "_blank", "noopener,noreferrer");
    else window.location.assign(press.url);
  };
  const go = (href: string) => () => window.location.assign(href);
  const next = ask?.next ?? find;
  return (
    <Visitor value={true}>
      <div onClickCapture={onClickCapture}>{children}</div>
      <Modal
        open={ask !== null}
        onClose={() => setAsk(null)}
        title="Create an account to continue"
        description={`It's free, and takes a minute. You need an account to ${ask?.reason ?? "continue"}.`}
        size="sm"
        footer={
          <div className="flex w-full flex-col gap-2">
            <Button full onClick={go(`/sign-up?next=${encodeURIComponent(`/onboarding?next=${encodeURIComponent(next)}`)}`)}>
              Create account
            </Button>
            <Button full variant="outline" className="h-auto min-h-11 whitespace-normal py-2" onClick={go(`/sign-in?next=${encodeURIComponent(next)}`)}>
              I already have an account — sign in
            </Button>
          </div>
        }
      >
        <p className="text-[13px] text-ink-3">You can keep searching without one.</p>
      </Modal>
    </Visitor>
  );
}
