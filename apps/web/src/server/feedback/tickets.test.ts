import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/server/supabase", () => ({ getSupabaseAdmin: () => null, touchTenant: async () => undefined, forgetTenant: () => undefined }));
vi.mock("@/server/jobslake/core", () => ({ audit: vi.fn() }));
const failed = vi.fn();
vi.mock("@/server/platform/crash", () => ({ routeFailed: (...a: unknown[]) => failed(...a) }));
const flag = vi.hoisted(() => ({ on: true }));
vi.mock("@/domain/feedback/ticket", async (real) => {
  const m = (await real()) as object;
  return Object.defineProperty({ ...m }, "TICKETS_ON", { enumerable: true, get: () => flag.on });
});

import type { Session } from "@/server/auth";
import { FEEDBACK_KINDS, FEEDBACK_MAX } from "@/domain/feedback/feedback";
import { ticketBody } from "@/domain/feedback/ticket";
import { resetTablesForTests } from "@/server/db/table";
import { eraseAccount } from "@/server/privacy/subjectRights";
import { feedbackInbox, sendFeedback } from "./feedback";
import { customerTickets, handOverTickets, pingPortal, queueTicket, TICKETS_URL } from "./tickets";

const asha: Session = { userId: "asha-id", tenantId: "asha-id", email: "asha@example.com", name: "Asha Rao" };
const LIVE = { VERCEL_ENV: "production", PORTAL_EMAIL_KEY: "k" };
const ID = "11111111-1111-4111-8111-111111111111";
const HOUR = 3_600_000;
const answer = (status: number, body: unknown = {}, headers = {}) => new Response(JSON.stringify(body), { status, headers });
const created = (n = 1) => answer(200, { ok: true, ticket: `WORKS-${n}`, created: true });
const portal = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
const bodies = () => portal.mock.calls.map(([, i]) => JSON.parse(String(i.body)));
const run = (after = 0, env: Record<string, string | undefined> = LIVE) => handOverTickets(new Date(Date.now() + after), Date.now() + 60_000, env);
const id = (n: number) => `${String(n).repeat(8)}-1111-4111-8111-111111111111`;
const send = async (i = ID, kind: "complaint" | "idea" = "complaint") => queueTicket((await sendFeedback(asha, { id: i, kind, message: "The search forgot my filters", page: "/app/jobs" }, "UA")).row, LIVE);
const state = async (i = ID) => (await customerTickets().one({ ref: i }))?.state;

beforeEach(() => {
  resetTablesForTests();
  flag.on = true;
  failed.mockClear();
  portal.mockReset();
  vi.stubGlobal("fetch", portal);
});
afterEach(() => vi.unstubAllGlobals());

describe("customer tickets", () => {
  it("hands over the message with the spec's fields only: no name, email or account", async () => {
    portal.mockResolvedValue(created(9));
    await send();
    expect(await run()).toEqual({ sent: 1, forgotten: 0, left: 0 });
    expect(portal.mock.calls[0][0]).toBe(TICKETS_URL);
    const [b] = bodies();
    expect(Object.keys(b).sort()).toEqual(["at", "kind", "link", "ref", "text"]);
    expect(b).toMatchObject({ ref: ID, kind: "complaint", text: "The search forgot my filters" });
    expect(b.link).toMatch(new RegExp(`/platform/jobs-lake/feedback\\?message=${ID}$`));
    expect(JSON.stringify(b)).not.toMatch(/asha|rao|example\.com|\/app\/jobs/i);
    expect((await feedbackInbox(ID))[0].ticket).toBe("Ticket WORKS-9");
    await run();
    expect(portal).toHaveBeenCalledTimes(1);
  });

  it("a portal that is down loses nothing: the same ref goes out at the next try", async () => {
    portal.mockRejectedValueOnce(new Error("down")).mockResolvedValueOnce(answer(404)).mockResolvedValueOnce(created());
    await send();
    expect((await run()).left).toBe(1);
    expect((await run()).left).toBe(1);
    expect((await feedbackInbox())[0].ticket).toBe("Ticket not created yet");
    expect((await run()).sent).toBe(1);
    expect(bodies().map((b) => b.ref)).toEqual([ID, ID, ID]);
    expect(failed).not.toHaveBeenCalled();
  });

  it("sends nothing while switched off, from a test site, or without the key", async () => {
    const { row } = await sendFeedback(asha, { id: ID, kind: "idea", message: "Dark mode for the app" }, null);
    for (const env of [{ ...LIVE, VERCEL_ENV: "preview" }, { VERCEL_ENV: "production" }, {}]) {
      expect(await queueTicket(row, env)).toBe(false);
      await run(0, env);
    }
    flag.on = false;
    expect(await queueTicket(row, LIVE)).toBe(false);
    await run();
    expect(portal).not.toHaveBeenCalled();
    expect(await state()).toBeUndefined();
    portal.mockResolvedValue(answer(200, { ok: true, app: "works" }));
    expect([await pingPortal({}), await pingPortal(LIVE)]).toEqual([undefined, true]);
    expect(bodies()).toEqual([{ ping: true }]);
  });

  it("waits as long as a 429 asks", async () => {
    portal.mockResolvedValueOnce(answer(429, {}, { "retry-after": "7200" })).mockImplementation(async () => created());
    await send(id(1));
    await send(id(2));
    await run();
    await run(HOUR);
    expect(portal).toHaveBeenCalledTimes(1);
    expect((await run(3 * HOUR)).sent).toBe(2);
  });

  it("doesn't resend a message refused as wrong, and still sends the others", async () => {
    portal.mockResolvedValueOnce(answer(400)).mockResolvedValueOnce(created());
    await send(id(1));
    await send(id(2));
    expect((await run()).sent).toBe(1);
    await run();
    expect(portal).toHaveBeenCalledTimes(2);
    expect([await state(id(1)), await state(id(2))].sort()).toEqual(["refused", "sent"]);
    expect(failed).toHaveBeenCalledTimes(1);
  });

  it("tells the team once about a refused key, and gives up after a week", async () => {
    portal.mockImplementation(async () => answer(401));
    await send();
    await run();
    await run(HOUR);
    expect(failed).toHaveBeenCalledTimes(1);
    expect(await state()).toBe("waiting");
    await run(8 * 24 * HOUR);
    expect(await state()).toBe("stopped");
    expect(failed).toHaveBeenCalledTimes(2);
  });

  it("a deleted account's words are dropped there too, even with tickets off since, and tried until it works", async () => {
    portal.mockResolvedValueOnce(created()).mockResolvedValueOnce(answer(500)).mockResolvedValueOnce(answer(200, { ok: true, found: true }));
    await send();
    await run();
    expect(await eraseAccount(asha)).toEqual({ ok: true });
    flag.on = false;
    await run();
    expect(await state()).toBe("forget");
    expect((await run()).forgotten).toBe(1);
    expect(bodies().slice(1)).toEqual([{ forget: ID }, { forget: ID }]);
    expect(await state()).toBeUndefined();
  });

  it("an account deleted while its message is on its way is still forgotten", async () => {
    portal.mockImplementationOnce(async () => {
      await eraseAccount(asha);
      return created();
    });
    await send();
    await run();
    expect(await state()).toBe("forget");
  });

  it("maps every kind, and shortens what is too long", () => {
    const of = (kind: (typeof FEEDBACK_KINDS)[number]["id"], message = "x") => ticketBody({ id: ID, kind, message, at: "2026-12-29T09:15:00Z" }, "https://x.test");
    expect(FEEDBACK_KINDS.map((k) => of(k.id).kind)).toEqual(["feedback", "feedback", "idea", "problem", "complaint", "feedback"]);
    const { text } = of("idea", "y".repeat(FEEDBACK_MAX + 5));
    expect([text.length, text.at(-1)]).toEqual([FEEDBACK_MAX, "…"]);
  });

  it("a member can send five an hour", async () => {
    for (const n of [1, 2, 3, 4, 5]) await send(id(n));
    await expect(send(id(6))).rejects.toMatchObject({ status: 429 });
  });
});

it("tickets stay off until the privacy notice names WonderApps", async () => {
  const { TICKETS_ON } = await vi.importActual<typeof import("@/domain/feedback/ticket")>("@/domain/feedback/ticket");
  const { SUB_PROCESSORS } = await import("@/content/privacy");
  expect(!TICKETS_ON || SUB_PROCESSORS.some((s) => s.name.includes("WonderApps"))).toBe(true);
});
