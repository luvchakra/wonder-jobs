import { after } from "next/server";
import { z } from "zod";
import { FEEDBACK_KIND_IDS, FEEDBACK_MAX, kindLabel } from "@/domain/feedback/feedback";
import { myFeedback, sendFeedback } from "@/server/feedback/feedback";
import { handOverTickets, queueTicket } from "@/server/feedback/tickets";
import { hiringRoute } from "@/server/hiringRoute";
import { notifyContactRecipients } from "@/server/notify";
import { routeFailed } from "@/server/platform/crash";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The feedback the caller sent, and whether the team has handled it. */
export async function GET(req: Request) {
  return hiringRoute(req, async (s) => ({ items: await myFeedback(s) }));
}

const Body = z.object({ id: z.string().uuid(), kind: z.enum(FEEDBACK_KIND_IDS), message: z.string().max(FEEDBACK_MAX + 1000), page: z.string().max(1000).optional() });

/** Send feedback or a complaint about WonderWorks. It is stored first; the team's email copy and the customer ticket go after the answer, and once. */
export async function POST(req: Request) {
  return hiringRoute(
    req,
    async (s, b) => {
      const { row, repeated } = await sendFeedback(s, b, req.headers.get("user-agent"));
      if (!repeated) after(() => notifyContactRecipients({ name: row.name, email: row.email, topic: b.kind === "complaint" ? kindLabel(b.kind) : `Feedback: ${kindLabel(b.kind)}`, message: row.message, page: row.page ?? "the app" }, undefined, "feedback"));
      if (!repeated) {
        // The message is safe whatever happens here: the member is thanked either way.
        const queued = await queueTicket(row).catch((e) => (routeFailed("customer tickets", e), false));
        if (queued) after(() => handOverTickets().catch((e) => routeFailed("customer tickets", e)));
      }
      return { items: await myFeedback(s) };
    },
    { schema: Body, write: true },
  );
}
