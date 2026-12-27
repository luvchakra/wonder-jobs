import { after } from "next/server";
import { z } from "zod";
import { HiringError } from "@/server/hiring";
import { hiringRoute } from "@/server/hiringRoute";
import { notifyContactRecipients } from "@/server/notify";
import { isErased } from "@/server/privacy/records";
import { myFounding } from "@/server/network/founding";
import { myRequests, requestCourse, requestMessage } from "@/server/skillup/courseRequests";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The courses the caller asked for, and where each request stands. `founding`: they are a Founding member, whose requests the team reads first. */
export async function GET(req: Request) {
  return hiringRoute(req, async (s) => {
    const [items, founding] = await Promise.all([myRequests(s), myFounding(s)]);
    return { items, founding };
  });
}

const text = z.string().max(4000);
const Body = z.object({ id: z.string().uuid(), topic: text, covers: text, field: text.optional(), level: text.optional(), goal: text.optional(), format: text.optional() });

/** Ask for a course. It is stored first; the team's email copy goes after the answer, and once. */
export async function POST(req: Request) {
  return hiringRoute(
    req,
    async (s, { id, ...input }) => {
      // A device still signed in after the account was deleted must not write it back into existence.
      if (await isErased(s.tenantId)) throw new HiringError("This account was deleted.", 403);
      const { row, repeated } = await requestCourse(s, id, input);
      if (!repeated) after(() => notifyContactRecipients({ name: row.name, email: row.email, topic: "Course request", message: requestMessage(row), page: "/app/skill-up/request" }, undefined, "course-request"));
      return { items: await myRequests(s) };
    },
    { schema: Body, write: true },
  );
}
