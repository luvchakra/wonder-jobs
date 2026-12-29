import { percentOff, rupees, type CourseOffer } from "@/domain/skills/coursePrice";
import { cn } from "@/lib/cn";

/** What a course costs now, with its full price struck out while a sale is on. */
export function Price({ offer, large, small, className }: { offer: Pick<CourseOffer, "amount" | "list">; large?: boolean; /** The size of the facts on Find's cards. */ small?: boolean; className?: string }) {
  const off = percentOff(offer.amount, offer.list);
  return (
    <span className={cn("flex flex-wrap items-baseline gap-x-2", className)}>
      <span className={cn("font-semibold text-ink", large ? "text-[26px] leading-tight" : small ? "text-[12.5px]" : "text-[15px]")}>{rupees(offer.amount)}</span>
      {offer.amount < offer.list && (
        <>
          <span className="sr-only">instead of</span>
          <s className={cn("text-ink-3", large ? "text-[15px]" : small ? "text-[12.5px]" : "text-[13px]")}>{rupees(offer.list)}</s>
          {off > 0 && <span className={cn("font-semibold text-success-600", large ? "text-[14px]" : "text-[12px]")}>{off}% off</span>}
        </>
      )}
    </span>
  );
}
