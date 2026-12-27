import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { FeatureList } from "@/components/landing/Features";
import { MarketingNav } from "@/components/landing/MarketingNav";
import { FinalCTA, MarketingFooter } from "@/components/landing/Sections";
import { brandMetadata } from "@/server/platform/brandMetadata";
import { publicFreeUntil } from "@/server/billing/freePeriod";

const META: Metadata = {
  title: "Features",
  description: "What you can do with WonderWorks: free courses, jobs, internships, teaching, scholarships, your network and communities, events, co-founders, a portfolio page, services, counsellors, and buying and selling.",
};
export const generateMetadata = () => brandMetadata(META);

// As the home page: the free day is read from the plans.
export const revalidate = 3600;

/** Every feature in a few plain words each. The home page is the short version. */
export default async function FeaturesPage() {
  const freeUntil = await publicFreeUntil();
  return (
    <div className="bg-white text-ink">
      <MarketingNav />
      <main id="main">
        <header className="mx-auto max-w-7xl px-4 pb-8 pt-24 sm:px-6 md:pt-28">
          <Link href="/" className="inline-flex items-center gap-1 text-[13px] font-medium text-ink-3 hover:text-ink">
            <ArrowLeft className="size-4" aria-hidden /> Home
          </Link>
          <h1 className="mt-3 max-w-3xl text-h1 font-semibold text-ink">What you can do with WonderWorks</h1>
          <p className="mt-3 max-w-2xl text-[16px] leading-relaxed text-ink-2">One free account for all of it. Use one part or many; what you save in each stays separate.</p>
        </header>
        <FeatureList />
        <FinalCTA />
      </main>
      <MarketingFooter freeUntil={freeUntil} />
    </div>
  );
}
