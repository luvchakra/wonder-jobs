import { Archivo, Bricolage_Grotesque, Newsreader } from "next/font/google";
import type { FontId } from "@/domain/portfolio/templates";

// Lettering for portfolio pages only. Not preloaded: a browser fetches one when a page is set in it.
const newsreader = Newsreader({ variable: "--pf-font-serif", subsets: ["latin"], display: "swap", preload: false });
const bricolage = Bricolage_Grotesque({ variable: "--pf-font-display", subsets: ["latin"], display: "swap", preload: false });
const archivo = Archivo({ variable: "--pf-font-grotesk", subsets: ["latin"], display: "swap", preload: false });
export const portfolioFonts = `${newsreader.variable} ${bricolage.variable} ${archivo.variable}`;

const SANS = "var(--font-inter), system-ui, sans-serif";
/** What headings and body are set in. */
export const FONT_STACK: Record<FontId, { label: string; head: string; body: string }> = {
  sans: { label: "Clean", head: SANS, body: SANS },
  grotesk: { label: "Strong", head: "var(--pf-font-grotesk), system-ui, sans-serif", body: "var(--pf-font-grotesk), system-ui, sans-serif" },
  serif: { label: "Classic serif", head: "var(--pf-font-serif), Georgia, serif", body: "var(--pf-font-serif), Georgia, serif" },
  display: { label: "Expressive", head: "var(--pf-font-display), system-ui, sans-serif", body: SANS },
  mono: { label: "Technical", head: "var(--font-geist-mono), ui-monospace, monospace", body: SANS },
};
