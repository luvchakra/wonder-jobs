/**
 * Hands each message from Feedback / complaints to the WonderApps portal, which makes a customer ticket of it. The
 * message is saved and thanked for first; nobody waits for this or sees it fail. What isn't handed over is tried again
 * by the hourly run for a week. `customer_tickets` holds only our id of the message and how far it got.
 *
 * Runs on the live site alone: it needs the portal's key, which no other place has, and says so itself as well.
 */
import { feedbackKind } from "@/domain/feedback/feedback";
import { TICKETS_ON, ticketBody, type TicketState } from "@/domain/feedback/ticket";
import { siteUrl } from "@/lib/siteUrl";
import { table } from "@/server/db/table";
import { routeFailed } from "@/server/platform/crash";
import { contactMessages, type ContactRow } from "./feedback";

export const TICKETS_URL = "https://wonderapps.biz/api/customer-tickets";
const TIMEOUT_MS = 8_000;
const GIVE_UP_MS = 7 * 86_400_000;
/** The portal takes 40 an hour from one app. */
const BATCH = 30;

export type TicketRow = {
  ref: string;
  state: TicketState;
  ticket: string | null;
  /** The portal asked us to wait until then. */
  try_after: string | null;
  /** "key" once the portal refused our key, so the team is told once and not every hour. */
  problem: string | null;
  created_at: string;
};
export const customerTickets = () => table<TicketRow>("customer_tickets");

type Env = Record<string, string | undefined>;
const liveKey = (env: Env) => (env.VERCEL_ENV === "production" && env.PORTAL_EMAIL_KEY?.trim()) || undefined;

type Answer = { is: "done"; ticket: string | null } | { is: "refused" | "key" | "later" } | { is: "wait"; ms: number };

/** One call. Never follows a redirect, so the key goes nowhere else. Never throws. */
async function call(key: string, body: unknown): Promise<Answer> {
  try {
    const r = await fetch(TICKETS_URL, { method: "POST", headers: { authorization: `Bearer ${key}`, "content-type": "application/json" }, body: JSON.stringify(body), redirect: "error", cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (r.status === 400 || r.status === 413) return { is: "refused" };
    if (r.status === 401) return { is: "key" };
    if (r.status === 429) return { is: "wait", ms: Math.min(Math.max(Number(r.headers.get("retry-after")) || 3600, 60), 86_400) * 1000 };
    const d = r.status === 200 ? ((await r.json()) as { ok?: unknown; ticket?: unknown } | null) : null;
    if (d?.ok !== true) return { is: "later" };
    return { is: "done", ticket: typeof d.ticket === "string" ? d.ticket.slice(0, 40) : null };
  } catch {
    return { is: "later" };
  }
}

/** Notes that a new message is to be handed over. True when it is; false where tickets are off. */
export async function queueTicket(row: ContactRow, env: Env = process.env): Promise<boolean> {
  if (!TICKETS_ON || !liveKey(env)) return false;
  await customerTickets().upsert({ ref: row.id, state: "waiting", ticket: null, try_after: null, problem: null, created_at: row.created_at }, ["ref"]);
  return true;
}

/** Tells the portal to drop the words of these messages, on the next hourly run: their author's account is being deleted. */
export async function forgetTickets(refs: string[]): Promise<void> {
  // Also one that never arrived as far as we know: its answer may have been lost, or be on its way.
  const known = await customerTickets().findIn("ref", refs);
  await Promise.all(known.map((t) => customerTickets().update({ ref: t.ref }, { state: "forget", ticket: null, try_after: null })));
}

export interface TicketRun {
  sent: number;
  forgotten: number;
  left: number;
}

/** Whether the portal knows our key. Creates nothing. Asked hourly while tickets are off, so the log says it is ready to switch on. */
export async function pingPortal(env: Env = process.env): Promise<boolean | undefined> {
  const key = liveKey(env);
  if (!key || TICKETS_ON) return undefined;
  const ready = (await call(key, { ping: true })).is === "done";
  console.info("[customer tickets] ping", ready ? "ok" : "failed");
  return ready;
}

/** Hands over what waits: deletions first, then messages, oldest first. Stops at the first sign the portal can't take more now. */
export async function handOverTickets(now = new Date(), deadline = now.getTime() + 60_000, env: Env = process.env): Promise<TicketRun> {
  const out: TicketRun = { sent: 0, forgotten: 0, left: 0 };
  const key = liveKey(env);
  if (!key) return out;
  const [forget, all] = await Promise.all(["forget", "waiting"].map((state) => customerTickets().find({ state: state as TicketState }, { order: "created_at", limit: BATCH })));
  const waiting = TICKETS_ON ? all : [];
  const rows = [...forget, ...waiting];
  if (rows.some((t) => t.try_after && Date.parse(t.try_after) > now.getTime())) return { ...out, left: rows.length };
  let failures = 0;
  const toldAboutKey = rows.some((t) => t.problem === "key");

  for (const [i, t] of rows.entries()) {
    const was = t.state;
    if (Date.now() > deadline) return { ...out, left: rows.length - i };
    // Changes only a row still in the state we read: an account deleted meanwhile has turned it into "forget".
    const set = (patch: Partial<TicketRow>) => customerTickets().update({ ref: t.ref, state: was }, patch);
    let body: unknown = { forget: t.ref };
    if (was === "waiting") {
      const m = await contactMessages().one({ id: t.ref });
      const kind = m && feedbackKind(m.topic);
      if (!m || !kind) {
        await customerTickets().remove({ ref: t.ref, state: "waiting" });
        continue;
      }
      body = ticketBody({ id: m.id, kind, message: m.message, at: m.created_at }, siteUrl().origin);
    }
    const a = await call(key, body);
    if (a.is === "done") {
      if (was === "forget") {
        await customerTickets().remove({ ref: t.ref, state: "forget" });
        out.forgotten++;
      } else {
        await set({ state: "sent", ticket: a.ticket, try_after: null, problem: null });
        out.sent++;
      }
      continue;
    }
    if (a.is === "refused") {
      // Ours to fix, and the same again if resent. A deletion stays, so it goes out once the code is right.
      if (was === "waiting") await set({ state: "refused" });
      routeFailed("customer tickets", new Error("The WonderApps portal refused a message as wrongly formed"));
      console.error("[customer tickets] refused:", t.ref);
      continue;
    }
    if (was === "waiting" && now.getTime() - Date.parse(t.created_at) > GIVE_UP_MS) {
      await set({ state: "stopped" });
      routeFailed("customer tickets", new Error("A message couldn't be handed to the WonderApps portal for a week, so it has no ticket. It is in Admin → Feedback / complaints"));
      continue;
    }
    if (a.is === "wait") await set({ try_after: new Date(now.getTime() + a.ms).toISOString() });
    if (a.is === "key" && !toldAboutKey) {
      await set({ problem: "key" });
      routeFailed("customer tickets", new Error("The WonderApps portal refused our key (PORTAL_EMAIL_KEY)"));
    }
    out.left++;
    // One failure may be that message's own, so it doesn't hold up the others; a wait, a refused key or several do.
    if (a.is !== "later" || ++failures === 3) return { ...out, left: out.left + rows.length - i - 1 };
  }
  return out;
}
