import { AccountDeletedNote } from "@/components/privacy/AccountDeletedNote";
import { MarketingNav } from "@/components/landing/MarketingNav";
import { ParallaxHero } from "@/components/landing/ParallaxHero";
import { AgentSection, FinalCTA, JourneySection, MarketingFooter, SourceLogoStrip } from "@/components/landing/Sections";
import { ContactSection } from "@/components/landing/Showcase";
import { CareerSection, LearnSection, PeopleSection } from "@/components/landing/Everything";
import { KindsSection } from "@/components/landing/Kinds";
import { PricingSection } from "@/components/landing/Pricing";
import type { PaidPlanId, PlansConfig } from "@/domain/billing/plans";

/**
 * The full landing page, kept as a backup (owner, 2026-11-07: "keep the current landing page as backup that i can
 * activate later"): what WonderWorks is, what you can do with it (learn, meet people, find work), the kinds, how a search becomes an application, the price, the contact
 * form. Shown at / when Admin → Settings → App menus → Landing page is set to Full (server/marketing/landing.ts). The
 * page (app/page.tsx, a server component) reads the plans and passes them in, so this file never imports server code.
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
        <PeopleSection />
        <CareerSection />
        <SourceLogoStrip />
        <KindsSection />
        <AgentSection />
        <JourneySection />
        {/* No plan or price is published while everything is free for everyone (owner, 2026-12-26); the footer says so. */}
        {!freeUntil && <PricingSection plans={plans} gift={gift} featured={featured} />}
        <FinalCTA />
        <ContactSection />
      </main>
      <MarketingFooter freeUntil={freeUntil} />
    </div>
  );
}
