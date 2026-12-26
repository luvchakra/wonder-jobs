import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ rpc: vi.fn(), on: true }));
vi.mock("./supabase", () => ({ getSupabaseAdmin: () => (db.on ? { rpc: db.rpc } : null) }));

import { EMAIL_LIMITS, networkOf, signInGate } from "./signInGate";

const sent = vi.fn();
let n = 0;
/** A new address each time: the in-memory limits last the whole run. */
const address = () => `10.1.${Math.floor(++n / 250)}.${n % 250}`;

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://proj.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "pub");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service");
  vi.stubEnv("SECRET_ENCRYPTION_KEY", "k".repeat(40));
  db.on = true;
  db.rpc.mockReset().mockResolvedValue({ data: "ok", error: null });
  sent.mockReset().mockImplementation(async () => new Response(JSON.stringify({ ok: 1 }), { status: 200 }));
  vi.stubGlobal("fetch", sent);
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("signInGate", () => {
  it("counts an email in the database, then passes it on with the service key and the person's own address", async () => {
    const from = address();
    const r = await signInGate("otp", { email: " Me@Example.com ", create_user: true, code_challenge: "c", code_challenge_method: "s256" }, "https://x.test/auth/callback?next=%2Fapp", from);
    expect(r.status).toBe(200);
    const [url, init] = sent.mock.calls[0] as [URL, RequestInit];
    expect(url.pathname).toBe("/auth/v1/otp");
    expect(url.searchParams.get("redirect_to")).toBe("https://x.test/auth/callback?next=%2Fapp");
    expect(init.headers).toMatchObject({ apikey: "service", "sb-forwarded-for": from });
    const [fn, args] = db.rpc.mock.calls[0];
    expect(fn).toBe("sign_in_email_check");
    expect(args).toMatchObject({ p_kind: "otp", p_email: "me@example.com", p_address_hour: EMAIL_LIMITS.addressHour });
    // What is stored never reads as an address or a network.
    expect(`${args.p_address} ${args.p_network}`).toMatch(/^[0-9a-f]{64} [0-9a-f]{64}$/);
  });

  it("carries only the fields it knows: this goes out with the service key", async () => {
    await signInGate("signup", { email: "a@example.com", password: "long-enough", phone: "+91", role: "service_role", data: { full_name: "A", admin: true }, gotrue_meta_security: {} }, null, address());
    expect(JSON.parse((sent.mock.calls[0][1] as RequestInit).body as string)).toEqual({ email: "a@example.com", password: "long-enough", data: { full_name: "A" } });
  });

  it.each(["address", "network", "newcomers"])("sends nothing when the %s limit is reached, and says why", async (limit) => {
    db.rpc.mockResolvedValue({ data: limit, error: null });
    const r = await signInGate("otp", { email: "b@example.com" }, null, address());
    expect(r.status).toBe(429);
    expect((r.body as { msg: string }).msg).not.toMatch(/too many|rate limit/i);
    expect(sent).not.toHaveBeenCalled();
  });

  it("locks nobody out when counting fails, but still limits on this server", async () => {
    db.rpc.mockResolvedValue({ data: null, error: { message: "no such function" } });
    const from = address();
    const statuses = [];
    for (let i = 0; i <= EMAIL_LIMITS.addressHour; i++) statuses.push((await signInGate("recover", { email: "c@example.com" }, null, from)).status);
    expect(statuses).toEqual([...Array<number>(EMAIL_LIMITS.addressHour).fill(200), 429]);
  });

  it("signs in with a password without counting an email, and slows guessing from one address", async () => {
    const from = address();
    expect((await signInGate("password", { email: "d@example.com", password: "x" }, "https://evil.test", from)).status).toBe(200);
    expect((sent.mock.calls[0][0] as URL).search).toBe("?grant_type=password");
    expect(db.rpc).not.toHaveBeenCalled();
    let last = 200;
    for (let i = 0; i < 45; i++) last = (await signInGate("password", { email: "d@example.com", password: "x" }, null, from)).status;
    expect(last).toBe(429);
  });

  it("refuses anything else", async () => {
    for (const kind of ["admin", "toString", null]) expect((await signInGate(kind, { email: "a@example.com" }, null, address())).status).toBe(404);
    expect((await signInGate("otp", { email: "not-an-email" }, null, address())).status).toBe(400);
    expect((await signInGate("otp", null, null, address())).status).toBe(400);
    expect(sent).not.toHaveBeenCalled();
  });

  it("asks once more when Supabase Auth gave up waiting for our email page, and only then", async () => {
    const answer = (status: number, body: object) => new Response(JSON.stringify(body), { status });
    sent.mockImplementationOnce(async () => answer(422, { code: 422, error_code: "hook_timeout" }));
    expect((await signInGate("recover", { email: "slow@example.com" }, null, address())).status).toBe(200);
    expect(sent).toHaveBeenCalledTimes(2);
    // One request of the person's is one email in their count.
    expect(db.rpc).toHaveBeenCalledTimes(1);
    sent.mockReset().mockImplementation(async () => answer(422, { code: 422, error_code: "hook_timeout" }));
    expect((await signInGate("recover", { email: "slower@example.com" }, null, address())).status).toBe(422);
    expect(sent).toHaveBeenCalledTimes(2);
    sent.mockReset().mockImplementation(async () => answer(422, { code: 422, error_code: "weak_password" }));
    expect((await signInGate("recover", { email: "other@example.com" }, null, address())).status).toBe(422);
    expect(sent).toHaveBeenCalledTimes(1);
  });

  it("answers plainly when Supabase Auth doesn't", async () => {
    sent.mockRejectedValue(new Error("down"));
    expect((await signInGate("password", { email: "e@example.com", password: "x" }, null, address())).status).toBe(503);
  });
});

describe("networkOf", () => {
  it("keeps IPv4 as it is and reads IPv6 as its /64", () => {
    expect(networkOf("1.2.3.4")).toBe("1.2.3.4");
    expect(networkOf("2001:db8:0:1:aaaa::1")).toBe("2001:db8:0:1");
    expect(networkOf("2001:0DB8::1")).toBe(networkOf("2001:db8:0:0:ffff:1:2:3"));
    expect(networkOf("::1")).toBe("0:0:0:0");
  });
});
