import { NextResponse } from "next/server";
import { requireSession } from "@/server/auth";
import { signTenantForCalendar } from "@/server/calendarToken";

export const runtime = "nodejs";

/** The signed, cookie-less feed URL for the signed-in tenant, to paste into Google/Outlook/Apple Calendar's "subscribe by URL". */
export async function GET(req: Request) {
  const session = await requireSession();
  if (session instanceof NextResponse) return session;
  const signature = signTenantForCalendar(session.tenantId);
  const url = new URL(`/api/calendar/${session.tenantId}/${signature}`, req.url);
  return NextResponse.json({ url: url.toString() });
}
