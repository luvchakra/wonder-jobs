import { beforeEach, describe, expect, it, vi } from "vitest";

const mails: { to: string; subject: string }[] = [];
vi.mock("@/server/supabase", () => ({ getSupabaseAdmin: () => null, touchTenant: async () => undefined }));
vi.mock("@/server/notify", async (real) => ({
  ...(await real<typeof import("@/server/notify")>()),
  sendMail: async (m: { to: string; subject: string }) => (mails.push(m), { sent: true }),
}));

import { POST } from "@/app/api/team-emails/route";
import { PLATFORM_TENANT } from "@/server/billing/plansConfig";
import { teamEmailsToken } from "@/server/gateway/secrets";
import { sendImportEmail } from "@/server/gateway/importEmail";
import type { ImportRun } from "@/server/gateway/importRuns";
import { stateStore } from "@/server/state";
import { alertRefundAsked } from "@/server/skillup/refundAlert";
import { recentCrashes, reportCrash } from "./crash";
import { PORTAL_TIMEOUT_MS, PORTAL_URL, TEAM_EMAILS, askPortal, listTeamEmails, readAnswer, teamRecipients } from "./teamEmails";

const OWN = ["own@example.com"];
const answer = (body: unknown, status = 200) => new Response(typeof body === "string" ? body : JSON.stringify(body), { status });
const portal = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
const crash = (where: string) => reportCrash({ side: "server", where, message: "broken" });

beforeEach(async () => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.stubGlobal("fetch", portal);
  portal.mockReset();
  vi.stubEnv("PORTAL_EMAIL_KEY", "k".repeat(43));
  vi.stubEnv("WJ_CRASH_ALERTS", "1");
  vi.stubEnv("CONTACT_NOTIFY_EMAILS", "own@example.com");
  vi.stubEnv("JOBSLAKE_ADMIN_EMAILS", "admin@example.com");
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  mails.length = 0;
  for (const k of ["wj.crashes", "wj.teamemails"] as const) await stateStore.remove(PLATFORM_TENANT, k);
});

describe("who gets a team email", () => {
  it("asks the portal by id alone, and sends to exactly its addresses", async () => {
    portal.mockResolvedValue(answer({ ok: true, to: ["New@Example.com", "two@example.com"] }));
    expect(await teamRecipients("crash-alert", OWN)).toEqual({ to: ["new@example.com", "two@example.com"], off: false });
    const [url, init] = portal.mock.calls[0];
    expect(url).toBe(PORTAL_URL);
    expect(init.body).toBe('{"send":"crash-alert"}');
    expect(init.redirect).toBe("error");
    expect((init.headers as Record<string, string>).authorization).toBe(`Bearer ${"k".repeat(43)}`);
  });

  it("is off only for a well-formed empty list", async () => {
    portal.mockResolvedValue(answer({ ok: true, to: [] }));
    expect(await teamRecipients("crash-alert", OWN)).toEqual({ to: [], off: true });
  });

  it.each([
    ["an error page", () => answer("<html>", 500)],
    ["an error with an empty list", () => answer({ ok: true, to: [] }, 500)],
    ["not found", () => answer({ ok: false }, 404)],
    ["an empty body", () => answer("")],
    ["an empty object", () => answer({})],
    ["null", () => answer("null")],
    ["a refusal with an empty list", () => answer({ ok: false, to: [] })],
    ["no ok", () => answer({ to: [] })],
    ["no list", () => answer({ ok: true })],
    ["words for a list", () => answer({ ok: true, to: "a@example.com" })],
    ["one bad address", () => answer({ ok: true, to: ["a@example.com", ""] })],
    ["two addresses in one", () => answer({ ok: true, to: ["a@example.com,b@example.com"] })],
    ["a header smuggled in", () => answer({ ok: true, to: ["a@example.com\r\nBcc: b@example.com"] })],
  ])("uses the app's own setting for %s", async (_name, make) => {
    portal.mockResolvedValue(make());
    expect(await teamRecipients("crash-alert", OWN)).toEqual({ to: OWN, off: false });
  });

  it("uses the app's own setting when the portal can't be reached, or says nothing within 4 seconds", async () => {
    portal.mockRejectedValueOnce(new TypeError("fetch failed"));
    expect(await teamRecipients("crash-alert", OWN)).toEqual({ to: OWN, off: false });

    const real = AbortSignal.timeout.bind(AbortSignal);
    const limit = vi.spyOn(AbortSignal, "timeout").mockImplementation(() => real(10));
    portal.mockImplementationOnce((_u, init) => new Promise((_r, no) => init.signal!.addEventListener("abort", () => no(init.signal!.reason))));
    expect(await teamRecipients("crash-alert", OWN)).toEqual({ to: OWN, off: false });
    expect(limit).toHaveBeenCalledWith(4000);
    expect(PORTAL_TIMEOUT_MS).toBe(4000);
  });

  it("asks nobody without the key", async () => {
    vi.stubEnv("PORTAL_EMAIL_KEY", "");
    expect(await teamRecipients("crash-alert", OWN)).toEqual({ to: OWN, off: false });
    expect(portal).not.toHaveBeenCalled();
  });

  it("reads an answer strictly", () => {
    expect(readAnswer({ ok: true, to: ["a@example.com", "A@example.com"] })).toEqual(["a@example.com"]);
    expect(readAnswer({ ok: true, to: Array.from({ length: 21 }, (_, i) => `u${i}@example.com`) })).toBeNull();
  });
});

describe("the emails themselves", () => {
  it("a crash alert still goes out when the portal is down", async () => {
    portal.mockRejectedValue(new TypeError("fetch failed"));
    await crash("/down");
    expect(mails).toMatchObject([{ to: "own@example.com", subject: "[WonderWorks] Something broke: /down" }]);
  });

  it("a crash alert follows the portal, and one switched off is not shown as emailed", async () => {
    portal.mockResolvedValueOnce(answer({ ok: true, to: ["new@example.com"] }));
    await crash("/moved");
    expect(mails.map((m) => m.to)).toEqual(["new@example.com"]);
    portal.mockResolvedValueOnce(answer({ ok: true, to: [] }));
    await crash("/off");
    expect(mails).toHaveLength(1);
    expect((await recentCrashes()).find((g) => g.where === "/off")?.mailedAt).toBeUndefined();
  });

  it("a refund alert and the import email follow it too", async () => {
    portal.mockImplementation(async () => answer({ ok: true, to: ["new@example.com"] }));
    await alertRefundAsked({ order_id: "o1", tenant_id: "u1", course: "c", amount: 100, test: false } as Parameters<typeof alertRefundAsked>[0]);
    const run = (id: string, day: number, jobs: number) => ({ id, kind: "hourly", trigger: "cron", startedAt: `2026-12-0${day}`, finishedAt: `2026-12-0${day}`, items: [], stored: { jobs }, summary: "" }) as ImportRun;
    expect(await sendImportEmail(run("b", 2, 9), [run("a", 1, 4)])).toEqual({ sent: 1 });
    expect(mails.map((m) => m.to)).toEqual(["new@example.com", "new@example.com"]);
    expect(portal.mock.calls.map((c) => c[1].body)).toEqual(['{"send":"refund-asked"}', '{"send":"import-finished"}']);
    portal.mockImplementation(async () => answer({ ok: true, to: [] }));
    expect(await sendImportEmail(run("b", 2, 9), [run("a", 1, 4)])).toEqual({ sent: 0, reason: "switched off in WonderApps" });
  });

  it("an address from the portal never makes an admin", async () => {
    portal.mockResolvedValue(answer({ ok: true, to: ["new@example.com"] }));
    await crash("/x");
    const { isAdminEmail } = await import("@/server/jobslake/access");
    expect(isAdminEmail("new@example.com")).toBe(false);
    expect(isAdminEmail("admin@example.com")).toBe(true);
  });
});

describe("the list", () => {
  it("names every email with today's addresses, once a release and once a day", async () => {
    portal.mockImplementation(async () => answer({ ok: true }));
    vi.stubEnv("VERCEL_GIT_COMMIT_SHA", "one");
    const at = (h: number) => new Date(Date.UTC(2026, 11, 28, h));
    expect(await listTeamEmails(at(0))).toBe(true);
    expect(await listTeamEmails(at(1))).toBe(false);
    vi.stubEnv("VERCEL_GIT_COMMIT_SHA", "two");
    expect(await listTeamEmails(at(2))).toBe(true);
    expect(await listTeamEmails(at(27))).toBe(true);
    const { emails } = JSON.parse(String(portal.mock.calls[0][1].body)) as { emails: { id: string; to?: string[]; fixed?: string }[] };
    expect(emails.filter((e) => e.to).map((e) => e.id)).toEqual(Object.keys(TEAM_EMAILS));
    expect(emails.find((e) => e.id === "crash-alert")).toMatchObject({ category: "alerts", to: ["own@example.com"] });
    expect(emails.find((e) => e.id === "refund-asked")?.to).toEqual(["admin@example.com"]);
    expect(emails.find((e) => e.id === "account-emails")).toMatchObject({ category: "signin", fixed: "Goes to the address of the account" });
    expect(emails.every((e) => !!e.to !== !!e.fixed && !("own" in e))).toBe(true);
  });

  it("is tried again when the portal didn't take it, and never without the key", async () => {
    portal.mockImplementation(async () => answer({ ok: false }, 401));
    expect(await listTeamEmails()).toBe(false);
    portal.mockImplementation(async () => answer({ ok: true }));
    expect(await listTeamEmails()).toBe(true);
    vi.stubEnv("PORTAL_EMAIL_KEY", "");
    portal.mockClear();
    expect(await listTeamEmails(new Date(Date.now() + 2 * 86_400_000))).toBe(false);
    expect(portal).not.toHaveBeenCalled();
  });
});

describe("the collection runner, which has no key", () => {
  const ask = (token: string, send: unknown) => POST(new Request("https://x.test/api/team-emails", { method: "POST", headers: { authorization: `Bearer ${token}` }, body: JSON.stringify({ send }) }));
  beforeEach(() => vi.stubEnv("SECRET_ENCRYPTION_KEY", "e".repeat(40)));

  it("asks the site with a derived token, and falls back the same way", async () => {
    vi.stubEnv("PORTAL_EMAIL_KEY", "");
    vi.stubEnv("WJ_COLLECT_MODE", "scheduled");
    portal.mockResolvedValueOnce(answer({ ok: true, to: ["new@example.com"] }));
    expect(await askPortal("import-finished")).toEqual(["new@example.com"]);
    expect(portal.mock.calls[0][0]).toMatch(/\/api\/team-emails$/);
    expect((portal.mock.calls[0][1].headers as Record<string, string>).authorization).toBe(`Bearer ${teamEmailsToken()}`);
    portal.mockResolvedValueOnce(answer({ error: "No answer" }, 502));
    expect(await teamRecipients("import-finished", OWN)).toEqual({ to: OWN, off: false });
  });

  it("the site answers only that token, for a known email, and says when the portal didn't answer", async () => {
    expect((await ask("wrong", "import-finished")).status).toBe(401);
    expect((await ask(teamEmailsToken()!, "toString")).status).toBe(400);
    expect(portal).not.toHaveBeenCalled();
    portal.mockResolvedValueOnce(answer({ ok: true, to: [] }));
    expect(await (await ask(teamEmailsToken()!, "import-finished")).json()).toEqual({ ok: true, to: [] });
    portal.mockResolvedValueOnce(answer("", 500));
    expect((await ask(teamEmailsToken()!, "import-finished")).status).toBe(502);
    vi.stubEnv("PORTAL_EMAIL_KEY", "");
    vi.stubEnv("WJ_COLLECT_MODE", "scheduled");
    expect((await ask(teamEmailsToken()!, "import-finished")).status).toBe(502);
    expect(portal).toHaveBeenCalledTimes(2);
  });
});
