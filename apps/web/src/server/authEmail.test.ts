import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setCurrentBrand } from "@/lib/brand/current";
import { authEmails, readAuthEmail, signedByAuth, TEST_SITE, type AuthEmailPayload } from "./authEmail";

const KEY = Buffer.from("a-test-only-key-of-some-length");
const SECRET = `v1,whsec_${KEY.toString("base64")}`;
const SITE = "https://works.example";
const sign = (body: string, at = Math.floor(Date.now() / 1000), key = KEY) =>
  new Headers({ "webhook-id": "msg_1", "webhook-timestamp": String(at), "webhook-signature": `v1,${createHmac("sha256", key).update(`msg_1.${at}.${body}`).digest("base64")}` });
const asked = (type: string, more: Record<string, string> = {}, user: Record<string, string> = {}): AuthEmailPayload => {
  const r = readAuthEmail({ user: { email: "old@example.com", ...user }, email_data: { token: "123456", token_hash: "hash", redirect_to: "https://works.example/auth/callback?next=/app", email_action_type: type, ...more } });
  if (!r.success) throw r.error;
  return r.data;
};

afterEach(() => setCurrentBrand({}));

describe("signedByAuth: nobody else can send mail from our mailbox", () => {
  it("accepts what Supabase Auth signed, also beside a signature with another key", () => {
    const headers = sign("{}");
    expect(signedByAuth(headers, "{}", SECRET)).toBe(true);
    headers.set("webhook-signature", `v1,AAAA ${headers.get("webhook-signature")}`);
    expect(signedByAuth(headers, "{}", SECRET)).toBe(true);
  });
  it("refuses a changed body, another key, an old request, a missing header, and everything when no secret is set", () => {
    expect(signedByAuth(sign("{}"), '{"a":1}', SECRET)).toBe(false);
    expect(signedByAuth(sign("{}", undefined, Buffer.from("another-key-of-some-length")), "{}", SECRET)).toBe(false);
    expect(signedByAuth(sign("{}", Math.floor(Date.now() / 1000) - 600), "{}", SECRET)).toBe(false);
    expect(signedByAuth(new Headers(), "{}", SECRET)).toBe(false);
    for (const none of [undefined, "", "v1,whsec_"]) expect(signedByAuth(sign("{}", undefined, Buffer.alloc(0)), "{}", none)).toBe(false);
  });
});

describe("authEmails", () => {
  const linkIn = (text: string) => new URL(text.match(/https:\/\/works\.example\S+callback\S+/)![0]);
  it.each(["signup", "magiclink", "email", "recovery", "invite"])("%s: one email, whose link opens our own page with the token kept out of server logs", (type) => {
    const mails = authEmails(asked(type), SITE)!;
    expect(mails.map((m) => m.to)).toEqual(["old@example.com"]);
    const link = linkIn(mails[0].text);
    expect(link.origin + link.pathname + link.search).toBe("https://works.example/auth/callback?next=/app");
    expect(Object.fromEntries(new URLSearchParams(link.hash.slice(1)))).toEqual({ token_hash: "hash", type });
    expect(mails[0].html).toContain(link.toString().replace(/&/g, "&amp;"));
  });
  it("names the app in every subject, so Gmail doesn't put it in one conversation with our other apps' emails", () => {
    for (const type of ["signup", "magiclink", "recovery", "invite", "reauthentication", "email_change"]) expect(authEmails(asked(type, {}, { new_email: "new@example.com" }), SITE)![0].subject, type).toContain("WonderWorks");
  });
  it("gives each one a subject of its own, so Gmail doesn't fold a second one away with its button", () => {
    vi.useFakeTimers();
    try {
      for (const type of ["signup", "magiclink", "recovery", "invite", "email_change"]) {
        const subject = (at: string) => (vi.setSystemTime(new Date(at)), authEmails(asked(type, {}, { new_email: "new@example.com" }), SITE)![0].subject);
        expect(subject("2026-12-26T07:16:59Z")).toMatch(/WonderWorks.* \(26 Dec, 12:46:59 PM IST\)$/);
        expect(new Set(["2026-12-26T07:16:59Z", "2026-12-26T07:16:58Z", "2026-12-26T19:16:59Z", "2026-12-27T07:16:59Z"].map(subject)).size, type).toBe(4);
      }
    } finally {
      vi.useRealTimers();
    }
  });
  it("never sends a token to another site or page, whatever the request asked for", () => {
    for (const redirect_to of ["https://evil.example/auth/callback", "https://works.example/elsewhere", "javascript:alert(1)", "", "https://works.example"]) {
      const link = linkIn(authEmails(asked("recovery", { redirect_to }), SITE)![0].text);
      expect(link.origin + link.pathname + link.search, redirect_to).toBe("https://works.example/auth/callback");
    }
  });
  it("a change of address goes to both, each with its own link", () => {
    const mails = authEmails(asked("email_change", { token_hash_new: "for-current" }, { new_email: "new@example.com" }), SITE)!;
    expect(mails.map((m) => [m.to, m.text.match(/token_hash=([\w-]+)/)?.[1]])).toEqual([
      ["old@example.com", "for-current"],
      ["new@example.com", "hash"],
    ]);
    expect(authEmails(asked("email_change", {}, { new_email: "new@example.com" }), SITE)!.map((m) => m.to)).toEqual(["new@example.com"]);
  });
  it("a code is shown, without a link", () => {
    const [m] = authEmails(asked("reauthentication"), SITE)!;
    expect(m.subject).toBe("123456 is your WonderWorks code");
    expect(m.text).not.toContain("/auth/callback");
  });
  it("writes nothing for a kind it doesn't know", () => {
    for (const type of ["constructor", "phone_changed_notification"]) expect(authEmails(asked(type), SITE)).toBeNull();
  });
});

describe("POST /api/auth-email", () => {
  const sendMail = vi.fn();
  const takeTestSiteEmail = vi.fn();
  beforeEach(() => {
    vi.resetModules();
    sendMail.mockReset();
    takeTestSiteEmail.mockReset().mockResolvedValue(true);
    vi.doMock("@/server/notifications/allowance", () => ({ takeTestSiteEmail }));
    vi.doMock("@/server/notify", () => ({ sendMail }));
    vi.doMock("next/server", async (orig) => ({ ...(await orig<typeof import("next/server")>()), after: () => undefined }));
    vi.doMock("@/server/platform/crash", () => ({ routeFailed: vi.fn() }));
    vi.stubEnv("AUTH_EMAIL_HOOK_SECRET", SECRET);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.doUnmock("@/server/notify");
    vi.doUnmock("@/server/notifications/allowance");
    vi.doUnmock("next/server");
    vi.doUnmock("@/server/platform/crash");
  });
  const post = async (body: string, headers = sign(body)) => (await import("@/app/api/auth-email/route")).POST(new Request("http://localhost/api/auth-email", { method: "POST", headers, body }));
  const BODY = JSON.stringify(asked("magiclink"));

  it("sends a signed request's email and nothing for an unsigned one", async () => {
    sendMail.mockResolvedValue({ sent: true });
    expect((await post(BODY, new Headers())).status).toBe(401);
    expect(sendMail).not.toHaveBeenCalled();
    expect((await post(BODY)).status).toBe(200);
    expect(sendMail).toHaveBeenCalledTimes(1);
  });
  it("tells Supabase Auth when it couldn't be sent, so the person is told too", async () => {
    sendMail.mockResolvedValue({ sent: false, reason: "send failed" });
    expect((await post(BODY)).status).toBe(500);
  });
  it("sends the test site's emails, marked and linking only to it, within their own allowance", async () => {
    const other = Buffer.from("the-test-projects-own-secret");
    const signed = () => sign(BODY, undefined, other);
    sendMail.mockResolvedValue({ sent: true });
    expect((await post(BODY, signed())).status).toBe(401);
    vi.stubEnv("AUTH_EMAIL_HOOK_SECRET_TEST", `v1,whsec_${other.toString("base64")}`);
    expect((await post(BODY, signed())).status).toBe(200);
    const mail = sendMail.mock.calls[0][0];
    expect(mail.subject).toMatch(/^\[Test site\] Your WonderWorks sign-in link \(/);
    expect(mail.text).toContain(`${TEST_SITE}/auth/callback#token_hash=`);
    expect(mail.text.match(/https:\/\/[^/\s]+/g).every((o: string) => o === TEST_SITE)).toBe(true);
    takeTestSiteEmail.mockResolvedValue(false);
    expect((await post(BODY, signed())).status).toBe(500);
    // A member's email never waits on the test site's allowance.
    expect((await post(BODY)).status).toBe(200);
    expect(sendMail).toHaveBeenCalledTimes(2);
  });
});
