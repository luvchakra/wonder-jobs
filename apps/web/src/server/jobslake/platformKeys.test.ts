import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { __MemoryStore, __setJobsLakeStore } from "./store";
import { __resetPlatformKeys, kaggleAuthorization, loadPlatformKeys, platformKey, platformKeyStatus, importPlatformKeysFromEnv, platformEnv, removePlatformKeyAt, setPlatformKey } from "./platformKeys";

describe("platform API keys — set on the platform, not the hosting dashboard", () => {
  beforeEach(() => {
    __setJobsLakeStore(new __MemoryStore());
    __resetPlatformKeys();
    vi.stubEnv("SECRET_ENCRYPTION_KEY", "k".repeat(40));
    vi.stubEnv("ADZUNA_APP_KEY", "");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    __resetPlatformKeys();
  });

  it("stores a key encrypted, gives it to the sources, and shows it only masked", async () => {
    expect(platformKey("ADZUNA_APP_KEY")).toBeUndefined();
    expect((await setPlatformKey("ADZUNA_APP_KEY", " abcdef123456 ")).ok).toBe(true);
    expect(platformKey("ADZUNA_APP_KEY")).toBe("abcdef123456");
    const row = (await platformKeyStatus()).find((k) => k.name === "ADZUNA_APP_KEY")!;
    expect(row).toMatchObject({ set: true, from: "platform" });
    expect(JSON.stringify(await platformKeyStatus())).not.toContain("abcdef123456");
  });

  it("removes a key, and refuses unknown names and junk values", async () => {
    await setPlatformKey("ADZUNA_APP_KEY", "abcdef123456");
    await setPlatformKey("ADZUNA_APP_KEY", null);
    expect(platformKey("ADZUNA_APP_KEY")).toBeUndefined();
    expect((await setPlatformKey("SUPABASE_SERVICE_ROLE_KEY", "abcdef123456")).ok).toBe(false);
    expect((await setPlatformKey("ADZUNA_APP_KEY", "ab")).ok).toBe(false);
  });

  it("shares one read between callers that arrive together (a page resolving every source at once)", async () => {
    const store = new __MemoryStore();
    __setJobsLakeStore(store);
    const spy = vi.spyOn(store, "listCredentials");
    const each = vi.spyOn(store, "getCredential");
    await Promise.all(Array.from({ length: 50 }, () => loadPlatformKeys()));
    // One read of all the keys: not fifty, and not one a key.
    expect(spy).toHaveBeenCalledTimes(1);
    expect(each).not.toHaveBeenCalled();
  });

  it("lets a deployment variable of the same name win", async () => {
    await setPlatformKey("ADZUNA_APP_KEY", "fromplatform");
    vi.stubEnv("ADZUNA_APP_KEY", "fromenv");
    await loadPlatformKeys(Date.now(), true);
    expect(platformKey("ADZUNA_APP_KEY")).toBe("fromenv");
    expect((await platformKeyStatus()).find((k) => k.name === "ADZUNA_APP_KEY")).toMatchObject({ from: "environment", masked: "Set in the deployment" });
  });

  it("gives Kaggle the new token as Bearer, else the old pair (deployment variables only) as Basic, else nothing", async () => {
    expect(kaggleAuthorization()).toBeUndefined();
    vi.stubEnv("KAGGLE_USERNAME", "someone");
    vi.stubEnv("KAGGLE_KEY", "abcd1234");
    expect(kaggleAuthorization()).toBe(`Basic ${Buffer.from("someone:abcd1234").toString("base64")}`);
    await setPlatformKey("KAGGLE_API_TOKEN", "KGAT_abc123");
    expect(kaggleAuthorization()).toBe("Bearer KGAT_abc123");
  });
});

describe("several TheirStack keys on Admin → Keys (2026-11-05)", () => {
  beforeEach(() => {
    __setJobsLakeStore(new __MemoryStore());
    __resetPlatformKeys();
    vi.stubEnv("SECRET_ENCRYPTION_KEY", "k".repeat(40));
    vi.stubEnv("THEIRSTACK_API_KEYS", "envkey-111111");
    vi.stubEnv("THEIRSTACK_API_KEY", "");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    __resetPlatformKeys();
  });

  it("adds keys to the list, lists them masked, removes one, and the source uses the admin's first, then the deployment's", async () => {
    const { theirStackKeys } = await import("@/server/jobs/theirstack");
    expect((await setPlatformKey("THEIRSTACK_API_KEYS", "adminkey-aaaa1111\nadminkey-bbbb2222")).ok).toBe(true);
    expect((await setPlatformKey("THEIRSTACK_API_KEYS", "adminkey-bbbb2222, adminkey-cccc3333")).message).toMatch(/^1 key added \(3 saved\)/);
    const row = (await platformKeyStatus()).find((k) => k.name === "THEIRSTACK_API_KEYS")!;
    expect(row).toMatchObject({ set: true, from: "platform", envCount: 1, masked: "3 keys + 1 in the deployment" });
    expect(row.keys).toEqual(["••••••••1111", "••••••••2222", "••••••••3333"]);
    expect(JSON.stringify(row)).not.toContain("adminkey");
    expect(theirStackKeys()).toEqual(["adminkey-aaaa1111", "adminkey-bbbb2222", "adminkey-cccc3333", "envkey-111111"]);
    expect((await removePlatformKeyAt("THEIRSTACK_API_KEYS", 1)).ok).toBe(true);
    expect(theirStackKeys()).toEqual(["adminkey-aaaa1111", "adminkey-cccc3333", "envkey-111111"]);
    expect((await removePlatformKeyAt("THEIRSTACK_API_KEYS", 9)).ok).toBe(false);
  });
});

describe("copying the deployment's TheirStack keys to Admin (2026-11-05)", () => {
  beforeEach(() => {
    __setJobsLakeStore(new __MemoryStore());
    __resetPlatformKeys();
    vi.stubEnv("SECRET_ENCRYPTION_KEY", "k".repeat(40));
    vi.stubEnv("THEIRSTACK_API_KEYS", "envkey-aaaa1111,envkey-bbbb2222");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    __resetPlatformKeys();
  });
  it("adds them to the admin's list, masked, and says the variable can go", async () => {
    const r = await importPlatformKeysFromEnv("THEIRSTACK_API_KEYS");
    expect(r.ok).toBe(true);
    expect(r.message).toMatch(/2 keys added \(2 saved\).*delete THEIRSTACK_API_KEYS in Vercel/);
    expect(r.message).not.toContain("envkey");
    vi.stubEnv("THEIRSTACK_API_KEYS", "");
    const row = (await platformKeyStatus()).find((k) => k.name === "THEIRSTACK_API_KEYS")!;
    expect(row).toMatchObject({ set: true, from: "platform", keys: ["••••••••1111", "••••••••2222"] });
  });
  it("refuses a key that isn't a multi-key entry, and an empty deployment", async () => {
    expect((await importPlatformKeysFromEnv("ADZUNA_APP_KEY")).ok).toBe(false);
    vi.stubEnv("THEIRSTACK_API_KEYS", "");
    expect((await importPlatformKeysFromEnv("THEIRSTACK_API_KEYS")).ok).toBe(false);
  });
});

describe("the platform's own settings on Admin → Keys (owner, 2026-11-06: off the deployment)", () => {
  beforeEach(() => {
    __setJobsLakeStore(new __MemoryStore());
    __resetPlatformKeys();
    vi.stubEnv("SECRET_ENCRYPTION_KEY", "k".repeat(40));
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    __resetPlatformKeys();
  });

  it("fills what the deployment leaves unset (or empty) from the admin's store; the deployment's value still wins", async () => {
    await setPlatformKey("SMTP_HOST", "smtp.admin.example");
    await setPlatformKey("SMTP_PORT", "587");
    vi.stubEnv("SMTP_USER", "");
    await setPlatformKey("SMTP_USER", "me@admin.example");
    vi.stubEnv("CONTACT_NOTIFY_EMAILS", "deploy@example.com");
    await setPlatformKey("CONTACT_NOTIFY_EMAILS", "admin@example.com");
    const env = await platformEnv();
    expect(env.SMTP_HOST).toBe("smtp.admin.example");
    expect(env.SMTP_PORT).toBe("587");
    expect(env.SMTP_USER).toBe("me@admin.example");
    expect(env.CONTACT_NOTIFY_EMAILS).toBe("deploy@example.com");
  });

  it("shows a plain setting in full and a secret masked; a short port is accepted", async () => {
    expect((await setPlatformKey("SMTP_PORT", "465")).ok).toBe(true);
    await setPlatformKey("SMTP_PASS", "a-long-mailbox-password");
    const status = await platformKeyStatus();
    expect(status.find((k) => k.name === "SMTP_PORT")).toMatchObject({ group: "email", masked: "465", from: "platform" });
    const pass = status.find((k) => k.name === "SMTP_PASS")!;
    expect(pass.masked).not.toContain("mailbox");
    expect(status.find((k) => k.name === "ADZUNA_APP_ID")?.group).toBe("sources");
  });

  it("copies a single value from the deployment so its variable can be deleted", async () => {
    vi.stubEnv("WONDERJOBS_AI_KEY", "sk-deploy-value-1234");
    const r = await importPlatformKeysFromEnv("WONDERJOBS_AI_KEY");
    expect(r.ok).toBe(true);
    vi.stubEnv("WONDERJOBS_AI_KEY", "");
    expect((await platformEnv()).WONDERJOBS_AI_KEY).toBe("sk-deploy-value-1234");
  });
});
