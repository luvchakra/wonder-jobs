/**
 * The product's branding (owner, 2026-12-26: "the entire application can be managed from one place as far as branding
 * is concerned"): its name, the assistant's name, the lines that describe it, its logo and icon, its colours and its
 * typeface. A platform admin sets it in Admin → Settings → Branding; everything a person sees follows it.
 *
 * The source keeps writing the built-in names ("WonderWorks", "Wonder"). `brandText` turns them into the chosen ones
 * where text leaves the app: the JSX runtime (lib/brand/jsx) for every page, and by a direct call for page titles,
 * emails, notifications, shares and files. With nothing changed it returns the text it was given.
 */
import { readableOn, scaleOf } from "./brandColors";

export const BUILT_IN = {
  name: "WonderWorks",
  assistant: "Wonder",
  tagline: "Discover opportunities. Unlock possibilities.",
  headline: "Your next opportunity is out there. Wonder finds it.",
  description: "WonderWorks is your AI job-search agent. It scans the market, finds opportunities that actually fit you, and helps you take the next step — with less effort and more clarity.",
  contactEmail: "connect@wonderapps.biz",
} as const;

/** The longest each may be: they sit in a top bar, under a phone's icon, in a browser tab. */
export const BRAND_MAX = { name: 30, shortName: 12, assistant: 20, tagline: 80, headline: 90, description: 300, contactEmail: 120 } as const;

export const BRAND_FONTS = { poppins: "Poppins", inter: "Inter", jakarta: "Plus Jakarta Sans" } as const;
export type BrandFont = keyof typeof BRAND_FONTS;

/** A picture an admin uploaded: `v` names its version (its address changes with it), with its size in pixels. */
export interface BrandImage {
  v: string;
  w: number;
  h: number;
}

/** What is saved. Everything is optional: what is missing stays as built in. */
export interface BrandConfig {
  name?: string;
  /** Under the app's icon on a phone, where long names are cut. */
  shortName?: string;
  assistant?: string;
  tagline?: string;
  headline?: string;
  description?: string;
  contactEmail?: string;
  /** #rrggbb. Missing: each look keeps its own colours. */
  main?: string;
  second?: string;
  accent?: string;
  /** Missing: each look keeps its own typeface. */
  font?: BrandFont;
  logo?: BrandImage;
  /** For dark backgrounds; without it a dark background shows the icon and the name. */
  logoDark?: BrandImage;
  icon?: BrandImage;
  /** Leave the uploaded logo out of emails. */
  plainEmails?: boolean;
  updatedAt?: string;
  updatedBy?: string;
}

const HEX = /^#[0-9a-f]{6}$/;
const EMAIL = /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/;

const line = (v: unknown, max: number): string | undefined => {
  if (typeof v !== "string") return undefined;
  // One line, and nothing that could be read as markup or break an email header.
  const t = v.replace(/[\p{Cc}<>]/gu, " ").replace(/\s+/g, " ").trim().slice(0, max).trim();
  return t || undefined;
};
const hex = (v: unknown) => (typeof v === "string" && HEX.test(v.trim().toLowerCase()) ? v.trim().toLowerCase() : undefined);
const image = (v: unknown): BrandImage | undefined => {
  const i = v as BrandImage | null | undefined;
  return i && typeof i.v === "string" && /^[a-z0-9]{6,40}$/.test(i.v) && i.w > 0 && i.h > 0 ? { v: i.v, w: Math.round(i.w), h: Math.round(i.h) } : undefined;
};

/** The saved branding with anything unusable left out, so a bad value never breaks a page. Values equal to the built-in ones are dropped. */
export function cleanBrand(raw: unknown): BrandConfig {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const email = line(r.contactEmail, BRAND_MAX.contactEmail);
  const own = (key: keyof typeof BUILT_IN, value: string | undefined) => (value === BUILT_IN[key] ? undefined : value);
  const all: BrandConfig = {
    name: own("name", line(r.name, BRAND_MAX.name)),
    shortName: line(r.shortName, BRAND_MAX.shortName),
    assistant: own("assistant", line(r.assistant, BRAND_MAX.assistant)),
    tagline: own("tagline", line(r.tagline, BRAND_MAX.tagline)),
    headline: own("headline", line(r.headline, BRAND_MAX.headline)),
    description: own("description", line(r.description, BRAND_MAX.description)),
    contactEmail: email && EMAIL.test(email) ? own("contactEmail", email.toLowerCase()) : undefined,
    main: hex(r.main),
    second: hex(r.second),
    accent: hex(r.accent),
    font: typeof r.font === "string" && Object.hasOwn(BRAND_FONTS, r.font) ? (r.font as BrandFont) : undefined,
    logo: image(r.logo),
    logoDark: image(r.logoDark),
    icon: image(r.icon),
    plainEmails: r.plainEmails === true ? true : undefined,
    updatedAt: typeof r.updatedAt === "string" ? r.updatedAt : undefined,
    updatedBy: typeof r.updatedBy === "string" ? r.updatedBy : undefined,
  };
  return Object.fromEntries(Object.entries(all).filter(([, v]) => v !== undefined)) as BrandConfig;
}

/** What pages need of it; never who set it. */
export function publicBrand(b: BrandConfig): BrandConfig {
  const shown = { ...b };
  delete shown.updatedAt;
  delete shown.updatedBy;
  return shown;
}

export const brandName = (b: BrandConfig) => b.name ?? BUILT_IN.name;
export const assistantName = (b: BrandConfig) => b.assistant ?? BUILT_IN.assistant;

/** Whether the built-in logo artwork, which has the built-in name drawn in it, can still stand for the product. */
export const builtInLogo = (b: BrandConfig) => !b.name && !b.icon && !b.logo;

const AN = /^[aeiou]/i;
const possessive = (name: string) => (/s$/i.test(name) ? "'" : "'s");

/** The built-in names, wherever product text says them, as the branding has them. */
export function brandText(text: string, b: BrandConfig): string {
  let out = text;
  if (b.name && out.includes(BUILT_IN.name)) {
    const name = b.name;
    out = out
      .replaceAll(`#${BUILT_IN.name}`, () => `#${name.replace(/[^\p{L}\p{N}]/gu, "")}`)
      .replace(/\b([Aa])n? (?=WonderWorks)/g, (_m, a: string) => `${a}${AN.test(name) ? "n" : ""} `)
      // "WonderWorks' own" is written without the s; another name needs it.
      .replace(/WonderWorks(['’]|&#39;|&apos;)(?=\s\p{L})/gu, () => `${name}${possessive(name)}`)
      .replaceAll(BUILT_IN.name, () => name);
  }
  if (b.assistant && out.includes(BUILT_IN.assistant)) {
    const name = b.assistant;
    out = out.replace(/\b([Aa])n? (?=Wonder\b)/g, (_m, a: string) => `${a}${AN.test(name) ? "n" : ""} `).replace(/\bWonder\b(?!['’]s Woman| Woman| Apps\b)/g, () => name);
  }
  if (b.contactEmail && out.includes(BUILT_IN.contactEmail)) out = out.replaceAll(BUILT_IN.contactEmail, () => b.contactEmail!);
  return out;
}

/** Whether `brandText` can change anything at all. */
export const renames = (b: BrandConfig) => Boolean(b.name || b.assistant || b.contactEmail);

/** The colours the branding sets, made readable, or null when each look keeps its own. */
export function brandColors(b: BrandConfig) {
  if (!b.main) return null;
  const scale = scaleOf(b.main);
  return { scale, second: b.second ? readableOn(b.second) : scale[700], accent: b.accent ? readableOn(b.accent) : b.second ? readableOn(b.second) : scale[600] };
}

/** The colours of the dark cards a shared link shows: the background, the highlight, and the pale tints on it. */
export function cardColors(b: BrandConfig, angle = 140) {
  const c = brandColors(b);
  const stops = c ? [c.scale[900], c.scale[800], c.scale[700]] : ["#1E1B4B", "#312E81", "#5B21B6"];
  return {
    background: `linear-gradient(${angle}deg, ${stops[0]} 0%, ${stops[1]} 55%, ${stops[2]} 100%)`,
    highlight: c?.scale[500] ?? "#7C3AED",
    soft: c?.scale[300] ?? "#a78bfa",
    pale: c?.scale[200] ?? "#c4b5fd",
  };
}

const rgba = (h: string, a: number) => `rgba(${parseInt(h.slice(1, 3), 16)}, ${parseInt(h.slice(3, 5), 16)}, ${parseInt(h.slice(5, 7), 16)}, ${a})`;

/**
 * The style sheet that lays the branding's colours and typeface over globals.css, for all three looks; empty when
 * neither is set. Built only from checked #rrggbb values and our own font names, so nothing typed reaches the page as CSS.
 */
export function brandCss(b: BrandConfig): string {
  const rules: string[] = [];
  const c = brandColors(b);
  if (c) {
    const scale = Object.entries(c.scale).map(([step, value]) => `--wj-brand-${step}:${value};`).join("");
    // The few places globals.css and a page give a colour of their own (`var(--wj-…, #…)`).
    const spots = { "night-1": c.scale[900], "night-2": c.scale[800], "night-text": c.scale[200], "mark-1": c.scale[600], "mark-2": c.scale[500], "mark-3": c.accent, "edge-1": c.scale[300], "edge-2": c.scale[400], "edge-3": c.scale[200], "wave-1": c.scale[400], "wave-2": c.scale[300] };
    rules.push(`:root:root:root{${scale}${Object.entries(spots).map(([k, v]) => `--wj-${k}:${v};`).join("")}}`);
    // The second look is flat and takes everything else from the scale.
    rules.push(
      `:root:root:root:not([data-ui="2"]){--wj-indigo-500:${c.second};--wj-pink-500:${c.accent};--wj-light-blue:${c.scale[50]};` +
        `--wj-gradient-brand:linear-gradient(135deg,${c.scale[500]} 0%,${c.second} 100%);--wj-gradient-text:linear-gradient(90deg,${c.scale[600]} 0%,${c.second} 100%);` +
        `--wj-shadow-brand:0 1px 2px ${rgba(c.scale[800], 0.28)},0 6px 16px -4px ${rgba(c.scale[500], 0.38)},inset 0 1px 0 rgba(255,255,255,.2);` +
        `--wj-shadow-brand-hover:0 1px 2px ${rgba(c.scale[800], 0.3)},0 10px 22px -4px ${rgba(c.scale[500], 0.46)},inset 0 1px 0 rgba(255,255,255,.24)}`,
    );
    rules.push(`:root:root:root[data-ui="3"]{--wj-gradient-brand:linear-gradient(135deg,${c.scale[500]} 0%,${c.second} 55%,${c.accent} 100%);--wj-gradient-text:linear-gradient(90deg,${c.scale[600]} 0%,${c.second} 55%,${c.accent} 100%)}`);
  }
  if (b.font) {
    const stack = `var(--font-${b.font}),ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif`;
    rules.push(`:root:root:root{--font-sans:${stack}}:root:root:root .font-sans,:root:root body{font-family:${stack}}`);
  }
  return rules.join("");
}

/** The address of an uploaded picture. The version is in it, so browsers may keep it for good. */
export type BrandFile = "logo" | "logo-dark" | "icon";
export const brandFile = (file: BrandFile, v: string) => `/api/brand/${file}?v=${v}`;
