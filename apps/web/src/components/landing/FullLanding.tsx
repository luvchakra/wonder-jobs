import { AccountDeletedNote } from "@/components/privacy/AccountDeletedNote";
import { MarketingNav } from "@/components/landing/MarketingNav";
import { ParallaxHero } from "@/components/landing/ParallaxHero";
import { CareerSection, EverydaySection, LearnSection, PeopleSection } from "@/components/landing/Everything";
import { FinalCTA, MarketingFooter } from "@/components/landing/Sections";
import { PricingSection } from "@/components/landing/Pricing";
import type { PaidPlanId, PlansConfig } from "@/domain/billing/plans";

/**
 * The full landing page (owner, 2026-12-27: "very up to date, compact … user friendly"): what a member can learn, find,
 * and who they can meet, in one short scroll. Shown at / when Admin → Settings → App menus → Landing page is set to Full
 * (server/marketing/landing.ts). The page (app/page.tsx, a server component) reads the plans and passes them in, so this
 * file never imports server code.
 */
export function FullLanding({ plans, gift = null, freeUntil = null, featured = "pro" }: { plans: PlansConfig["plans"]; gift?: string | null; freeUntil?: string | null; featured?: PaidPlanId }) {
  return (
    <div className="bg-white text-ink">
      <a href="#main" className="wj-sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[60] focus:rounded-full focus:bg-white focus:px-4 focus:py-2">
        Skip to content
      </a>
      <MarketingNav full pricing={!freeUntil} />
      <main id="main">
        <AccountDeletedNote />
        <ParallaxHero />
        <LearnSection />
        <CareerSection />
        <PeopleSection />
        <EverydaySection />
        {/* No plan or price is published while everything is free for everyone (owner, 2026-12-26); the footer says so. */}
        {!freeUntil && <PricingSection plans={plans} gift={gift} featured={featured} />}
        <FinalCTA />
      </main>
      <MarketingFooter freeUntil={freeUntil} />
    </div>
  );
}
