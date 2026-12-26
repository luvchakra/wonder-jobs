import { z } from "zod";
import { hiringRoute } from "@/server/hiringRoute";
import { previewAround } from "@/server/portfolio/around";
import { myPortfolio, publishPortfolio, saveDraft, unpublishPortfolio } from "@/server/portfolio/portfolio";
import { writePortfolio } from "@/server/portfolio/story";

export const maxDuration = 60;
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The caller's own portfolio: their choices, what it can be made from, and where it stands. */
export async function GET(req: Request) {
  return hiringRoute(req, async (s) => {
    const [mine, around] = await Promise.all([myPortfolio(s), previewAround(s)]);
    return { ...mine, around };
  });
}

/** Keep the caller's choices (the server caps and cleans them). Never changes the live page. */
export async function PUT(req: Request) {
  if (Number(req.headers.get("content-length") ?? 0) > 200_000) return Response.json({ error: "That's too much for one page." }, { status: 413 });
  return hiringRoute(req, (s, b) => saveDraft(s, b.draft), { schema: z.object({ draft: z.record(z.string(), z.unknown()) }), write: true });
}

const Act = z.discriminatedUnion("action", [
  // Publish the page the caller is looking at in the preview (`hash` is that page's), checked on the server.
  z.object({ action: z.literal("publish"), hash: z.string().min(1).max(40), confirmed: z.boolean().optional() }),
  z.object({ action: z.literal("unpublish") }),
  // Write the page's first version, from the choices already saved. It comes back as a draft; nothing is saved or published.
  z.object({ action: z.literal("write") }),
]);
export async function POST(req: Request) {
  return hiringRoute(req, async (s, b) => (b.action === "publish" ? { status: await publishPortfolio(s, b.hash, b.confirmed) } : b.action === "write" ? writePortfolio(s) : unpublishPortfolio(s)), { schema: Act, write: true });
}
