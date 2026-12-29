"use client";
import { BAR_LOGO, WonderLogo } from "@/components/brand/WonderLogo";
import { Button } from "@/components/common/Button";
import { cn } from "@/lib/cn";

/**
 * The top bar of a page that works without an account (the public Find, a shared video): the logo, Sign in, and the way
 * to a new account. On a phone the logo is a little smaller and the button says "Sign up", so the three always fit side
 * by side; with the text enlarged or the page zoomed, the buttons go under the logo. Nothing is ever drawn over the rest.
 */
export function VisitorBar({ onHome, signIn, signUp, className }: { /** Instead of the home page. */ onHome?: () => void; signIn: string; signUp: string; className?: string }) {
  // Leaving is always a full page load, so nothing kept for this visit follows into an account.
  const leave = (href: string) => () => window.location.assign(href);
  const home = "flex min-h-11 min-w-0 max-w-full items-center";
  const logo = <WonderLogo href={null} size={BAR_LOGO} className="min-w-0 shrink" />;
  return (
    <header className={cn("flex flex-wrap items-center justify-between gap-x-2 gap-y-1 px-4 md:px-6", className)}>
      {onHome ? (
        <button type="button" aria-label="WonderWorks home" onClick={onHome} className={home}>
          {logo}
        </button>
      ) : (
        // eslint-disable-next-line @next/next/no-html-link-for-pages -- a full page load on purpose (above)
        <a href="/" aria-label="WonderWorks home" className={home}>
          {logo}
        </a>
      )}
      <div className="flex max-w-full flex-wrap items-center gap-1">
        <Button variant="ghost" size="sm" className="px-2" onClick={leave(signIn)}>
          Sign in
        </Button>
        <Button variant="dark" size="sm" className="rounded-full px-3.5" onClick={leave(signUp)}>
          <span className="min-[480px]:hidden">Sign up</span>
          <span className="hidden min-[480px]:inline">Create account</span>
        </Button>
      </div>
    </header>
  );
}
