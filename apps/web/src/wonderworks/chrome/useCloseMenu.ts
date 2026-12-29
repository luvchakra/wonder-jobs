"use client";
import { useEffect, useRef } from "react";

/**
 * A menu or panel opened from the top bar also closes on Escape and on the browser's Back (a phone's back button or
 * gesture), so it never stays open over the page that comes back. The opener closes it on a tap elsewhere itself.
 */
export function useCloseMenu(open: boolean, close: () => void) {
  const latest = useRef(close);
  useEffect(() => {
    latest.current = close;
  });
  useEffect(() => {
    if (!open) return;
    const shut = () => latest.current();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && shut();
    window.addEventListener("popstate", shut);
    document.addEventListener("keydown", esc);
    return () => {
      window.removeEventListener("popstate", shut);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
}
