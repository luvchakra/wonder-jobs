"use client";
import { useSecondLayout } from "@/lib/ui";

/**
 * Find's text, one name for each job a piece of text does (owner, 2026-12-29: "the fonts which are in the find page are
 * the correct fonts from size perspective as well, and from all other perspectives"). Find draws itself from these, and
 * a page that should read like Find (Skill Up) uses the same ones, so the two can't drift apart.
 */
export const findText = (/** The second or third UI (`useSecondLayout`). */ second: boolean) => ({
  /** What's typed in the search box, and its hint. */
  box: "text-sm text-ink placeholder:text-ink-4",
  /** The pills under the box. */
  pill: "text-[14px] max-[430px]:text-[12.5px]",
  pillTone: second ? "text-brand-700" : "text-ink",
  /** The grey line above the results. */
  line: "text-[11.5px] text-ink-3 sm:text-[13px]",
  /** What stands out in that line, and what can be pressed there ("Sort by Relevance"). */
  strong: `text-[11.5px] font-semibold sm:text-[13px] ${second ? "text-brand-700" : "text-ink"}`,
  /** A link among the page's text. */
  link: "text-[12px] font-medium text-brand-600 hover:underline sm:text-[13px]",
  /** A listing's title. wj-find-title: the third UI sets headings a little tighter, whatever the tag (globals.css). */
  title: `wj-find-title font-semibold text-ink ${second ? "text-[15px] leading-snug" : "text-[16px] tracking-tight"}`,
  /** The facts under a title. */
  facts: `text-ink-3 ${second ? "text-[12.5px]" : "text-[13px]"}`,
  /** A fact that stands out: the company, the pay. */
  fact: "font-medium text-ink-2",
  /** A listing's own words. */
  summary: "text-[12.5px] leading-[1.4] text-ink-3",
  /** Why it fits. */
  reason: `text-[12.5px] ${second ? "font-medium text-brand-700" : "text-ink-2"}`,
  /** The small line at a card's foot. */
  meta: `text-[12px] ${second ? "text-ink-3" : "text-ink-4"}`,
  /** A card's button (Apply). */
  button: "text-[12px] font-semibold",
});
export type FindText = ReturnType<typeof findText>;
export const useFindText = (): FindText => findText(useSecondLayout());
