import { z } from "zod";
import { hiringRoute } from "@/server/hiringRoute";
import { comment, like, MAX_REMARK, removeComment, reportRemark } from "@/server/portfolio/talk";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const slug = z.string().min(3).max(40);
const id = z.string().max(60);
const Act = z.discriminatedUnion("action", [
  z.object({ action: z.literal("like"), slug, on: z.boolean(), confirmed: z.boolean().optional() }),
  z.object({ action: z.literal("comment"), slug, body: z.string().max(MAX_REMARK * 2), as: z.string().max(80), confirmed: z.boolean().optional() }),
  z.object({ action: z.literal("remove"), slug, id }),
  z.object({ action: z.literal("report"), slug, id, reason: z.string().max(500) }),
]);

/** A member's like, comment, removal or report on someone's portfolio. Each answers with what they now see under the page. */
export async function POST(req: Request) {
  return hiringRoute(
    req,
    async (s, b) => {
      if (b.action === "like") return like(s, b.slug, b.on, !!b.confirmed);
      if (b.action === "comment") return comment(s, b.slug, b.body, b.as, !!b.confirmed);
      return b.action === "remove" ? removeComment(s, b.slug, b.id) : reportRemark(s, b.slug, b.id, b.reason);
    },
    { schema: Act, write: true },
  );
}
