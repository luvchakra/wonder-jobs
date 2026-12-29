"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { cn } from "@/lib/cn";
import { useSecondLayout } from "@/lib/ui";
import { isActivePath } from "./nav";
import { useModuleNav } from "./useModuleNav";

/**
 * The second UI's header already names the place (Pipeline, Saved, You) on phones and tablets, so a title or section
 * heading that only says the same again is kept for screen readers and not shown there (owner, 2026-11-28: "appears 3
 * times"). From 1024px there is no header, and the title shows as before.
 */
function useSaidByHeader(title: string) {
  const second = useSecondLayout();
  const pathname = usePathname();
  const place = useModuleNav().find((item) => isActivePath(pathname, item));
  return second && !!place && place.label.trim().toLowerCase() === title.trim().toLowerCase();
}

/**
 * A page's title, its line of help and its actions. From 1024px the actions sit right beside the title, never at the far
 * right of the page (owner, 2026-12-25: "avoid putting buttons so deep into the right of the page"): the wrappers step
 * aside (lg:contents) and everything flows from the left, the description on its own line below. Phones and tablets keep
 * the actions at the end of the row, where the thumb is.
 */
export function PageHeader({ title, description, actions, back, eyebrow, className, descriptionClassName }: { title: string; description?: string; /** The description's own text, for a page that reads like Find. */ descriptionClassName?: string; actions?: React.ReactNode; back?: { href: string; label?: string }; eyebrow?: string; className?: string }) {
  const said = useSaidByHeader(title);
  // Only the title, and the header says it: nothing to show below 1024px, so the block takes no room there.
  const bare = said && !description && !actions && !back && !eyebrow;
  const heading = (
    <>
      {eyebrow && <p className="wj-eyebrow mb-1 lg:w-full">{eyebrow}</p>}
      <h1 className={cn("text-[22px] font-semibold leading-tight tracking-tight text-ink md:text-[30px]", said && "max-lg:sr-only")}>{title}</h1>
      {description && (
        <p className={cn("mt-1 text-[13px] text-ink-3 md:text-[15px] lg:order-2 lg:w-full", descriptionClassName)}>
          <span className="block max-w-2xl">{description}</span>
        </p>
      )}
    </>
  );
  const buttons = actions && <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 pt-0.5 md:pt-0 lg:order-1 lg:shrink lg:justify-start">{actions}</div>;
  // With a back link, the actions share its row and the title gets the page's full width — a long title never wraps beside them.
  if (back) {
    return (
      <div className={cn("mb-4 md:mb-6 lg:flex lg:flex-wrap lg:items-center lg:gap-x-4", className)}>
        <div className="mb-1 flex items-center justify-between gap-3 lg:contents">
          <span className="lg:mb-1 lg:w-full">
            <Link href={back.href} className="inline-flex min-h-10 items-center gap-1 text-[13px] font-medium text-ink-3 hover:text-ink">
              <ArrowLeft className="size-4" aria-hidden /> {back.label ?? "Back"}
            </Link>
          </span>
          {buttons}
        </div>
        {heading}
      </div>
    );
  }
  return (
    <div className={cn("mb-4 flex items-start justify-between gap-3 md:mb-6 md:items-end lg:flex-wrap lg:items-center lg:justify-start lg:gap-x-4 lg:gap-y-0", bare && "max-lg:mb-0", className)}>
      <div className="min-w-0 flex-1 lg:contents">{heading}</div>
      {buttons}
    </div>
  );
}

export function SectionHeader({ title, action, className }: { title: string; action?: { label: string; href: string }; className?: string }) {
  const said = useSaidByHeader(title);
  return (
    <div className={cn("mb-3 flex items-center justify-between gap-3 lg:justify-start", said && !action && "max-lg:mb-0", className)}>
      <h2 className={cn("text-[17px] font-semibold tracking-tight text-ink", said && "max-lg:sr-only")}>{title}</h2>
      {action && (
        <Link href={action.href} className="text-[13px] font-medium text-brand-600 hover:underline">
          {action.label} ›
        </Link>
      )}
    </div>
  );
}
