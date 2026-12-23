import { fileResponse, viewerOf } from "@/server/portfolio/file";
import { portfolioPicture } from "@/server/portfolio/portfolio";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** A picture on a portfolio, only when a section this viewer sees shows it. */
export async function GET(_req: Request, ctx: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await ctx.params;
  return fileResponse(async () => portfolioPicture(slug, id, await viewerOf()));
}
