import type { ReactNode } from "react";
import { SOCIAL_ACCOUNTS, type SocialNetwork } from "@/domain/platform/social";
import { cn } from "@/lib/cn";

/** Each network's mark, drawn here in the text's colour (the icon set has no company marks). */
const MARKS: Record<SocialNetwork, ReactNode> = {
  instagram: (
    <g fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.2" cy="6.8" r="1.2" fill="currentColor" stroke="none" />
    </g>
  ),
  youtube: <path fill="currentColor" fillRule="evenodd" d="M5 5h14a4 4 0 0 1 4 4v6a4 4 0 0 1-4 4H5a4 4 0 0 1-4-4V9a4 4 0 0 1 4-4Zm5 3.8v6.4l5.4-3.2L10 8.8Z" />,
};

/** Links to WonderWorks' social accounts, each opening in a new tab. In the footers of the public pages. */
export function SocialLinks({ className }: { className?: string }) {
  return (
    <ul className={cn("flex flex-wrap gap-2", className)} aria-label="Follow us">
      {SOCIAL_ACCOUNTS.map((a) => (
        <li key={a.href}>
          <a href={a.href} target="_blank" rel="noopener noreferrer" className="inline-flex h-10 items-center gap-2 rounded-full bg-surface-2 px-3.5 text-[13px] font-medium text-ink-2 transition-colors hover:text-ink">
            <svg viewBox="0 0 24 24" className="size-[18px]" aria-hidden>
              {MARKS[a.network]}
            </svg>
            {a.label}
          </a>
        </li>
      ))}
    </ul>
  );
}
