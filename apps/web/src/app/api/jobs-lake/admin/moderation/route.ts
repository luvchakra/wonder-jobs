import { NextResponse } from "next/server";
import { jlError, requireAdmin } from "@/server/jobslake/access";
import { json, readJson } from "@/server/jobslake/http";
import { deleteListing, moderationQueue, setListingAction, setThreshold } from "@/server/moderation";
import { decideMember, isMemberAction, liftSuspension, memberQueue, suspendReported, suspendedPeople } from "@/server/memberReports";
import { HiringError } from "@/server/hiring";
import { PORTFOLIO } from "@/server/portfolio/portfolio";
import { isModuleId } from "@/modules/registry";

export const runtime = "nodejs";

/** Admin → Moderation: reported people, posts and messages, every reported or acted-on listing (never who reported), and the threshold. */
export async function GET() {
  const a = await requireAdmin();
  if (a instanceof NextResponse) return a;
  const [listings, members, suspended] = await Promise.all([moderationQueue(), memberQueue(), suspendedPeople()]);
  return json({ ...listings, members, suspended });
}

/** Decide on a reported person, post or message; suspend the person behind it, or lift that; hide, ban, restore or delete a listing; or set the report threshold. Platform admins only; audited. */
export async function POST(req: Request) {
  const a = await requireAdmin();
  if (a instanceof NextResponse) return a;
  const b = (await readJson(req)) as { action?: unknown; module?: unknown; id?: unknown; reason?: unknown; title?: unknown; threshold?: unknown; key?: unknown; decision?: unknown } | null;
  const action = typeof b?.action === "string" ? b.action : "";
  if (action === "threshold") return json({ threshold: await setThreshold(a.actor, Number(b?.threshold)) });
  if (action === "member") {
    if (typeof b?.key !== "string" || !isMemberAction(b.decision)) return jlError("INVALID_REQUEST", "Name the report and the decision.", 400);
    try {
      await decideMember(a.actor, b.key.slice(0, 200), b.decision);
      return json({ ok: true });
    } catch (e) {
      if (e instanceof HiringError) return jlError("INVALID_REQUEST", e.message, e.status);
      throw e;
    }
  }
  if (action === "suspend" || action === "lift") {
    const id = action === "suspend" ? b?.key : b?.id;
    if (typeof id !== "string" || !id) return jlError("INVALID_REQUEST", "Name the report or the suspension.", 400);
    try {
      if (action === "suspend") await suspendReported(a.actor, id.slice(0, 200), typeof b?.reason === "string" ? b.reason : "");
      else await liftSuspension(a.actor, id.slice(0, 200));
      return json({ ok: true });
    } catch (e) {
      if (e instanceof HiringError) return jlError("INVALID_REQUEST", e.message, e.status);
      throw e;
    }
  }
  const mod = typeof b?.module === "string" ? b.module : "";
  const id = typeof b?.id === "string" ? b.id.slice(0, 200) : "";
  const reason = typeof b?.reason === "string" ? b.reason : "";
  const title = typeof b?.title === "string" ? b.title : undefined;
  if (!(isModuleId(mod) || mod === PORTFOLIO) || !id) return jlError("INVALID_REQUEST", "Name the module and the listing.", 400);
  if (action === "ban" && !reason.trim()) return jlError("INVALID_REQUEST", "A ban needs its reason (e.g. the authority's notice).", 400);
  if (action === "hide" || action === "ban" || action === "restore") return json({ entry: await setListingAction(a.actor, mod, id, action === "hide" ? "hidden" : action === "ban" ? "banned" : "restored", reason, title) });
  if (action === "delete") {
    try {
      return json(await deleteListing({ admin: a.actor }, mod, id, reason));
    } catch (e) {
      return jlError("INVALID_REQUEST", (e as Error).message, (e as { status?: number }).status ?? 400);
    }
  }
  return jlError("INVALID_REQUEST", "Unknown action.", 400);
}
