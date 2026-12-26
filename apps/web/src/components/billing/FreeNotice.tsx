import Link from "next/link";

/**
 * The one wording for the free period (owner, 2026-12-26: free until 31 March 2027, payment plans published after that,
 * feedback welcome). One small, plain line, never a banner and never in the middle of a page (owner, 2026-12-26: "keep
 * this free message subtle not in middle of pages"): a page's footer, or Plan & billing. `until` comes from the plans
 * (domain/billing/plans.ts::freeUntilDay).
 */
export function FreeNotice({ until, feedbackHref, className }: { until: string; /** Members: the feedback page. Visitors: the contact form. */ feedbackHref: string; className?: string }) {
  return (
    <p className={className}>
      Free to use until {until}. Any payment plans will be published after that.{" "}
      <Link href={feedbackHref} className="underline underline-offset-2 hover:text-ink">
        Feedback welcome
      </Link>
      .
    </p>
  );
}
