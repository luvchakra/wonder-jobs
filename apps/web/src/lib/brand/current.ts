/**
 * The branding in force, readable anywhere without waiting (domain/platform/brand.ts).
 *
 * In a browser it is what the page's <head> script set, before any of our code draws. On a server it is what
 * server/platform/brand.ts last read: at start-up, and again whenever a page or an email is made.
 */
import { brandText, renames, type BrandConfig } from "@/domain/platform/brand";

const holder = globalThis as { __wjBrand?: BrandConfig };
const NONE: BrandConfig = {};

export const currentBrand = (): BrandConfig => holder.__wjBrand ?? NONE;
export function setCurrentBrand(b: BrandConfig) {
  holder.__wjBrand = b;
}

/** Product text with the built-in names as the branding has them. For text that doesn't go through JSX: titles, shares, files. */
export function branded(text: string): string {
  const b = holder.__wjBrand;
  return b && renames(b) ? brandText(text, b) : text;
}

/** Runs in <head>, before anything of ours: `<` is escaped, so no value can close the script. */
export const brandScript = (b: BrandConfig) => `window.__wjBrand=${JSON.stringify(b).replace(/</g, "\\u003c").replace(/\u2028|\u2029/g, " ")}`;
