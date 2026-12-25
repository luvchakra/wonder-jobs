import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { __MemoryStore, __setJobsLakeStore } from "./store";
import { __resetPlatformKeys, PLATFORM_KEYS, setPlatformKey } from "./platformKeys";
import { TESTABLE, testPlatformKey } from "./keyTest";

const reply = (status: number) => vi.fn(async () => new Response("{}", { status })) as unknown as typeof fetch;

describe("Test on Admin → Keys", () => {
  beforeEach(() => {
    __setJobsLakeStore(new __MemoryStore());
    __resetPlatformKeys();
    vi.stubEnv("SECRET_ENCRYPTION_KEY", "k".repeat(40));
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    __resetPlatformKeys();
  });

  it("every source key has a test", () => {
    // Every source key on the Keys page has a Test, however many there are, except those named here (other sessions' keys,
    // whose Tests they add and then take their name out); a new source key without a Test fails this, one with a Test needs
    // no edit. The platform's own settings (Email, AI, Push, Runner, 2026-11-06) are tested as a group: Send a test email.
    const untested = PLATFORM_KEYS.filter((k) => (k.group ?? "sources") === "sources").map((k) => k.name).filter((n) => !TESTABLE.has(n));
    // CQC_API_KEY and NHS_SERVICE_SEARCH_KEY (Therapists, WJ-605): their Tests are added with their fetchers, once the APIs' documentation is in hand.
    expect(untested.sort()).toEqual(["CQC_API_KEY", "NAV_PAM_STILLING_FEED_TOKEN", "NHS_SERVICE_SEARCH_KEY"]);
  });

  it("asks for the other half of a pair before testing", async () => {
    await setPlatformKey("USAJOBS_API_KEY", "abcd1234");
    const f = reply(200);
    expect(await testPlatformKey("USAJOBS_API_KEY", f)).toEqual({ ok: false, message: "Set USAJOBS_EMAIL first." });
    expect(f).not.toHaveBeenCalled();
  });

  it("sends the saved key to the provider and reports what it answered, never the key", async () => {
    await setPlatformKey("TICKETMASTER_API_KEY", "tm-secret-1xrv");
    const ok = reply(200);
    const r = await testPlatformKey("TICKETMASTER_API_KEY", ok);
    expect(r.ok).toBe(true);
    expect(String((ok as unknown as { mock: { calls: unknown[][] } }).mock.calls[0][0])).toContain("apikey=tm-secret-1xrv");
    const bad = await testPlatformKey("TICKETMASTER_API_KEY", reply(401));
    expect(bad).toMatchObject({ ok: false });
    expect(bad.message).toContain("Rejected (401)");
    expect(JSON.stringify(bad)).not.toContain("tm-secret");
  });

  it("quotes why a provider refused the key, never the key itself", async () => {
    vi.stubEnv("JSEARCH_API_KEY", "jk-secret");
    const f = vi.fn(async () => new Response(JSON.stringify({ message: "You are not subscribed to this API. jk-secret" }), { status: 403 }));
    const r = await testPlatformKey("JSEARCH_API_KEY", f as unknown as typeof fetch);
    expect(r.ok).toBe(false);
    expect(r.message).toContain("You are not subscribed to this API.");
    expect(r.message).not.toContain("jk-secret");
  });

  it("says in plain words when the provider's address is gone, it's in trouble, or the account isn't subscribed (WJ-1520)", async () => {
    await setPlatformKey("TICKETMASTER_API_KEY", "tm-1");
    const answer = (status: number, message: string) => vi.fn(async () => new Response(JSON.stringify({ message }), { status })) as unknown as typeof fetch;
    const gone = await testPlatformKey("TICKETMASTER_API_KEY", answer(404, "Endpoint '/search' does not exist"));
    expect(gone.ok).toBe(false);
    expect(gone.message).toMatch(/no longer exists at the provider \(404\).*key isn't the problem.*does not exist/);
    expect((await testPlatformKey("TICKETMASTER_API_KEY", answer(503, ""))).message).toMatch(/having trouble \(503\)/);
    expect((await testPlatformKey("TICKETMASTER_API_KEY", answer(403, "You are not subscribed to this API."))).message).toMatch(/isn't subscribed.*free plan/);
  });

  it("counts JSearch's Test against its caps, and asks nothing once they're spent", async () => {
    vi.stubEnv("JSEARCH_API_KEY", "jk");
    vi.stubEnv("JSEARCH_DAILY_MAX", "0");
    const f = reply(200);
    const r = await testPlatformKey("JSEARCH_API_KEY", f);
    expect(r).toMatchObject({ ok: false, message: expect.stringMatching(/^Not tested: Daily limit reached/) });
    expect(f).not.toHaveBeenCalled();
  });

  it("says Unavailable when the provider can't be reached", async () => {
    await setPlatformKey("JOOBLE_API_KEY", "jb-1234");
    const down = vi.fn(async () => { throw new TypeError("fetch failed"); }) as unknown as typeof fetch;
    expect((await testPlatformKey("JOOBLE_API_KEY", down)).message).toMatch(/^Unavailable/);
    expect((await testPlatformKey("NOPE")).message).toBe("No test for this key.");
  });

  it("tests the Find an apprenticeship key with one small Display Advert API v2 request, the key in its header", async () => {
    await setPlatformKey("FIND_APPRENTICESHIP_API_KEY", "fa-secret-77");
    const f = reply(200);
    expect((await testPlatformKey("FIND_APPRENTICESHIP_API_KEY", f)).ok).toBe(true);
    const [url, init] = (f as unknown as { mock: { calls: [string, RequestInit][] } }).mock.calls[0];
    expect(url).toBe("https://api.apprenticeships.education.gov.uk/vacancies/vacancy?PageSize=1&PageNumber=1");
    expect(init.headers).toMatchObject({ "Ocp-Apim-Subscription-Key": "fa-secret-77", "X-Version": "2" });
    expect(JSON.stringify(await testPlatformKey("FIND_APPRENTICESHIP_API_KEY", reply(401)))).not.toContain("fa-secret");
  });

  it("sends Jooble a real word: it answers 400 to an empty search even with a good key", async () => {
    await setPlatformKey("JOOBLE_API_KEY", "jb-1234");
    const f = reply(200);
    expect((await testPlatformKey("JOOBLE_API_KEY", f)).ok).toBe(true);
    const init = (f as unknown as { mock: { calls: [string, RequestInit][] } }).mock.calls[0][1];
    expect(JSON.parse(String(init.body)).keywords).not.toBe("");
  });

  it("tests Flipkart's and eBay's pairs together, with the credentials in headers, never the address", async () => {
    await setPlatformKey("FLIPKART_AFFILIATE_ID", "fk-track-1");
    const none = reply(200);
    expect(await testPlatformKey("FLIPKART_AFFILIATE_ID", none)).toEqual({ ok: false, message: "Set FLIPKART_AFFILIATE_TOKEN first." });
    expect(none).not.toHaveBeenCalled();
    await setPlatformKey("FLIPKART_AFFILIATE_TOKEN", "fk-token-secret");
    const f = reply(200);
    expect((await testPlatformKey("FLIPKART_AFFILIATE_TOKEN", f)).ok).toBe(true);
    const [, fkInit] = (f as unknown as { mock: { calls: [string, RequestInit][] } }).mock.calls[0];
    expect(fkInit.headers).toMatchObject({ "Fk-Affiliate-Id": "fk-track-1", "Fk-Affiliate-Token": "fk-token-secret" });
    await setPlatformKey("EBAY_CLIENT_ID", "ebay-app-1");
    await setPlatformKey("EBAY_CLIENT_SECRET", "ebay-cert-secret");
    const e = reply(401);
    const bad = await testPlatformKey("EBAY_CLIENT_ID", e);
    expect(bad.message).toContain("Rejected (401)");
    const [url, init] = (e as unknown as { mock: { calls: [string, RequestInit][] } }).mock.calls[0];
    expect(url).toBe("https://api.ebay.com/identity/v1/oauth2/token");
    expect(url).not.toMatch(/ebay-app|ebay-cert/);
    expect((init.headers as Record<string, string>).authorization).toBe(`Basic ${Buffer.from("ebay-app-1:ebay-cert-secret").toString("base64")}`);
    expect(JSON.stringify(bad)).not.toContain("ebay-cert");
  });

  it("tests Simpler.Grants.gov with X-API-Key and clist.by with ApiKey username:key", async () => {
    await setPlatformKey("SIMPLER_GRANTS_API_KEY", "sg-key-1234");
    const sg = reply(200);
    expect((await testPlatformKey("SIMPLER_GRANTS_API_KEY", sg)).ok).toBe(true);
    const [sgUrl, sgInit] = (sg as unknown as { mock: { calls: [string, RequestInit][] } }).mock.calls[0];
    expect(sgUrl).toBe("https://api.simpler.grants.gov/v1/opportunities/search");
    expect((sgInit.headers as Record<string, string>)["X-API-Key"]).toBe("sg-key-1234");
    await setPlatformKey("CLIST_API_KEY", "cl-key-1234");
    expect((await testPlatformKey("CLIST_API_KEY", reply(200))).message).toBe("Set CLIST_USERNAME first.");
    await setPlatformKey("CLIST_USERNAME", "someone");
    const cl = reply(200);
    expect((await testPlatformKey("CLIST_USERNAME", cl)).ok).toBe(true);
    const clInit = (cl as unknown as { mock: { calls: [string, RequestInit][] } }).mock.calls[0][1];
    expect((clInit.headers as Record<string, string>).authorization).toBe("ApiKey someone:cl-key-1234");
  });

  it("tests Kaggle's new token as a Bearer token, on its own", async () => {
    await setPlatformKey("KAGGLE_API_TOKEN", "KGAT_abc123");
    const f = reply(200);
    expect((await testPlatformKey("KAGGLE_API_TOKEN", f)).ok).toBe(true);
    const init = (f as unknown as { mock: { calls: [string, RequestInit][] } }).mock.calls[0][1];
    expect((init.headers as Record<string, string>).authorization).toBe("Bearer KGAT_abc123");
  });
});

describe("TheirStack's keys are tested one by one (2026-11-05)", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    __resetPlatformKeys();
  });
  it("says how many of the keys work", async () => {
    vi.stubEnv("THEIRSTACK_API_KEYS", "good-key-1111,bad-key-2222");
    const fetcher = vi.fn(async (_u: string | URL | Request, init?: RequestInit) => new Response("{}", { status: String((init?.headers as Record<string, string>).authorization).includes("good") ? 200 : 401 }));
    const r = await testPlatformKey("THEIRSTACK_API_KEYS", fetcher as unknown as typeof fetch);
    expect(r).toEqual({ ok: true, message: "1 of 2 keys work, 1 rejected. Credits aren't checked here; a key out of credits is skipped during searches." });
  });
});
