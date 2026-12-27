import { NextResponse } from "next/server";
import { readUi } from "@/server/platform/ui";

export const runtime = "nodejs";
// Made once and kept, as every visitor's browser asks for it: remade when an admin switches (admin/ui/route.ts), and
// every hour in case that was missed. A read that fails is never kept: the last answer stays.
export const dynamic = "force-static";
export const revalidate = 3600;

/**
 * Which UI the platform shows (1, 2 or 3), the same for everyone (set in Admin → Settings). Nothing in it is anyone's
 * data. A browser keeps it for a minute, so a switch reaches every user within a minute or so.
 */
export async function GET() {
  const { version } = await readUi();
  return NextResponse.json({ version }, { headers: { "cache-control": "public, max-age=60" } });
}
