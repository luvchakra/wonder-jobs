import { Award, BookOpen, Briefcase, CalendarDays, GraduationCap, Handshake, HeartPulse, Store, Users, type LucideIcon } from "lucide-react";
import type { ModuleIcon, ModuleManifest, ModuleTint } from "@/wonderworks/manifest";
import { cn } from "@/lib/cn";

export const ICONS: Record<ModuleIcon, LucideIcon> = { Briefcase, GraduationCap, BookOpen, Handshake, Users, HeartPulse, CalendarDays, Store, Award };

/** Tile tints from the identity sheet: a soft background with the icon in its stronger shade. */
export const TINTS: Record<ModuleTint, { tile: string; icon: string; chip: string }> = {
  lavender: { tile: "bg-soft-lavender", icon: "text-star-purple", chip: "bg-soft-lavender text-star-purple" },
  lightblue: { tile: "bg-[#dbeafe]", icon: "text-[#2563eb]", chip: "bg-[#dbeafe] text-[#1d4ed8]" },
  peach: { tile: "bg-[#ffedd5]", icon: "text-[#c2410c]", chip: "bg-[#ffedd5] text-[#c2410c]" },
  mint: { tile: "bg-[#d1fae5]", icon: "text-[#047857]", chip: "bg-[#d1fae5] text-[#047857]" },
  pink: { tile: "bg-[#fce7f3]", icon: "text-[#be185d]", chip: "bg-[#fce7f3] text-[#be185d]" },
};

/**
 * The shared features' own colours (owner, 2026-12-25: "give subtle color differences to these different features so they
 * are more visible"): Network violet, Skill Up green, Portfolio blue, Ask Wonder amber, the same in every Look. `rest` is
 * the entry's pale ground, edge and hover; `active` is the page that is open: a stronger ground and edge, and its text.
 * The shades are their own, not TINTS': globals.css turns those into the one accent in the second UI, and these stay apart.
 * Each `active` text is 4.5:1 or better on its ground, each icon 3:1 or better on both.
 */
export type FeatureTint = "network" | "skillUp" | "portfolio" | "ask" | "feedback";
export const FEATURE_TINTS: Record<FeatureTint, { rest: string; active: string; icon: string }> = {
  network: { rest: "border-[#ddd6fe] bg-[#f5f3ff] hover:border-[#c4b5fd] hover:bg-[#ede9fe]", active: "border-[#a78bfa] bg-[#ede9fe] text-[#5b21b6]", icon: "text-[#6d28d9]" },
  skillUp: { rest: "border-[#bbf0d6] bg-[#effcf5] hover:border-[#6ee7b7] hover:bg-[#d3f9e6]", active: "border-[#34d399] bg-[#d3f9e6] text-[#065f46]", icon: "text-[#05764f]" },
  portfolio: { rest: "border-[#c7dffe] bg-[#eff6ff] hover:border-[#93c5fd] hover:bg-[#dceafe]", active: "border-[#60a5fa] bg-[#dceafe] text-[#1e40af]", icon: "text-[#1f5fe0]" },
  ask: { rest: "border-[#fde3b0] bg-[#fff9eb] hover:border-[#fcd34d] hover:bg-[#fef3c7]", active: "border-[#fbbf24] bg-[#fef3c7] text-[#92400e]", icon: "text-[#b45309]" },
  feedback: { rest: "border-[#fbcfe8] bg-[#fdf2f8] hover:border-[#f9a8d4] hover:bg-[#fce7f3]", active: "border-[#f472b6] bg-[#fce7f3] text-[#9d174d]", icon: "text-[#be185d]" },
};

/** A module's lucide line icon in its tint's stronger shade (for a card that already carries the tint). */
export function ModuleIcon({ m }: { m: ModuleManifest }) {
  const I = ICONS[m.icon];
  return <I className={cn("size-7", TINTS[m.accent].icon)} strokeWidth={1.6} aria-hidden />;
}

/** A module's lucide line icon in its tinted rounded-square tile. */
export function ModuleIconTile({ m, size = "md" }: { m: Pick<ModuleManifest, "icon" | "accent">; size?: "sm" | "md" }) {
  const I = ICONS[m.icon];
  const t = TINTS[m.accent];
  return (
    <span className={cn("grid shrink-0 place-items-center rounded-2xl", t.tile, size === "md" ? "size-12" : "size-9 rounded-xl")}>
      <I className={cn(t.icon, size === "md" ? "size-6" : "size-[18px]")} strokeWidth={1.75} aria-hidden />
    </span>
  );
}
