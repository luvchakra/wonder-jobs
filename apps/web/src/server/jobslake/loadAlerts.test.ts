import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/server/supabase", () => ({ getSupabaseAdmin: () => null, touchTenant: async () => undefined }));
const env = vi.hoisted(() => ({ value: {} as Record<string, string> }));
vi.mock("./platformKeys", async (orig) => ({ ...(await orig<object>()), platformEnv: async () => env.value }));

import { GIVE_UP_MS, settleLoadAlerts } from "./loadAlerts";
import { readWatches, saveWatches, watchLoading } from "./loadWatch";

const W = { sourceId: "thp_overture", name: "Overture Maps", by: "admin@example.com" };
const mails: { to: string; subject: string; text: string }[] = [];
const send = async (m: { to: string; subject: string; text: string }) => (mails.push(m), { sent: true });

beforeEach(async () => {
  env.value = { SMTP_HOST: "smtp.example.com", SMTP_USER: "u@example.com", SMTP_PASS: "p" };
  mails.length = 0;
  await saveWatches([]);
});

describe("the alert an admin is promised while listings load", () => {
  it("is only promised when it can be sent, and once per admin and source", async () => {
    expect(await watchLoading(W)).toBe(true);
    expect(await watchLoading(W)).toBe(true);
    expect(await watchLoading({ ...W, by: "service" })).toBe(false);
    env.value = {};
    expect(await watchLoading({ ...W, by: "other@example.com" })).toBe(false);
    expect(await readWatches()).toHaveLength(1);
  });

  it("sends nothing while loading, then one email when loaded", async () => {
    await watchLoading(W);
    expect(await settleLoadAlerts({ send, outcome: async () => null })).toEqual({ sent: 0, left: 1 });
    expect(await settleLoadAlerts({ send, outcome: async () => ({ kind: "loaded", valid: 960 }) })).toEqual({ sent: 1, left: 0 });
    await settleLoadAlerts({ send, outcome: async () => ({ kind: "loaded", valid: 960 }) });
    expect(mails).toHaveLength(1);
    expect(mails[0]).toMatchObject({ to: "admin@example.com", subject: "WonderWorks: Overture Maps has loaded" });
    expect(mails[0].text).toMatch(/960 valid listings/);
  });

  it("tells them once when loading fails, and again when it later works", async () => {
    await watchLoading(W);
    const failed = async () => ({ kind: "failed" as const, reason: "Source responded 403" });
    await settleLoadAlerts({ send, outcome: failed });
    await settleLoadAlerts({ send, outcome: failed });
    expect(mails.map((m) => m.subject)).toEqual(["WonderWorks: Overture Maps didn't load"]);
    await settleLoadAlerts({ send, outcome: async () => ({ kind: "loaded", valid: 5 }) });
    expect(mails).toHaveLength(2);
    expect(await readWatches()).toEqual([]);
  });

  it("keeps the promise when the mailbox fails, and says so when nothing came in three weeks", async () => {
    await watchLoading(W);
    const loaded = async () => ({ kind: "loaded" as const, valid: 5 });
    expect(await settleLoadAlerts({ send: async () => ({ sent: false }), outcome: loaded })).toEqual({ sent: 0, left: 1 });
    expect(await settleLoadAlerts({ send, outcome: async () => null, now: () => Date.now() + GIVE_UP_MS + 1000 })).toEqual({ sent: 1, left: 0 });
    expect(mails[0].text).toMatch(/three weeks/);
  });
});
