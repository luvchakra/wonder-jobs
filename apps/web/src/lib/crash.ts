import { cleanMessage, cleanPath, isNoise } from "@/domain/platform/crash";

const sent = new Set<string>();

/** Tells the server this page broke: what and where, cleaned here before it leaves the browser. Each once per page load, five at most. */
export function reportBrowserCrash(error: unknown): void {
  // A digest means the server threw it and has already reported it.
  if (typeof error === "object" && error && "digest" in error && error.digest) return;
  const raw = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  if (process.env.NODE_ENV !== "production" || isNoise(raw)) return;
  const message = cleanMessage(raw);
  if (sent.has(message) || sent.size >= 5) return;
  sent.add(message);
  void fetch("/api/crash", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ message, path: cleanPath(location.pathname) }), keepalive: true }).catch(() => undefined);
}
