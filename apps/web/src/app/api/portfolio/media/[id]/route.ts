import { NextResponse } from "next/server";
import { requireSession } from "@/server/auth";
import { fileResponse } from "@/server/portfolio/file";
import { myPicture } from "@/server/portfolio/portfolio";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** One of the caller's own pictures, for the editor and its preview. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const s = await requireSession();
  if (s instanceof NextResponse) return s;
  const { id } = await ctx.params;
  return fileResponse(() => myPicture(s, id));
}
