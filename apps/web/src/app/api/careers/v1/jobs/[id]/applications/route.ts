import { after } from "next/server";
import { z } from "zod";
import { careersRoute } from "@/server/careersRoute";
import { submitApplication } from "@/server/careers";
import { applicationFields, readApplicationForm } from "@/server/careersForm";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

const Body = z.object({
  ...applicationFields,
});

/** An applicant applies on the career site (JSON with a résumé link, or a multipart form with the file as `resume`); the emails go out once the answer is sent. */
export async function POST(req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  return careersRoute(
    req,
    async (site, { resume, ...input }) => {
      const { id: applicationId, notify } = await submitApplication(site, id, input, resume);
      after(notify);
      return { ok: true, id: applicationId };
    },
    { schema: Body, write: true, read: readApplicationForm },
  );
}
