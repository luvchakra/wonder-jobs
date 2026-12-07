/**
 * The non-production environment marker (owner, 2026-12-07: "put a test marker on the desktop, also in mobile app
 * icon"). `NEXT_PUBLIC_WJ_ENV_LABEL` is set only on the test deployment (Vercel Preview, branch `test`), e.g. "TEST".
 * Unset in production, so production renders exactly as before.
 */
export function envLabel(raw: string | undefined = process.env.NEXT_PUBLIC_WJ_ENV_LABEL): string | null {
  const label = (raw ?? "").trim().toUpperCase().replace(/[^A-Z0-9 -]/g, "").slice(0, 8).trim();
  return label || null;
}
