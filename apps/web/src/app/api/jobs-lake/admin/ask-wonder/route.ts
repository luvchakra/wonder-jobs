import { NextResponse } from "next/server";
import { cleanLimit, MAX_LIMIT_USD } from "@/domain/ask/budget";
import { askAiReport, setAskAi } from "@/server/ai/askBudget";
import { platformUsageReport } from "@/server/ai/platformUsage";
import { jlError, requireAdmin } from "@/server/jobslake/access";
import { audit } from "@/server/jobslake/core";
import { badJson, json, readJson } from "@/server/jobslake/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** What Ask Wonder's AI has cost, its switch and its monthly limit; and what the other AI features used. Platform admins only; totals, never a question or a name. */
export async function GET() {
  const a = await requireAdmin();
  if (a instanceof NextResponse) return a;
  const [report, others] = await Promise.all([askAiReport(), platformUsageReport()]);
  return json({ report, others });
}

/** Turn it on or off, or change the limit; in force from the next question, and audited. */
export async function PUT(req: Request) {
  const a = await requireAdmin();
  if (a instanceof NextResponse) return a;
  const body = (await readJson(req)) as { enabled?: unknown; limitUsd?: unknown } | null;
  if (!body) return badJson();
  const to: { enabled?: boolean; limitUsd?: number } = {};
  if (body.enabled !== undefined) {
    if (typeof body.enabled !== "boolean") return jlError("INVALID_REQUEST", "Choose on or off.", 400);
    to.enabled = body.enabled;
  }
  if (body.limitUsd !== undefined) {
    const limit = cleanLimit(body.limitUsd);
    if (limit === null) return jlError("INVALID_REQUEST", `The limit is an amount from $0 to $${MAX_LIMIT_USD}.`, 400);
    to.limitUsd = limit;
  }
  if (to.enabled === undefined && to.limitUsd === undefined) return jlError("INVALID_REQUEST", "Nothing to change.", 400);
  await setAskAi(to, a.actor);
  await audit(a.actor, "ask_wonder_ai.update", undefined, to);
  return json({ report: await askAiReport() });
}
