"use client";
import { useEffect, type CSSProperties } from "react";
import { ErrorPage } from "@/components/feedback/ErrorPage";
import { effectiveUi, UI_PREVIEW_KEY, UI_STORED_KEY } from "@/domain/platform/ui";
import "./globals.css";

/** The app's typefaces are set up by the root layout, which is what broke: the device's own stands in. */
const FONTS = Object.fromEntries(["--font-poppins", "--font-inter", "--font-jakarta"].map((v) => [v, "system-ui, sans-serif"])) as CSSProperties;

/** The root layout itself broke, so this is the whole document, in the look this browser last knew. */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    try {
      const ui = effectiveUi(localStorage.getItem(UI_STORED_KEY), localStorage.getItem(UI_PREVIEW_KEY));
      if (ui !== 1) document.documentElement.setAttribute("data-ui", String(ui));
    } catch {
      /* storage off: the first UI */
    }
  }, []);
  return (
    <html lang="en" suppressHydrationWarning style={FONTS}>
      <body>
        <title>Something went wrong · WonderWorks</title>
        <ErrorPage error={error} retry={retry} whole />
      </body>
    </html>
  );
}
