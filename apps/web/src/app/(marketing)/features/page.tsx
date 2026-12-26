import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { MarketingNav } from "@/components/landing/MarketingNav";
import { ExtensionSection, FeatureGrid, FinalCTA, MarketingFooter, ProviderSection } from "@/components/landing/Sections";
import { ShowcaseSection } from "@/components/landing/Showcase";
import { ControlSection } from "@/components/landing/OutcomeSections";
import { CareerSection, LearnSection, PeopleSection } from "@/components/landing/Everything";
import { KindFeatures, PostingSection, SameEverywhere } from "@/components/landing/Kinds";
import { TrustSection } from "@/components/landing/TrustSection";
import { brandMetadata } from "@/server/platform/brandMetadata";
import { publicFreeUntil } from "@/server/billing/freePeriod";

const META: Metadata = {
  title: "Features",
  description: "Everything WonderWorks does: free courses, your network, communities and a portfolio page, and kind by kind: jobs, internships, teaching, talent and services, therapists, co-founders, events and a marketplace — what you can do in each, how it is tracked, and what is the same everywhere.",
};
export const generateMetadata = () => brandMetadata(META);

// As the home page: the free day is read from the plans.
export const revalidate = 3600;

/** Page two of two: every feature, stated plainly. Page one is the home page. */
export default async function FeaturesPage() {
  const freeUntil = await publicFreeUntil();
  return (
    <div className="bg-white text-ink">
      <MarketingNav />
      <main id="main">
        <header className="mx-auto max-w-7xl px-4 pb-4 pt-28 sm:px-6 md:pt-36">
          <Link href="/" className="inline-flex items-center gap-1 text-[13px] font-medium text-ink-3 hover:text-ink">
            <ArrowLeft className="size-4" aria-hidden /> Home
          </Link>
          <p className="wj-eyebrow mt-4 text-brand-700">Features</p>
          <h1 className="mt-3 max-w-3xl text-display font-semibold text-ink">
            Everything WonderWorks does, <span className="wj-gradient-text">plainly.</span>
          </h1>
          <p className="mt-5 max-w-2xl text-[17px] leading-relaxed text-ink-2">Courses to take, people to meet, and work, scholarships, help and things to find, all in one account. Real listings from real sources, the source named every time, and you decide what happens next.</p>
        </header>
        <LearnSection />
        <PeopleSection />
        <CareerSection />
        <KindFeatures />
        <SameEverywhere />
        <FeatureGrid />
        <ControlSection />
        <ExtensionSection />
        <ShowcaseSection />
        <ProviderSection />
        <PostingSection />
        <TrustSection />
        <FinalCTA />
      </main>
      <MarketingFooter freeUntil={freeUntil} />
    </div>
  );
}
