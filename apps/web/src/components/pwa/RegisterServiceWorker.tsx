"use client";
import { useEffect } from "react";
import { currentBrand } from "@/lib/brand/current";

/**
 * The branding's name and icon, where the worker finds them when it runs without a page (public/sw.js). Not in the
 * worker's own address: a new address replaces the worker, and a page opened at that moment waits for it.
 */
async function leaveBrand() {
  const { name, icon } = currentBrand();
  if (!name && !icon) return void (await caches.delete("wj-brand"));
  await (await caches.open("wj-brand")).put("/brand", Response.json({ name, icon: icon?.v }));
}

/** Registers /public/sw.js so the app is installable. Production only — a cached SW fighting next dev's HMR is a bad time. */
export function RegisterServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch(() => {
      // Installability is a nice-to-have, not load-bearing — fail silently.
    });
    leaveBrand().catch(() => undefined);
  }, []);
  return null;
}
