/**
 * What a provider said when it refused a request, from its JSON error body ({"message": "…"} or {"error": "…"}), short
 * and without the key it was asked with. Empty when it said nothing readable (an HTML page is never quoted).
 */
export function providerMessage(body: string, key = ""): string {
  let said: unknown;
  try {
    const j = JSON.parse(body) as { message?: unknown; error?: unknown } | null;
    said = j?.message ?? (typeof j?.error === "object" ? (j.error as { message?: unknown } | null)?.message : j?.error);
  } catch {
    return "";
  }
  if (typeof said !== "string") return "";
  return (key ? said.split(key).join("…") : said).replace(/\s+/g, " ").trim().slice(0, 160);
}
