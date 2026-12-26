import { NextResponse } from "next/server";
import { requireSession } from "@/server/auth";
import { isErased } from "@/server/privacy/records";
import { rateLimit } from "@/server/rateLimit";
import { keepServerInbox } from "@/server/notifications/inbox";
import { followCareer } from "@/server/network/network";
import { isStateStoreName, MAX_BATCH_BYTES, MAX_STATE_BYTES, stateStore, type StateStoreName } from "@/server/state";
import { routeFailed } from "@/server/platform/crash";

export const runtime = "nodejs";

/** GET → every store document of the tenant in one response: `{ docs: { [store]: { state, version, updatedAt } } }`. */
export async function GET() {
  const session = await requireSession();
  if (session instanceof NextResponse) return session;
  const { tenantId } = session;
  try {
    const docs = await stateStore.getAll(tenantId);
    return NextResponse.json({ docs }, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    routeFailed("state load failed", e);
    return NextResponse.json({ error: "Your data couldn't be loaded just now" }, { status: 503 });
  }
}

/**
 * PUT { docs: { [store]: state }, versions: { [store]: the version each was made from } } → `{ saved, conflicts }`.
 * A document changed since that version isn't written over: it comes back under `conflicts`, for the browser to merge
 * and save again (WJ-1340). Unknown stores are rejected. A tab opened before this sends no versions and saves as it
 * did, until it's reloaded.
 */
export async function PUT(req: Request) {
  const session = await requireSession();
  if (session instanceof NextResponse) return session;
  const { tenantId } = session;
  const rl = rateLimit(`state:${tenantId}`, { capacity: 120, refillPerSec: 4 });
  // A device still holding a valid token after the account was deleted must not write it back into existence.
  if (await isErased(tenantId).catch(() => false)) return NextResponse.json({ error: "This account was deleted." }, { status: 410 });
  if (!rl.ok) return NextResponse.json({ error: "Too many updates" }, { status: 429, headers: { "retry-after": String(rl.retryAfterSec) } });
  const text = await req.text();
  if (text.length > MAX_BATCH_BYTES) return NextResponse.json({ error: "State too large" }, { status: 413 });
  let body: { docs?: Record<string, unknown>; versions?: Record<string, unknown> };
  try {
    body = JSON.parse(text);
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  if (!body || typeof body !== "object" || !body.docs || typeof body.docs !== "object") return NextResponse.json({ error: "Missing docs" }, { status: 400 });
  const docs: Partial<Record<StateStoreName, unknown>> = {};
  for (const [name, state] of Object.entries(body.docs)) {
    if (!isStateStoreName(name)) return NextResponse.json({ error: `Unknown store ${name}` }, { status: 400 });
    if (JSON.stringify(state).length > MAX_STATE_BYTES) return NextResponse.json({ error: `${name} is too large` }, { status: 413 });
    docs[name] = state;
  }
  if (!Object.keys(docs).length) return NextResponse.json({ saved: {} });
  try {
    // The bell's list: what the server added since this browser last read it is kept, not overwritten.
    if (docs["wj.career"] !== undefined) docs["wj.career"] = await keepServerInbox(tenantId, docs["wj.career"]);
    if (body.versions && typeof body.versions === "object") {
      const versions = Object.fromEntries(Object.keys(docs).map((n) => [n, Number.isInteger(body.versions![n]) ? (body.versions![n] as number) : -1]));
      const out = await stateStore.putChecked(tenantId, docs, versions);
      if (docs["wj.career"] !== undefined && !out.conflicts["wj.career"]) await followCareer(session, docs["wj.career"]);
      return NextResponse.json(out);
    }
    const saved = await stateStore.putMany(tenantId, docs);
    if (docs["wj.career"] !== undefined) await followCareer(session, docs["wj.career"]);
    return NextResponse.json({ saved });
  } catch (e) {
    routeFailed("state save failed", e);
    return NextResponse.json({ error: "Your changes couldn't be saved just now" }, { status: 503 });
  }
}
