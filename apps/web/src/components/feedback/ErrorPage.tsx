"use client";
import { useEffect } from "react";
import { WonderLogo } from "@/components/brand/WonderLogo";
import { Button } from "@/components/common/Button";
import { isStaleBuild } from "@/domain/platform/crash";
import { cn } from "@/lib/cn";
import { reportBrowserCrash } from "@/lib/crash";

/** What a member sees in place of a page that broke. `whole`: it fills the window, with nothing of the app around it. */
export function ErrorPage({ error, retry, whole, home = "/" }: { error: unknown; retry: () => void; whole?: boolean; home?: string }) {
  useEffect(() => reportBrowserCrash(error), [error]);
  // A tab left open across a release needs the new files, which only a reload brings.
  const again = () => (isStaleBuild(String(error)) ? window.location.reload() : retry());
  return (
    <div role="alert" className={cn("flex flex-col items-center justify-center gap-6 px-6 text-center", whole ? "min-h-dvh bg-bg" : "min-h-[60dvh]")}>
      {whole && <WonderLogo />}
      <div>
        <h1 className="text-h2 font-semibold text-ink">Something went wrong</h1>
        <p className="mt-2 text-[15px] text-ink-3">This page couldn&apos;t open. The problem is on our side.</p>
      </div>
      <div className="flex gap-2">
        <Button onClick={again}>Try again</Button>
        {/* A plain link: a fresh load, in case what broke is still in memory. */}
        <Button href={home} external variant="outline">
          Home
        </Button>
      </div>
    </div>
  );
}
