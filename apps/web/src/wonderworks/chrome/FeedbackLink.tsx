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
 * The Feedback / complaints button, in sight on every page (owner, 2026-12-26) until an admin turns it off in Admin → Feedback / complaints:
 * at the sidebar's foot (`side`, beside the avatar in a short window so the sidebar still needs no scrolling; `icon` on a tablet), and a pill at a phone's bottom left (`pill`), clear of Ask
 * and under the header (z-30), whose open account menu reaches down to it.
 */
export function FeedbackLink({ as }: { as: "side" | "icon" | "pill" }) {
  const pathname = usePathname();
  const on = useFeedbackButton();
  if (!on) return null;
  const here = onFeedback(pathname);
  // The editor's own Preview and Publish buttons sit where the pill would.
  if (as === "pill" && (here || pathname.startsWith("/app/portfolio"))) return null;
  const tint = FEATURE_TINTS.feedback;
  return (
    <Link
      href={feedbackHref(pathname)}
      aria-current={here ? "page" : undefined}
      aria-label={as === "icon" ? FEEDBACK_NAME : undefined}
      title={as === "icon" ? FEEDBACK_NAME : undefined}
      className={cn(
        "flex shrink-0 items-center border font-semibold",
        here ? tint.active : cn("text-ink", tint.rest),
        as !== "pill" && "transition-colors duration-200",
        as === "side" && "h-9 justify-center gap-1.5 whitespace-nowrap rounded-[12px] px-2 text-[13px] [@media(max-height:760px)]:w-10 [@media(max-height:760px)]:px-0",
        as === "icon" && "mb-4 mt-auto size-11 justify-center self-center rounded-[12px]",
        as === "pill" && "wj-float fixed bottom-[calc(var(--wj-mobile-nav-h)+1rem)] left-4 z-20 h-11 gap-1.5 rounded-full pl-3 pr-3.5 text-[14px] shadow-md active:scale-95 md:hidden",
      )}
    >
      <MessageSquarePlus className={cn(as === "side" ? "size-[18px]" : "size-5", tint.icon)} aria-hidden />
      {as === "side" ? <span className="[@media(max-height:760px)]:sr-only">{FEEDBACK_NAME}</span> : as === "pill" ? FEEDBACK_NAME : null}
    </Link>
  );
}
