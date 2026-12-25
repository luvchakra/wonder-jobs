/**
 * What the PDF and the Word file say (owner, 2026-12-25: "after the download, it should look like a full profile of that
 * user that anybody can print and share across offline"): the page this visitor sees, everything folded opened out, on
 * white paper in the page's own colour and lettering. Both are made in the visitor's browser from what is on screen.
 */
import { factsOf } from "@/domain/portfolio/facts";
import type { PortfolioContent, PortfolioItem, SectionId } from "@/domain/portfolio/portfolio";
import { ACCENTS, type FontId } from "@/domain/portfolio/templates";
import { NET_STATUSES } from "@/domain/network/network";

export interface PaperImage {
  jpeg: Uint8Array;
  width: number;
  height: number;
}
export interface PaperInput {
  content: PortfolioContent;
  photo?: PaperImage;
  /** Pictures of work, by the entry's image id. */
  images: Map<string, PaperImage>;
  /** The live page, for the code and the link; none while it isn't open to anyone. */
  url?: string;
  now?: Date;
}

export const FAMILY: Record<FontId, { file: "inter" | "serif" | "plex"; word: string }> = {
  sans: { file: "inter", word: "Calibri" },
  grotesk: { file: "inter", word: "Arial" },
  serif: { file: "serif", word: "Georgia" },
  display: { file: "inter", word: "Calibri" },
  mono: { file: "plex", word: "Calibri" },
};
export const INK = "#14181f";
export const MUTED = "#4d5765";
export const LINE = "#d5dae1";

export interface PaperSection {
  id: SectionId;
  title: string;
  text?: string;
  items: PortfolioItem[];
  /** Words in a row (skills, interests) rather than entries. */
  words?: boolean;
}
export function paperOf({ content: c, now }: Pick<PaperInput, "content" | "now">) {
  const links = c.sections.find((s) => s.id === "links")?.items ?? [];
  const sections = c.sections.filter((s) => s.id !== "links").map((s): PaperSection => ({ id: s.id, title: s.title, text: s.text, items: s.items, ...(s.id === "skills" || s.id === "interests" ? { words: true } : {}) }));
  return {
    // Paper is white, whatever the page is, so it takes the accent's shade for light pages.
    accent: ACCENTS[c.accent].light,
    family: FAMILY[c.font],
    name: c.name,
    headline: [c.headline, c.location].filter(Boolean).join(", "),
    status: NET_STATUSES.filter((s) => c.statuses.includes(s.id)).map((s) => s.label).join(", "),
    tagline: c.tagline ?? "",
    facts: factsOf(c, now ?? new Date()),
    links,
    sections,
  };
}
/** An address inside WonderWorks, made whole for paper. */
export const whole = (url: string, base?: string) => (url.startsWith("/") ? (base ? new URL(url, base).toString() : "") : url);
export const plainUrl = (url: string) => url.replace(/^(https?:\/\/|mailto:)(www\.)?/, "").replace(/\/$/, "");
export const paperName = (name: string, ext: "pdf" | "docx") => `${name.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "My"}-portfolio.${ext}`;
