import { fileResponse, viewerOf } from "@/server/portfolio/file";
import { portfolioPhoto } from "@/server/portfolio/portfolio";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The photo on a portfolio, for someone who may open it, while its owner shows it. */
export async function GET(_req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  return fileResponse(async () => portfolioPhoto(slug, await viewerOf()));
}
