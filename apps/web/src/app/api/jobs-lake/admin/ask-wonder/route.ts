import { NextResponse } from "next/server";
import { cleanLimit, hasOwnLimit, isAiFeature, MAX_LIMIT_USD, type AiBudgetChange } from "@/domain/ai/budget";
import { aiReport, setAiBudget } from "@/server/ai/budget";
import { jlError, requireAdmin } from "@/server/jobslake/access";
import { audit } from "@/server/jobslake/core";
import { badJson, json, readJson } from "@/server/jobslake/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** What WonderWorks AI has cost by feature, its switches and its monthly limit. Platform admins only; totals, never what was asked or a name. */
export async function GET() {
  const a = await requireAdmin();
  if (a instanceof NextResponse) return a;
  return json({ report: await aiReport() });
}

/** Turn AI or one feature's AI on or off, or change the limit; in force from the next request, and audited. */
export async function PUT(req: Request) {
  const a = await requireAdmin();
  if (a instanceof NextResponse) return a;
  const body = (await readJson(req)) as { enabled?: unknown; limitUsd?: unknown; feature?: { id?: unknown; on?: unknown; limitUsd?: unknown } | null } | null;
  if (!body) return badJson();
  const to: AiBudgetChange = {};
  if (body.enabled !== undefined) {
    if (typeof body.enabled !== "boolean") return jlError("INVALID_REQUEST", "Choose on or off.", 400);
    to.enabled = body.enabled;
  }
  const badLimit = () => jlError("INVALID_REQUEST", `The limit is an amount from $0 to $${MAX_LIMIT_USD}.`, 400);
  if (body.limitUsd !== undefined) {
    const limit = cleanLimit(body.limitUsd);
    if (limit === null) return badLimit();
    to.limitUsd = limit;
  }
  if (body.feature !== undefined) {
    const { id, on, limitUsd } = body.feature ?? {};
    if (!isAiFeature(id)) return jlError("INVALID_REQUEST", "Choose a feature.", 400);
    if (limitUsd !== undefined) {
      const limit = cleanLimit(limitUsd);
      if (limit === null) return badLimit();
      if (!hasOwnLimit(id)) return jlError("INVALID_REQUEST", "This feature shares the monthly limit.", 400);
      to.feature = { id, limitUsd: limit };
    } else if (typeof on === "boolean") to.feature = { id, on };
    else return jlError("INVALID_REQUEST", "Choose on or off.", 400);
  }
  if (!Object.keys(to).length) return jlError("INVALID_REQUEST", "Nothing to change.", 400);
  await setAiBudget(to, a.actor);
  await audit(a.actor, "ai_budget.update", undefined, { ...to });
  return json({ report: await aiReport() });
}
