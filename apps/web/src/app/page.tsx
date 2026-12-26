import type { Metadata } from "next";
import { FullLanding } from "@/components/landing/FullLanding";
import { QuietLanding } from "@/components/landing/QuietLanding";
import { loadLandingChoice } from "@/server/marketing/landing";
import { brandMetadata } from "@/server/platform/brandMetadata";
import { publicPlans } from "@/server/billing/freePeriod";
import { freeUntilDay, launchGiftLine } from "@/domain/billing/plans";

const META: Metadata = {
  title: "WonderWorks — Your next opportunity is out there. Wonder finds it.",
  description: "Free courses with certificates, real jobs, internships and scholarships, communities, events and co-founders, in one account.",
};
export const generateMetadata = () => brandMetadata(META);

// Regenerated at most this often (owner, 2026-11-01: cut Vercel usage); saving the choice in the admin refreshes it at once.
export const revalidate = 3600;

/**
 * The landing page: the quiet one-page version (owner, 2026-11-07), or the full one kept as a backup, as an admin
 * chooses on Admin → Settings → App menus. The quiet one when the choice can't be read within 3 s.
 */
export default async function LandingPage() {
  // Both pages say until when it's free (or name the launch gift), and the full one shows prices once that's over.
  const [choice, config] = await Promise.all([
    Promise.race([loadLandingChoice(), new Promise<"quiet">((r) => setTimeout(() => r("quiet"), 3000))]),
    publicPlans(),
  ]);
  const freeUntil = freeUntilDay(config);
  const gift = launchGiftLine(config);
  if (choice !== "full") return <QuietLanding gift={gift} freeUntil={freeUntil} />;
  return <FullLanding plans={config.plans} gift={gift} freeUntil={freeUntil} featured={config.launchGift?.on ? config.launchGift.plan : "pro"} />;
}
