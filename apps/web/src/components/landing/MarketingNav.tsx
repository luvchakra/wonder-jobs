"use client";
import { useEffect, useState } from "react";
import { Menu, X } from "lucide-react";
import { WonderLogo } from "@/components/brand/WonderLogo";
import { Button } from "@/components/common/Button";
import { VISITOR_HOME, findOpenToVisitors } from "@/domain/growth/visitorFind";
import { cn } from "@/lib/cn";

// A few links; the rest are in the footer.
const LINKS: { href: string; label: string }[] = [
  { href: "/features", label: "Features" },
  { href: "/courses", label: "Courses" },
  // The help center is for signed-in accounts (WJ-309); signed-out visitors reach a person instead.
  { href: "/contact", label: "Contact" },
];

/** Find without an account, while it is open (until 31 March 2027). */
const FIND = { href: VISITOR_HOME, label: "Find" };
/** The full landing page's own section, linked only while that page is the one in use. */
const PRICING = { href: "/#pricing", label: "Pricing" };

export function MarketingNav({ full = false, pricing = true }: { /** Whether the full page shows its pricing section now. */ pricing?: boolean; /** On the full landing page: its sections are linked too. */ full?: boolean } = {}) {
  const links = [...(findOpenToVisitors() ? [FIND] : []), ...LINKS, ...(full && pricing ? [PRICING] : [])];
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return (
    // `top` follows the install banner (WJ-301) while it's on screen, so the banner never sits under this bar.
    <header style={{ top: "var(--wj-install-offset, 0px)" }} className={cn("fixed inset-x-0 z-50 transition-colors", scrolled || open ? "bg-white/80 shadow-xs backdrop-blur-md" : "bg-transparent")}>
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
        <WonderLogo className="min-w-0 shrink" />
        <nav aria-label="Marketing" className="hidden items-center gap-7 lg:flex">
          {links.map((l) => (
            <a key={l.href} href={l.href} className="whitespace-nowrap text-[13.5px] font-medium text-ink-2 transition-colors hover:text-ink">
              {l.label}
            </a>
          ))}
        </nav>
        <div className="hidden items-center gap-2 lg:flex">
          <Button href="/sign-in" variant="ghost" size="sm">
            Sign in
          </Button>
          <Button href="/sign-up" variant="dark" size="sm" className="rounded-full px-4">
            Get Started
          </Button>
        </div>
        <button type="button" className="flex size-10 shrink-0 items-center justify-center rounded-full text-ink lg:hidden" aria-expanded={open} aria-label={open ? "Close menu" : "Open menu"} onClick={() => setOpen((v) => !v)}>
          {open ? <X className="size-5" aria-hidden /> : <Menu className="size-5" aria-hidden />}
        </button>
      </div>
      {open && (
        <div className="border-t border-line bg-white/95 px-4 pb-5 pt-2 lg:hidden">
          <nav aria-label="Marketing" className="flex flex-col">
            {links.map((l) => (
              <a key={l.href} href={l.href} onClick={() => setOpen(false)} className="py-3 text-[15px] font-medium text-ink-2">
                {l.label}
              </a>
            ))}
          </nav>
          <div className="mt-3 flex gap-2">
            <Button href="/sign-in" variant="outline" full>
              Sign in
            </Button>
            <Button href="/sign-up" variant="dark" full>
              Get Started
            </Button>
          </div>
        </div>
      )}
    </header>
  );
}
