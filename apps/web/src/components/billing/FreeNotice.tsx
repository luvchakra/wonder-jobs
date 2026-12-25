import Link from "next/link";
import { cn } from "@/lib/cn";

/**
 * The one wording for the free period (owner, 2026-12-26: "Mention clearly that the application is free for use till 31st
 * March 2027, and after that … any payment plans will be published. So till then we are expecting people to use the
 * applications and enjoy and provide feedback"). `until` comes from the plans (domain/billing/plans.ts::freeUntilDay).
 */
export function FreeNotice({ until, feedbackHref, className, linkClassName = "font-semibold text-brand-600 hover:underline" }: { until: string; /** Members: the feedback page. Visitors: the contact form. */ feedbackHref: string; className?: string; linkClassName?: string }) {
  return (
    <div className={cn("text-[14px] text-ink-2", className)}>
      <p className="font-semibold text-ink">Free to use until {until}. No card needed.</p>
      <p className="mt-0.5">
        Any payment plans will be published after that. Until then, use it, enjoy it and{" "}
        <Link href={feedbackHref} className={linkClassName}>
          send us your feedback
        </Link>
        .
      </p>
    </div>
  );
}
