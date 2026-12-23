import type { Metadata, Viewport } from "next";
import { Geist_Mono, Inter, Plus_Jakarta_Sans, Poppins } from "next/font/google";
import { RegisterServiceWorker } from "@/components/pwa/RegisterServiceWorker";
import { InstallBanner } from "@/components/pwa/InstallBanner";
import { INSTALL_EARLY_CAPTURE } from "@/lib/installBanner";
import { siteUrl } from "@/lib/siteUrl";
import { UI_EARLY_APPLY } from "@/domain/platform/ui";
import { LaunchSplash, SPLASH_EARLY } from "@/components/pwa/LaunchSplash";
import { UiSync } from "@/lib/ui";
import { envLabel } from "@/lib/envLabel";
import { EnvMarker } from "@/components/env/EnvMarker";
import "./globals.css";

// The WonderWorks typeface (docs/WONDERWORKS_PLATFORM.md §9). Not a variable font, so the four weights the UI
// uses are listed: normal, medium, semibold, bold.
const poppins = Poppins({ variable: "--font-poppins", subsets: ["latin"], weight: ["400", "500", "600", "700"], display: "swap" });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
// The second UI's typeface (domain/platform/ui.ts). Not preloaded: only a browser showing the second UI fetches it.
const inter = Inter({ variable: "--font-inter", subsets: ["latin"], display: "swap", preload: false });
// The third UI's typeface. Not preloaded either: only a browser showing the third UI fetches it.
const jakarta = Plus_Jakarta_Sans({ variable: "--font-jakarta", subsets: ["latin"], display: "swap", preload: false });

const TITLE = "WonderWorks — Your next opportunity is out there. Wonder finds it.";
// A test deployment prefixes every tab title and the home-screen name with its label (lib/envLabel.ts).
const ENV = envLabel();
const APP_NAME = ENV ? `WonderWorks ${ENV}` : "WonderWorks";
const DESCRIPTION =
  "WonderWorks is your AI job-search agent. It scans the market, finds opportunities that actually fit you, and helps you take the next step — with less effort and more clarity.";

export const metadata: Metadata = {
  // Without this, Next emits *relative* og:image URLs and no link-preview scraper can fetch them —
  // which is why a shared link used to show a title and description but no logo.
  metadataBase: siteUrl(),
  title: { default: ENV ? `[${ENV}] ${TITLE}` : TITLE, template: ENV ? `[${ENV}] %s · WonderWorks` : "%s · WonderWorks" },
  description: DESCRIPTION,
  applicationName: "WonderWorks",
  // manifest.ts and apple-icon.tsx are picked up automatically by their file names; this fills in the
  // iOS-specific "add to home screen" tags that a web manifest alone doesn't cover.
  appleWebApp: { capable: true, title: APP_NAME, statusBarStyle: "default" },
  // Next now writes `capable` as the standard `mobile-web-app-capable`; older iOS versions only read the
  // Apple-prefixed tag, so it's set explicitly too (WJ-301).
  other: { "apple-mobile-web-app-capable": "yes" },
  // `opengraph-image.tsx` supplies the image itself, by file convention, for every page that doesn't
  // override it. `title`/`description` are deliberately *not* pinned here: leaving them out lets each
  // page's own title and description flow into og:title/og:description, so a shared link names the
  // page rather than always saying "WonderJobs".
  openGraph: { type: "website", siteName: "WonderWorks", url: siteUrl(), locale: "en_US" },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // data-ui is set by the early script before React hydrates, so its mismatch on <html> is expected.
    <html lang="en" suppressHydrationWarning className={`${poppins.variable} ${geistMono.variable} ${inter.variable} ${jakarta.variable} h-full antialiased`}>
      <head>
        {/* The phone's status bar. Our own tag, not `viewport.themeColor`: Next writes that one again on every page change,
            which put the first UI's grey back over the third UI's white (lib/ui.tsx sets it). */}
        <meta name="theme-color" content="#f6f6fb" />
        {/* impact.com affiliate site verification (owner, 2026-11-05). It reads a `value` attribute, which Next's metadata
            API can't write (it writes `content`), so the tag is plain markup. */}
        <meta name="impact-site-verification" {...{ value: "e7bc1d92-3f06-475c-bd7d-2d308db27727" }} />
        {/* Holds Chromium's install prompt if it fires before the app's JavaScript loads (WJ-301). */}
        <script dangerouslySetInnerHTML={{ __html: INSTALL_EARLY_CAPTURE }} />
        {/* The first, second or third UI, as this browser last knew it, before anything paints. */}
        <script dangerouslySetInnerHTML={{ __html: UI_EARLY_APPLY }} />
        {/* Opened from the home screen: the launch splash, before anything paints (components/pwa/LaunchSplash.tsx). */}
        <script dangerouslySetInnerHTML={{ __html: SPLASH_EARLY }} />
      </head>
      <body className="min-h-full flex flex-col">
        <LaunchSplash />
        {/* Phones and tablets only, when this browser can install the app and it isn't installed. */}
        <InstallBanner />
        <UiSync />
        {children}
        <RegisterServiceWorker />
        <EnvMarker />
      </body>
    </html>
  );
}
