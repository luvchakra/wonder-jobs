"use client";
import { ArrowRight } from "lucide-react";
import { ScrollReveal } from "@/components/common/ScrollReveal";
import { Button } from "@/components/common/Button";
import { FreeNotice } from "@/components/billing/FreeNotice";
import { SocialLinks } from "@/components/brand/SocialLinks";
import { WonderLogo } from "@/components/brand/WonderLogo";
import { HeroScene } from "./HeroScene";

/* ------------------------------------------------------------ final CTA */
export function FinalCTA() {
  return (
    <section id="cta" className="relative overflow-hidden bg-[#04061a] py-16 text-center text-white md:py-24" aria-labelledby="cta-title">
      <div className="absolute inset-0" aria-hidden>
        <HeroScene variant="night" id="cta" className="h-full w-full opacity-80" withFigure={false} />
        <div className="absolute inset-x-0 bottom-[-40%] mx-auto aspect-square w-[140%] rounded-full bg-[radial-gradient(circle_at_50%_0%,#3b7bff_0%,#1a1f5c_40%,transparent_70%)] opacity-70" />
        <div className="absolute inset-0 bg-gradient-to-b from-[#04061a]/60 via-transparent to-[#04061a]" />
      </div>
      <ScrollReveal className="relative mx-auto max-w-2xl px-4">
        <h2 id="cta-title" className="text-h1 font-semibold">
          Ready to find what&apos;s next?
        </h2>
        <p className="mt-4 text-[17px] text-white/75">Start a course, find a job, or meet someone to build with.</p>
        <Button href="/sign-up" size="xl" className="mt-8 rounded-full" iconRight={<ArrowRight className="size-4" aria-hidden />}>
          Get Started Free
        </Button>
        <p className="mt-4 text-[12px] text-white/60">Free, no card needed. Add it to your phone&apos;s home screen and it opens like an app.</p>
      </ScrollReveal>
    </section>
  );
}

/* --------------------------------------------------------------- footer */
const FOOTER: { title: string; links: { label: string; href: string }[] }[] = [
  {
    title: "Explore",
    links: [
      { label: "Features", href: "/features" },
      { label: "Courses", href: "/courses" },
      { label: "Browser helper", href: "/extension" },
    ],
  },
  {
    title: "Company",
    links: [
      { label: "About", href: "/about" },
      { label: "Contact us", href: "/contact" },
      { label: "Careers", href: "/careers" },
    ],
  },
  {
    title: "Account",
    links: [
      { label: "Sign in", href: "/sign-in" },
      { label: "Create account", href: "/sign-up" },
      { label: "Forgot password", href: "/forgot-password" },
    ],
  },
];

const LEGAL = [
  { label: "Privacy", href: "/privacy" },
  { label: "Terms", href: "/terms" },
  { label: "Cookies", href: "/cookies" },
  { label: "Security", href: "/security" },
];

export function MarketingFooter({ freeUntil = null }: { /** The last free day, while everything is free for everyone. */ freeUntil?: string | null } = {}) {
  return (
    <footer className="border-t border-line bg-white pt-10" aria-label="Footer">
      <div className="mx-auto grid max-w-7xl grid-cols-2 gap-8 px-4 sm:px-6 md:grid-cols-5">
        <div className="col-span-2">
          <WonderLogo />
          <p className="mt-2 text-[12px] text-ink-3">Find. Grow. Belong.</p>
          <p className="mt-4 max-w-xs text-[13px] leading-relaxed text-ink-3">Learn with free courses, meet people, and find work, scholarships and events from real sources, all in one place.</p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Button href="/sign-up" size="sm" className="rounded-full">
              Get started free
            </Button>
          </div>
          <SocialLinks className="mt-5" />
        </div>
        {FOOTER.map((c) => (
          <div key={c.title}>
            <p className="text-[13px] font-semibold text-ink">{c.title}</p>
            <ul className="mt-3 space-y-2">
              {c.links.map((l) => (
                <li key={l.label}>
                  <a href={l.href} className="inline-flex items-center gap-1.5 text-[13px] text-ink-3 hover:text-ink">
                    {l.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="mx-auto mt-8 flex max-w-7xl flex-col gap-3 border-t border-line px-4 py-6 text-[12px] text-ink-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="space-y-1">
          <p>© {new Date().getFullYear()} WonderWorks. All rights reserved.</p>
          {freeUntil && <FreeNotice until={freeUntil} feedbackHref="/contact" />}
        </div>
        <ul className="flex flex-wrap gap-x-5 gap-y-1" aria-label="Legal">
          {LEGAL.map((l) => (
            <li key={l.label}>
              <a href={l.href} className="hover:text-ink">
                {l.label}
              </a>
            </li>
          ))}
        </ul>
      </div>
    </footer>
  );
}
