import type { Metadata } from "next";
import { publicFreeUntil } from "@/server/billing/freePeriod";
import { MarketingPage } from "@/components/landing/MarketingPage";
import { brandMetadata } from "@/server/platform/brandMetadata";

const META: Metadata = { title: "Terms of service", description: "The terms for using WonderWorks." };
export const generateMetadata = () => brandMetadata(META);

// As the home page: the free day is read from the plans.
export const revalidate = 3600;

export default async function TermsPage() {
  const freeUntil = await publicFreeUntil();
  return (
    <MarketingPage
      eyebrow="Legal"
      title="Terms of service"
      intro="Short and readable. By creating an account you agree to these terms."
      updated="December 2026"
      sections={[
        { id: "service", title: "The service", body: <p>WonderWorks finds job postings from public sources, scores them against the profile you provide, and drafts application material for you to review. Job data comes from third parties and may be incomplete, out of date or withdrawn; always confirm on the employer&apos;s site before relying on it.</p> },
        {
          id: "your-part",
          title: "Your responsibilities",
          body: (
            <ul>
              <li>You must be 16 or older to use WonderWorks. If you&apos;re under 18, your parent or guardian must agree to you using it.</li>
              <li>Keep your sign-in details private and tell us if you think your account has been used without permission.</li>
              <li>Review anything Wonder drafts before you send it. You are the author of every application you submit.</li>
              <li>Use your own AI provider keys only in line with that provider&apos;s terms.</li>
              <li>Don&apos;t scrape, overload or reverse-engineer the service, or use it to harass employers or other people.</li>
            </ul>
          ),
        },
        { id: "ai", title: "AI-generated content", body: <p>Drafts, scores and explanations are produced by software and can be wrong. They are suggestions, not advice, and not a promise that any employer will respond.</p> },
        {
          id: "free",
          title: "Pricing and payments",
          body: (
            <>
              <p>{freeUntil ? `WonderWorks is free to use until ${freeUntil}, and you don't need to give any card or payment details. Any payment plans will be published after that. Nothing is charged unless you choose to pay.` : "WonderWorks is free to start."}</p>
              <p>Where a paid plan is offered, its price, currency and billing period are shown before you pay, exactly as set in our payment provider. Payments are taken by Razorpay or Stripe on their own pages; WonderWorks never sees your card, UPI or bank details.</p>
              <p>A subscription renews each period until you cancel. You can cancel any time — from Plan &amp; billing (Razorpay) or Stripe&apos;s billing portal — and it ends at the close of the period you&apos;ve paid for, with no further charge. Anything you&apos;ve stored stays yours to export or delete.</p>
              <p>Where a Skill Up course is sold on its own, you see the price before you pay, pay once, and keep the course for as long as you have your account and we offer Skill Up. You can ask for a refund on the course&apos;s page within 30 days of buying. We may decline a request where much of the course has already been used or refunds are being misused. An agreed refund goes back to how you paid, and the course closes. This doesn&apos;t limit any refund the law gives you.</p>
            </>
          ),
        },
        { id: "liability", title: "Liability", body: <p>The service is provided as is. To the extent the law allows, WonderWorks is not liable for missed opportunities, lost data, or decisions made on the basis of its output. Nothing here limits rights you have under applicable consumer law.</p> },
        { id: "changes", title: "Changes and contact", body: <p>We may update these terms; the date above shows the current version. Questions go to the contact form on the home page.</p> },
      ]}
    />
  );
}
