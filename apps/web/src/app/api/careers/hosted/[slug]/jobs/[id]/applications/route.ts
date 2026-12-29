import { after } from "next/server";
import { z } from "zod";
import { hostedCareersRoute } from "@/server/hostedCareersRoute";
import { HiringError } from "@/server/hiring";
import { submitApplication } from "@/server/careers";
import { applicationFields, readApplicationForm } from "@/server/careersForm";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ slug: string; id: string }> };

const Body = z.object({
  ...applicationFields,
  // Hidden from people; anything typed here is a bot.
  website: z.string().max(200).optional(),
});

/** An applicant applies on a careers page WonderWorks hosts; the emails go out once the answer is sent. */
export async function POST(req: Request, ctx: Ctx) {
  const { slug, id } = await ctx.params;
  return hostedCareersRoute(
    req,
    slug,
    async (site, b) => {
      if (b.website) throw new HiringError("Your application couldn't be sent.");
      const { website: _bot, resume, ...input } = b;
      void _bot;
      const { notify } = await submitApplication(site, id, input, resume);
      after(notify);
      return { ok: true };
    },
    { schema: Body, perHour: 10, read: readApplicationForm },
  );
}
