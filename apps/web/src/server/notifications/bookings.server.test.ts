import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/server/supabase", () => ({ getSupabaseAdmin: () => null, touchTenant: async () => undefined }));
const push = vi.hoisted(() => ({ sent: 0, got: [] as { title: string; body: string }[] }));
vi.mock("@/server/push/subscriptions", () => ({ notifyTenant: vi.fn(async (_t: string, p: { title: string; body: string }) => (push.got.push(p), { sent: push.sent })) }));
const mails = vi.hoisted(() => [] as { to: string; subject: string; text: string }[]);
vi.mock("@/server/notify", () => ({ sendMail: vi.fn(async (m: { to: string; subject: string; text: string }) => (mails.push(m), { sent: true })) }));
vi.mock("@/server/accountEmail", () => ({ accountEmail: async (t: string) => ({ email: `${t}@example.com` }) }));

import { DEFAULT_NOTIFY_PREFS } from "@/domain/notifications/prefs";
import { stateStore } from "@/server/state";
import { tell as tellMarket } from "../marketplace/store";
import { tell as tellCofounder } from "../cofounders/store";
import { tell as tellNetwork } from "../network/network";
import { nudge } from "./deliver";
import { tellLater } from "./later";

const T = "t-book";
const booking = { category: "booking_update" as const, title: "Demo class confirmed by Sunrise School", body: "Monday 10:00 (IST).", href: "/app/m/teaching/pipeline" };

beforeEach(async () => {
  push.sent = 0;
  push.got.length = 0;
  mails.length = 0;
  for (const s of ["wj.notifyprefs", "wj.mailed"] as const) await stateStore.remove(T, s);
});

describe("emails about bookings and messages", () => {
  it("emails each change to a booking when no push reached them, and none when one did", async () => {
    const opts = { email: { key: "demo:r1", everyMs: 0 } };
    await tellLater({ tenantId: T, notice: booking, opts });
    await tellLater({ tenantId: T, notice: { ...booking, title: "Demo class cancelled by Sunrise School" }, opts });
    expect(mails.map((m) => [m.to, m.subject])).toEqual([["t-book@example.com", "Demo class confirmed by Sunrise School"], ["t-book@example.com", "Demo class cancelled by Sunrise School"]]);
    push.sent = 1;
    await tellLater({ tenantId: T, notice: booking, opts });
    expect(mails).toHaveLength(2);
  });

  it("sends nothing by email to someone who turned these emails off", async () => {
    await stateStore.put(T, "wj.notifyprefs", { ...DEFAULT_NOTIFY_PREFS, bookings: { bell: true, push: true, email: false }, messages: { bell: true, push: true, email: false } });
    await tellLater({ tenantId: T, notice: booking, opts: { email: { key: "demo:r1", everyMs: 0 } } });
    await tellMarket(T, "t1", "You have a new message", { message: true });
    expect(mails).toEqual([]);
  });

  it("emails a conversation's messages once per spell, and a deal's changes each time", async () => {
    for (let i = 0; i < 3; i++) {
      await tellMarket(T, "t1", "You have a new message", { message: true });
      await tellCofounder(T, "You have a new message", "c1");
      await tellNetwork(T, "You have a new message from a connection", "/app/network/messages/n1", "n1");
    }
    expect(mails).toHaveLength(3);
    await tellMarket(T, "t1", "You have a new offer");
    await tellMarket(T, "t1", "A meet-up is arranged");
    expect(mails.map((m) => m.subject).slice(3)).toEqual(["You have a new offer", "A meet-up is arranged"]);
  });

  it("never emails the rest of what happens on the network", async () => {
    await tellNetwork(T, "Someone commented on your post", "/app/network");
    await tellCofounder(T, "Someone is interested in connecting");
    expect(mails).toEqual([]);
  });

  it("keeps a therapist's name out of the push and the email", async () => {
    await nudge(T, { ...booking, title: "Calm Minds Clinic replied", body: "Open WonderWorks to see it." }, { email: { key: "update:r1", everyMs: 0 }, discreetTitle: "You have an update" });
    expect(push.got.map((p) => p.title)).toEqual(["You have an update"]);
    expect(mails[0].subject + mails[0].text).not.toMatch(/Calm Minds/);
  });
});
