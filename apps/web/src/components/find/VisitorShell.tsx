"use client";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { VisitorBar } from "@/components/brand/VisitorBar";
import { Toaster } from "@/components/feedback/Toast";
import { findOpenToVisitors, visitorFindHref } from "@/domain/growth/visitorFind";
import { readUserCookie } from "@/lib/auth/browser";
import { cn } from "@/lib/cn";
import { isNotCounted, setNotCounted, takeCountChoice } from "@/lib/notCounted";
import { MODULES, isLive } from "@/modules/registry";
import { markHydrated } from "@/store/hydration";
import { VisitorFind } from "@/wonderworks/find/visitor";
import type { ModuleId } from "@/wonderworks/manifest";

const useBeforePaint = typeof window === "undefined" ? useEffect : useLayoutEffect;
const PLACES = MODULES.filter(isLive);

/**
 * The public Find's frame (/find): the logo, Create account and Sign in, a row of modules, and the module's own Find.
 * Someone signed in goes to Find inside the app; once the date has passed everyone goes to sign in. Both are decided in
 * the browser, so these pages stay the same for everyone and the server isn't woken to draw them.
 */
export function VisitorShell({ module, children }: { module: ModuleId; children: ReactNode }) {
  const row = useRef<HTMLElement>(null);
  const find = PLACES.find((m) => m.id === module)!.routes.find;
  const [notCounted, showNotCounted] = useState(false);
  useBeforePaint(() => {
    takeCountChoice(window.location.search);
    showNotCounted(isNotCounted());
    const inApp = `${find}${window.location.search}`;
    if (readUserCookie()) window.location.replace(inApp);
    else if (!findOpenToVisitors()) window.location.replace(`/sign-in?next=${encodeURIComponent(inApp)}`);
    markHydrated();
    // On a phone the row is wider than the screen: the module that's open is brought into it.
    const on = row.current?.querySelector<HTMLElement>("[aria-current]");
    if (on && row.current) row.current.scrollLeft = on.offsetLeft - 16;
  }, [find]);
  return (
    <div className="flex min-h-dvh flex-col bg-bg text-ink">
      <VisitorBar className="pt-2 lg:justify-start lg:gap-x-8 lg:px-8" signIn={`/sign-in?next=${encodeURIComponent(find)}`} signUp={`/sign-up?next=${encodeURIComponent(`/onboarding?next=${encodeURIComponent(find)}`)}`} />
      <nav ref={row} aria-label="What to find" className="relative mt-1 overflow-x-auto px-4 [scrollbar-width:none] md:px-6 lg:px-8">
        <ul className="flex w-max gap-1.5 py-1">
          {PLACES.map((m) => (
            <li key={m.id}>
              <Link
                href={visitorFindHref(m.id)}
                prefetch={false}
                aria-current={m.id === module ? "page" : undefined}
                className={cn("inline-flex min-h-10 items-center whitespace-nowrap rounded-full px-3.5 text-[13.5px] font-medium transition-colors", m.id === module ? "bg-brand-50 text-brand-700" : "text-ink-2 hover:bg-bg-soft")}
              >
                {m.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <main id="main" className="w-full max-w-[1400px] flex-1 px-4 pb-5 pt-5 md:pb-10 md:px-6 lg:px-8">
        {module === "cofounders" && <p className="-mt-2 mb-4 text-[13px] text-ink-3">People and teams on WonderWorks show once you sign in. Here you can search posts and startups from public sources.</p>}
        {notCounted && (
          <p className="-mt-2 mb-4 text-[13px] text-ink-3">
            Searches in this browser aren&apos;t counted.{" "}
            <button
              type="button"
              className="min-h-10 font-medium text-brand-700 underline"
              onClick={() => {
                setNotCounted(false);
                showNotCounted(false);
              }}
            >
              Count them
            </button>
          </p>
        )}
        <VisitorFind find={find}>{children}</VisitorFind>
      </main>
      <Toaster />
    </div>
  );
}
