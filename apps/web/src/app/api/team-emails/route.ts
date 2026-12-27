import { NextResponse } from "next/server";
import { bearerMatches } from "@/server/crypto";
import { teamEmailsToken } from "@/server/gateway/secrets";
import { askPortal, isTeamEmail } from "@/server/platform/teamEmails";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 15;

/**
 * Who gets one of the team's emails, for the collection runner on GitHub, which doesn't hold the portal's key
 * (server/platform/teamEmails.ts). The runner proves itself with a token derived from the encryption key it shares with
 * the site. When the portal has no usable answer this says so, and the runner uses the app's own setting.
 */
export async function POST(req: Request) {
  if (!bearerMatches(req, teamEmailsToken())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const id = ((await req.json().catch(() => null)) as { send?: unknown } | null)?.send;
  if (!isTeamEmail(id)) return NextResponse.json({ error: "Unknown email" }, { status: 400 });
  // With no key here there is nobody to ask; never the runner's way round again.
  const to = process.env.PORTAL_EMAIL_KEY ? await askPortal(id) : null;
  return to ? NextResponse.json({ ok: true, to }, { headers: { "cache-control": "no-store" } }) : NextResponse.json({ error: "No answer" }, { status: 502 });
}
