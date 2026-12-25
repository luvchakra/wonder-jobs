/**
 * Portfolio templates (owner, 2026-12-23: "regular categories as well, student, creative people, professionals etc,
 * multiple templates under each"). A template is a layout, a palette, a typeface and the order its sections start in;
 * the member may change the accent, the lettering and the order. It never holds content of its own.
 */
import type { SectionId } from "./portfolio";

export type LayoutId = "sidebar" | "editorial" | "banner" | "bento" | "console" | "showcase" | "poster" | "timeline";
export type FontId = "sans" | "grotesk" | "serif" | "display" | "mono";
export type AccentId = "blue" | "violet" | "teal" | "green" | "ochre" | "rust" | "rose" | "ink";

/** Each accent has a shade for light pages and one for dark pages; both keep WCAG AA (templates.test.ts). */
export const ACCENTS: Record<AccentId, { label: string; light: string; dark: string }> = {
  blue: { label: "Blue", light: "#1d4ed8", dark: "#8ab4ff" },
  violet: { label: "Violet", light: "#6d28d9", dark: "#c4a7ff" },
  teal: { label: "Teal", light: "#0f665f", dark: "#5eead4" },
  green: { label: "Green", light: "#166534", dark: "#86efac" },
  ochre: { label: "Ochre", light: "#7c4a0a", dark: "#fcd34d" },
  rust: { label: "Rust", light: "#a83610", dark: "#ff9e7a" },
  rose: { label: "Rose", light: "#b0113a", dark: "#fda4af" },
  ink: { label: "Ink", light: "#1f2937", dark: "#e5e7eb" },
};
export const ACCENT_IDS = Object.keys(ACCENTS) as AccentId[];
/** Text on a solid accent. */
export const ON_ACCENT = { light: "#ffffff", dark: "#0b0d12" };

export type CategoryId = "professional" | "student" | "creative" | "technology" | "business" | "academic";
export const CATEGORIES: { id: CategoryId; label: string }[] = [
  { id: "professional", label: "Professionals" },
  { id: "student", label: "Students" },
  { id: "creative", label: "Creatives" },
  { id: "technology", label: "Technology" },
  { id: "business", label: "Founders & freelancers" },
  { id: "academic", label: "Teachers & researchers" },
];

export interface Palette {
  mode: "light" | "dark";
  /** The page, a card or tinted panel on it, the text, the quieter text, and lines. */
  bg: string;
  panel: string;
  ink: string;
  muted: string;
  line: string;
}

export interface PortfolioTemplate {
  id: string;
  name: string;
  category: CategoryId;
  hint: string;
  layout: LayoutId;
  font: FontId;
  accent: AccentId;
  palette: Palette;
  /** The sections that lead; the rest follow in the standard order. */
  lead: SectionId[];
}

const WHITE: Palette = { mode: "light", bg: "#ffffff", panel: "#f4f6f8", ink: "#14181f", muted: "#4d5765", line: "#dde2e8" };
const COOL: Palette = { mode: "light", bg: "#eef2f6", panel: "#ffffff", ink: "#131a24", muted: "#4b5768", line: "#d5dde6" };
const PAPER: Palette = { mode: "light", bg: "#fbfaf6", panel: "#f1eee5", ink: "#1f1c17", muted: "#5b554a", line: "#ddd7c9" };
const MIST: Palette = { mode: "light", bg: "#f3f6f3", panel: "#ffffff", ink: "#17201b", muted: "#4c5a52", line: "#d6dfd8" };
const BLUSH: Palette = { mode: "light", bg: "#fff7f4", panel: "#ffffff", ink: "#241a18", muted: "#65534e", line: "#efdcd5" };
const NIGHT: Palette = { mode: "dark", bg: "#0e1116", panel: "#171c24", ink: "#eef1f5", muted: "#a7b0bd", line: "#2a313c" };
const CHARCOAL: Palette = { mode: "dark", bg: "#161514", panel: "#211f1d", ink: "#f4f0ea", muted: "#b5aea4", line: "#38342f" };

export const TEMPLATES: PortfolioTemplate[] = [
  { id: "executive", name: "Executive", category: "professional", hint: "Classic two columns, facts on the left", layout: "sidebar", font: "sans", accent: "blue", palette: WHITE, lead: ["about", "highlights", "experience"] },
  { id: "ledger", name: "Ledger", category: "professional", hint: "Quiet serif page with fine rules", layout: "editorial", font: "serif", accent: "ink", palette: WHITE, lead: ["about", "experience", "highlights"] },
  { id: "summit", name: "Summit", category: "professional", hint: "Bold band on top, sections on cards", layout: "banner", font: "grotesk", accent: "teal", palette: COOL, lead: ["about", "highlights", "experience"] },

  { id: "campus", name: "Campus", category: "student", hint: "Tiles for studies, projects and interests", layout: "bento", font: "display", accent: "violet", palette: COOL, lead: ["about", "education", "work", "courses", "skills", "interests"] },
  { id: "first-chapter", name: "First Chapter", category: "student", hint: "Your story so far, along a timeline", layout: "timeline", font: "sans", accent: "green", palette: MIST, lead: ["about", "education", "work", "experience", "courses"] },
  { id: "scholar", name: "Scholar", category: "student", hint: "Studies and achievements, simply set", layout: "sidebar", font: "serif", accent: "rose", palette: PAPER, lead: ["about", "education", "highlights", "work", "courses"] },

  { id: "gallery", name: "Gallery", category: "creative", hint: "Your work first, large and uncluttered", layout: "showcase", font: "grotesk", accent: "ink", palette: WHITE, lead: ["work", "about", "highlights", "experience"] },
  { id: "poster", name: "Poster", category: "creative", hint: "Big type and full blocks of colour", layout: "poster", font: "display", accent: "rust", palette: BLUSH, lead: ["about", "work", "highlights", "experience"] },
  { id: "studio-noir", name: "Studio Noir", category: "creative", hint: "Work on a dark wall, serif titles", layout: "showcase", font: "serif", accent: "ochre", palette: CHARCOAL, lead: ["work", "about", "experience"] },

  { id: "console", name: "Console", category: "technology", hint: "Dark, monospaced and compact", layout: "console", font: "mono", accent: "teal", palette: NIGHT, lead: ["about", "skills", "work", "experience"] },
  { id: "blueprint", name: "Blueprint", category: "technology", hint: "Light tiles for stack and projects", layout: "bento", font: "mono", accent: "blue", palette: COOL, lead: ["about", "skills", "work", "experience", "certifications"] },
  { id: "release", name: "Release Notes", category: "technology", hint: "Roles and projects, newest first", layout: "timeline", font: "grotesk", accent: "violet", palette: NIGHT, lead: ["about", "experience", "work", "skills"] },

  { id: "pitch", name: "Pitch", category: "business", hint: "What you offer, then the proof", layout: "banner", font: "display", accent: "rust", palette: PAPER, lead: ["about", "highlights", "work", "experience"] },
  { id: "signal", name: "Signal", category: "business", hint: "Dark tiles with your wins up front", layout: "bento", font: "grotesk", accent: "ochre", palette: NIGHT, lead: ["about", "highlights", "work", "skills"] },
  { id: "atelier", name: "Atelier", category: "business", hint: "Warm, letter-like and personal", layout: "editorial", font: "serif", accent: "green", palette: PAPER, lead: ["about", "work", "highlights", "experience"] },

  { id: "faculty", name: "Faculty", category: "academic", hint: "Publications and posts, academic CV style", layout: "editorial", font: "serif", accent: "blue", palette: PAPER, lead: ["about", "publications", "experience", "education"] },
  { id: "lectern", name: "Lectern", category: "academic", hint: "Two columns with teaching up front", layout: "sidebar", font: "grotesk", accent: "green", palette: MIST, lead: ["about", "experience", "education", "publications"] },
  { id: "syllabus", name: "Syllabus", category: "academic", hint: "Clear cards under a plain band", layout: "banner", font: "sans", accent: "violet", palette: WHITE, lead: ["about", "education", "experience", "courses", "publications"] },
];

export const templateById = (id: string): PortfolioTemplate => TEMPLATES.find((t) => t.id === id) ?? TEMPLATES[0];

/** The category a Career Profile suggests, from its own words; the member picks any. */
export function suggestedTemplate(p: { headline: string; experience: number; education: number }): string {
  const h = ` ${p.headline.toLowerCase().replace(/[^a-z]+/g, " ")} `;
  const has = (...words: string[]) => words.some((w) => h.includes(` ${w} `));
  if (has("student", "undergraduate", "fresher", "intern", "graduate") || (!p.experience && p.education)) return "campus";
  if (has("designer", "artist", "photographer", "illustrator", "writer", "filmmaker", "musician", "animator", "stylist", "copywriter")) return "gallery";
  if (has("professor", "teacher", "lecturer", "researcher", "scientist", "educator", "tutor")) return "faculty";
  if (has("developer", "engineer", "programmer", "architect", "devops", "sre")) return "console";
  if (has("founder", "freelancer", "freelance", "consultant", "entrepreneur", "owner")) return "pitch";
  return "executive";
}
