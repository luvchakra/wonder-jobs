import type { NextConfig } from "next";
import { COURSE_MEDIA_ORIGIN } from "./src/domain/skills/courseMedia";

/**
 * Security headers on every response (OWASP Secure Headers).
 *
 * The CSP pins where scripts, styles, images and connections may come from. `script-src` still
 * allows inline scripts: Next.js inlines its hydration data and the app layout inlines its early
 * state fetch, and nonces would force every page to render dynamically. What it does stop is
 * loading or exfiltrating to any origin not listed here, framing by other sites, plugins, and
 * `<base>` / form hijacking. Stripe's checkout opens its own page by navigation. Razorpay's checkout window opens over
 * the page (its script and frames), so Razorpay's checkout hosts are allowed, as Razorpay documents.
 */
function contentSecurityPolicy(): string {
  const dev = process.env.NODE_ENV !== "production";
  const supabase = process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL ?? "";
  let supabaseOrigins: string[] = [];
  try {
    if (supabase) {
      const u = new URL(supabase);
      supabaseOrigins = [u.origin, `wss://${u.host}`];
    }
  } catch {
    supabaseOrigins = [];
  }
  const directives: Record<string, string[]> = {
    "default-src": ["'self'"],
    // Vercel's preview toolbar (vercel.live) only appears on preview deployments.
    "script-src": ["'self'", "'unsafe-inline'", "https://vercel.live", "https://checkout.razorpay.com", ...(dev ? ["'unsafe-eval'"] : [])],
    "style-src": ["'self'", "'unsafe-inline'", "https://vercel.live"],
    "img-src": ["'self'", "data:", "blob:", "https://vercel.live", "https://vercel.com", "https://cdn.razorpay.com"],
    "font-src": ["'self'", "data:", "https://vercel.live", "https://assets.vercel.com"],
    "connect-src": ["'self'", ...supabaseOrigins, "https://vercel.live", "wss://ws-us3.pusher.com", "https://api.razorpay.com", "https://lumberjack.razorpay.com", ...(dev ? ["ws:", "http://localhost:*"] : [])],
    // YouTube: a course's public page (/courses/<slug>) plays its videos from there, once someone presses play.
    "frame-src": ["https://www.youtube-nocookie.com", "https://vercel.live", "https://api.razorpay.com", "https://checkout.razorpay.com"],
    "worker-src": ["'self'", "blob:"],
    "manifest-src": ["'self'"],
    // The private bucket holding WonderWorks' own courses (Skill Up); captions are read by the server and played from a blob.
    "media-src": ["'self'", "blob:", COURSE_MEDIA_ORIGIN],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
    "frame-ancestors": ["'none'"],
  };
  const csp = Object.entries(directives).map(([k, v]) => `${k} ${v.join(" ")}`);
  // Only on Vercel, which always serves HTTPS: a local `next start` (and the E2E suite) runs on plain http.
  if (process.env.VERCEL) csp.push("upgrade-insecure-requests");
  return csp.join("; ");
}

const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy() },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // The microphone is used for dictation on our own pages only; nothing else is ever requested.
  { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=(), payment=(), usb=(), serial=(), bluetooth=(), interest-cohort=()" },
  // allow-popups: the apply flow keeps a handle on the employer tab it opened, so a candidate's half-filled
  // form is reused rather than reloaded; plain same-origin would sever that handle.
  { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
  { key: "X-DNS-Prefetch-Control", value: "off" },
];

const nextConfig: NextConfig = {
  // Next.js packs the picture library sharp (47 MB) into every page's function, and every kept release stores them all;
  // the free plan stores 10 GB. Only a shared link's picture calls it (server/skillup/share.ts): a new route that does
  // must be added to the includes. next/image doesn't need it, Vercel resizes those itself. npm hoists both folders to
  // the repository's root (WJ-1758).
  outputFileTracingExcludes: { "/**": ["../../node_modules/sharp/**/*", "../../node_modules/@img/**/*"] },
  outputFileTracingIncludes: {
    "/s/*/*/opengraph-image*": ["../../node_modules/sharp/**/*", "../../node_modules/detect-libc/**/*", "../../node_modules/semver/**/*", "../../node_modules/@img/{colour,sharp-linux-x64,sharp-libvips-linux-x64}/**/*"],
  },
  // Auto-memoizes components and hooks so re-renders stay cheap without hand-written memo.
  reactCompiler: true,
  // Don't advertise the framework in every response.
  poweredByHeader: false,
  // Types are checked once per change, by CI's Typecheck job (`next typegen` + `tsc`, the same route
  // types `next build` would check), which must pass before a PR merges. On CI and Vercel the build's
  // own TypeScript pass repeated that work (17 s in CI, up to 26 s of a production deploy). Local
  // builds still check.
  typescript: { ignoreBuildErrors: Boolean(process.env.CI || process.env.VERCEL) },
  experimental: {
    // Keep visited product pages in the client router cache: back/forward and
    // repeat navigations render instantly instead of refetching the segment.
    staleTimes: { dynamic: 300, static: 300 },
  },
  // Setup to-do and Partners & gateway became one page, Import (2026-11-02); old links still land there.
  async redirects() {
    return [
      { source: "/platform/jobs-lake/setup", destination: "/platform/jobs-lake/import", permanent: true },
      { source: "/platform/jobs-lake/gateway", destination: "/platform/jobs-lake/import", permanent: true },
      // The browser helper's download, under the product's old name.
      { source: "/wonderjobs-extension.zip", destination: "/wonderworks-helper.zip", permanent: true },
      // Folded into another page by the admin menu redesign (2026-11-02).
      { source: "/platform/jobs-lake/alerts", destination: "/platform/jobs-lake/health", permanent: true },
      { source: "/platform/jobs-lake/credentials", destination: "/platform/jobs-lake/keys", permanent: true },
    ];
  },
  async headers() {
    // An applicant's status page carries their token in its address: no referrer at all leaves it.
    const noReferrer = [{ key: "Referrer-Policy", value: "no-referrer" }];
    return [
      { source: "/:path*", headers: securityHeaders },
      { source: "/careers/status", headers: noReferrer },
      { source: "/careers/:slug/status", headers: noReferrer },
    ];
  },
};

export default nextConfig;
