"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { MessageSquarePlus } from "lucide-react";
import { cn } from "@/lib/cn";
import { FEEDBACK_NAME } from "@/domain/feedback/feedback";
import { useFeedbackButton } from "@/lib/menus";
import { FEATURE_TINTS } from "@/wonderworks/brand/tiles";

export const FEEDBACK_HREF = "/app/feedback";
const onFeedback = (pathname: string) => pathname === FEEDBACK_HREF;
/** Feedback / complaints, carrying the page they were on. */
export const feedbackHref = (pathname: string) => (onFeedback(pathname) ? FEEDBACK_HREF : `${FEEDBACK_HREF}?from=${encodeURIComponent(pathname)}`);

/**
 * The sidebar's Feedback / complaints button (owner, 2026-12-26) until an admin turns it off in Admin → Feedback / complaints:
 * at its foot (`side`, beside the avatar in a short window so the sidebar still needs no scrolling; `icon` on a tablet).
 * A phone has it only in the account menu, as every screen does (owner, 2026-12-29).
 */
export function FeedbackLink({ as }: { as: "side" | "icon" }) {
  const pathname = usePathname();
  const on = useFeedbackButton();
  if (!on) return null;
  const here = onFeedback(pathname);
  const tint = FEATURE_TINTS.feedback;
  return (
    <Link
      href={feedbackHref(pathname)}
      aria-current={here ? "page" : undefined}
      aria-label={as === "icon" ? FEEDBACK_NAME : undefined}
      title={as === "icon" ? FEEDBACK_NAME : undefined}
      className={cn(
        "flex shrink-0 items-center border font-semibold transition-colors duration-200",
        here ? tint.active : cn("text-ink", tint.rest),
        as === "side" && "h-9 justify-center gap-1.5 whitespace-nowrap rounded-[12px] px-2 text-[13px] [@media(max-height:760px)]:w-10 [@media(max-height:760px)]:px-0",
        as === "icon" && "mb-4 mt-auto size-11 justify-center self-center rounded-[12px]",
      )}
    >
      <MessageSquarePlus className={cn(as === "side" ? "size-[18px]" : "size-5", tint.icon)} aria-hidden />
      {as === "side" && <span className="[@media(max-height:760px)]:sr-only">{FEEDBACK_NAME}</span>}
    </Link>
  );
}
