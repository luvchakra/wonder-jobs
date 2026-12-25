import type { MetadataRoute } from "next";
import { headers } from "next/headers";
import { brandName, BUILT_IN } from "@/domain/platform/brand";
import { branded } from "@/lib/brand/current";
import { envLabel } from "@/lib/envLabel";
import { loadBrand } from "@/server/platform/brand";

/**
 * Web app manifest — makes WonderWorks installable (Chrome/Edge "Install app", Android "Add to Home screen").
 *
 * The icons carry `?v=` (ICON_VERSION): bump it whenever the icon changes, so a phone that already installed the app
 * sees a new icon URL and fetches it (Android refreshes an installed app when its manifest icons change).
 *
 * `related_applications` lists this web app itself so a normal browser tab can ask
 * `navigator.getInstalledRelatedApps()` whether it's already installed and keep the install banner away
 * (WJ-301). Browsers only honour a same-origin entry, so the absolute URL is built from the host that
 * asked — production, a preview deployment or localhost each name themselves. That makes this route
 * dynamic, which costs nothing for a file this small.
 */
/** The home-screen icon's version (2: the rounded-wings mark on white, 2026-10-29). */
const ICON_VERSION = 2;

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const [h, brand] = await Promise.all([headers(), loadBrand()]);
  const appName = brandName(brand);
  const host = h.get("host") ?? h.get("x-forwarded-host");
  const local = !!host && /^(localhost|127\.0\.0\.1)(:|$)/.test(host);
  const proto = h.get("x-forwarded-proto")?.split(",")[0]?.trim() || (local ? "http" : "https");
  // A test deployment names itself and versions its icons apart, so its installed app reads "WonderWorks TEST".
  const label = envLabel();
  const v = [ICON_VERSION, brand.icon?.v, label?.toLowerCase()].filter(Boolean).join("-");
  return {
    id: "/app",
    name: label ? `${appName} ${label}` : appName,
    // Phones cut a long name under the icon, so the label has to come early.
    short_name: label ? `${brand.shortName ?? (appName === BUILT_IN.name ? "WW" : appName)} ${label}` : (brand.shortName ?? appName),
    description: brand.description ?? branded("WonderWorks scans the market, finds opportunities that actually fit you, and helps you take the next step."),
    start_url: "/app",
    scope: "/",
    display: "standalone",
    orientation: "portrait-primary",
    background_color: "#f6f6fb",
    theme_color: "#f6f6fb",
    categories: ["business", "productivity"],
    icons: [
      { src: `/icon-192.png?v=${v}`, sizes: "192x192", type: "image/png", purpose: "any" },
      { src: `/icon-512.png?v=${v}`, sizes: "512x512", type: "image/png", purpose: "any" },
      { src: `/icon-512-maskable.png?v=${v}`, sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    // Real screens from the product (the landing page's own captures), for Chrome's richer install sheet.
    screenshots: [
      { src: "/landing/step-4-ready.webp", sizes: "716x958", type: "image/webp", form_factor: "narrow", label: "Ready to apply: résumé, details and answers checked" },
      { src: "/landing/step-1-search.webp", sizes: "780x620", type: "image/webp", form_factor: "wide", label: branded("Tell Wonder the role and see the jobs it found") },
      { src: "/landing/step-6-pipeline.webp", sizes: "780x606", type: "image/webp", form_factor: "wide", label: "Track every application in Pipeline" },
    ],
    related_applications: host ? [{ platform: "webapp", url: `${proto}://${host}/manifest.webmanifest` }] : [],
    prefer_related_applications: false,
    shortcuts: [
      { name: "Find jobs", url: "/app/jobs", description: "Your jobs, ranked by fit" },
      { name: "Jobs", url: "/app/jobs", description: branded("See every opportunity Wonder has found") },
      { name: "Applications", url: "/app/applications", description: "Track your in-progress applications" },
    ],
  };
}
