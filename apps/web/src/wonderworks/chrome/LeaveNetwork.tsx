"use client";
import Link from "next/link";
import { FindJobsIcon } from "@/wonderworks/brand/FindJobsIcon";
import { useModuleNav } from "./useModuleNav";

/** Network mode's way out: the Find of the module in use, the same page its Find tab opens (owner, 2026-12-29: "Instead
 * of the curved arrow, can you show a nice magnifying glass that will take the user back to find section?"). */
export const LEAVE_NETWORK_LABEL = "Back to Find";
export function useFindHref(): string {
  return useModuleNav()[0]?.href ?? "/app";
}

/** In the top bar, in the network icon's place while in network mode. Phones only; from 768px the sidebar carries Find.
 * (In the first look it is also one of MobileNav's quick actions, with the same icon.) */
export function LeaveNetwork() {
  return (
    <Link href={useFindHref()} aria-label={LEAVE_NETWORK_LABEL} title={LEAVE_NETWORK_LABEL} className="wj-top-icon order-[-2] grid size-10 shrink-0 place-items-center rounded-full border border-line bg-surface text-ink-2 hover:bg-bg-soft hover:text-ink active:scale-95 md:hidden">
      <FindJobsIcon className="size-5" />
    </Link>
  );
}
