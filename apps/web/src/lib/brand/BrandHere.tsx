"use client";
import type { BrandConfig } from "@/domain/platform/brand";
import { currentBrand, setCurrentBrand } from "./current";

/**
 * The branding for a page the browser has to draw by itself. When a page fails or isn't found, Next sends an empty one
 * and React adds the layout in the browser, where the <head> script it inserts never runs. First in <head>, so it is
 * drawn before anything that shows the name.
 */
export function BrandHere({ brand }: { brand: BrandConfig }) {
  if (typeof window !== "undefined" && !Object.keys(currentBrand()).length) setCurrentBrand(brand);
  return null;
}
