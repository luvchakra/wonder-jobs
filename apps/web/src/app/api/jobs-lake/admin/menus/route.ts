import { NextResponse } from "next/server";
import { MENUS, MENU_IDS, defaultMenu, isMenuId } from "@/domain/navigation/menus";
import { jlError, requireAdmin } from "@/server/jobslake/access";
import { audit } from "@/server/jobslake/core";
import { badJson, json, readJson } from "@/server/jobslake/http";
import { loadMenus, saveMenu } from "@/server/navigation/menus";
import { moduleRowOn, setModuleRow } from "@/server/platform/moduleRow";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Every menu users see that an admin arranges: its items, the order and what's hidden; and whether Find shows the job type bar. Platform admins only. */
export async function GET() {
  const a = await requireAdmin();
  if (a instanceof NextResponse) return a;
  const [saved, moduleRow] = await Promise.all([loadMenus(), moduleRowOn()]);
  return json({ menus: MENU_IDS.map((id) => ({ id, ...MENUS[id], config: saved[id], defaults: defaultMenu(id) })), moduleRow });
}

/** Save one menu's order and hidden items (cleaned: its known items only; an always-shown item is never hidden). */
export async function PUT(req: Request) {
  const a = await requireAdmin();
  if (a instanceof NextResponse) return a;
  const body = (await readJson(req)) as { menu?: unknown } | null;
  if (!body) return badJson();
  if (!isMenuId(body.menu)) return jlError("INVALID_REQUEST", "Unknown menu.", 400);
  const config = await saveMenu(body.menu, body, a.actor);
  await audit(a.actor, "menu.update", undefined, { menu: body.menu, order: config.order, hidden: config.hidden });
  return json({ config });
}

/** Show or hide the job type bar on Find for everyone. Platform admins only; audited. */
export async function PATCH(req: Request) {
  const a = await requireAdmin();
  if (a instanceof NextResponse) return a;
  const on = ((await readJson(req)) as { moduleRow?: unknown } | null)?.moduleRow;
  if (typeof on !== "boolean") return jlError("INVALID_REQUEST", "Say whether the bar is on.", 400);
  return json({ moduleRow: await setModuleRow(on, a.actor) });
}
