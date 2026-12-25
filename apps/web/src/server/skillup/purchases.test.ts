import { beforeEach, describe, expect, it, vi } from "vitest";
const rz = vi.hoisted(() => ({
  orders: new Map<string, { id: string; status: string; amount: number; amountPaid: number; currency: string; notes: Record<string, string> }>(),
  create: vi.fn(),
  refund: vi.fn(),
  refunded: vi.fn(async () => 0),
  mode: "rzp_live_abcdefgh",
}));
vi.mock("@/server/supabase", () => ({ getSupabaseAdmin: () => null, touchTenant: async () => undefined, forgetTenant: () => undefined }));
vi.mock("@/server/billing/service", () => ({ tenantPlan: vi.fn(async () => ({ plan: "free" })) }));
vi.mock("@/server/billing/credentials", () => ({ loadBillingKeys: async () => undefined, adminBillingKey: () => undefined }));
const mail = vi.hoisted(() => ({ send: vi.fn(async (m: { to: string; subject: string; text: string; html?: string }) => ({ sent: !!m.to })) }));
vi.mock("@/server/notify", async (original) => ({ ...(await original<object>()), sendMail: mail.send }));
vi.mock("@/server/accountEmail", () => ({ accountEmail: async (id: string) => ({ email: `${id}@x.test`, name: "Asha" }) }));
vi.mock("./courseMedia", () => ({ mediaKeys: async () => ({ id: "i", secret: "s" }) }));
vi.mock("@/server/jobslake/access", () => ({ isAdminSession: (s: { email?: string }) => s.email === "admin@x.test" }));
vi.mock("@/server/billing/razorpay", async (original) => ({
  ...(await original<object>()),
  razorpayCreateOrder: rz.create,
  razorpayOrder: vi.fn(async (_: unknown, id: string) => rz.orders.get(id)),
  razorpayOrderPayment: vi.fn(async (_: unknown, id: string) => `pay_${id}`),
  razorpayRefunded: rz.refunded,
  razorpayRefund: rz.refund,
}));

import { courseShare } from "@/components/skillup/share";
import { lessonsOf } from "@/domain/skills/courses";
import { PLATFORM_TENANT } from "@/server/billing/plansConfig";
import { MemoryBillingStore, setBillingStoreForTests } from "@/server/billing/store";
import { ProviderError } from "@/server/billing/stripe";
import { hmacSha256Hex } from "@/server/crypto";
import { resetTablesForTests } from "@/server/db/table";
import { ACCOUNT_DATA } from "@/server/privacy/accountData";
import { stateStore } from "@/server/state";
import { coursesListedFor, coursesOpenTo, forgetControl, lessonOpenTo, saveCoupons, saveCourse } from "./catalogue";
import { COURSES } from "./courses";
import { sharedCourse } from "./share";
import { receiptLines, receiptStatus } from "@/domain/skills/courseReceipt";
import { myReceipt, receiptEmail } from "./receipt";
import { purchases, reconcileCourseOrders, settleCourseOrder } from "./purchaseStore";
import { askRefund, confirmPurchase, declineRefund, myPurchase, quote, refundPurchase, salesReport, startPurchase } from "./purchases";

const asha = { userId: "asha", tenantId: "asha", email: "asha@x.test" };
const ravi = { userId: "ravi", tenantId: "ravi", email: "ravi@x.test" };
const admin = { userId: "adm", tenantId: "adm", email: "admin@x.test" };
const course = COURSES.find((c) => c.status === "live")!;
const lessons = lessonsOf(course);
let ledger: MemoryBillingStore;

const pays = (id: string) => Object.assign(rz.orders.get(id)!, { status: "paid", amountPaid: rz.orders.get(id)!.amount });
const buys = async (who = asha, code?: string) => {
  const s = await startPurchase(who, course.slug, code);
  if (s.state !== "pay") throw new Error("already owned");
  pays(s.orderId);
  await settleCourseOrder(s.orderId);
  return s.orderId;
};
const isOpen = async (who = asha) => (await coursesOpenTo(who))!.some((c) => c.slug === course.slug);

beforeEach(async () => {
  vi.unstubAllEnvs();
  resetTablesForTests();
  rz.orders.clear();
  mail.send.mockClear();
  let n = 0;
  rz.create.mockReset().mockImplementation(async (_: unknown, i: { amount: number; currency: string; notes: Record<string, string> }) => {
    const o = { id: `order_${++n}`, status: "created", amount: i.amount, amountPaid: 0, currency: i.currency, notes: i.notes };
    rz.orders.set(o.id, o);
    return o;
  });
  rz.refund.mockReset().mockResolvedValue({ id: "rfnd_1" });
  rz.refunded.mockReset().mockResolvedValue(0);
  vi.stubEnv("RAZORPAY_KEY_ID", "rzp_live_abcdefgh");
  vi.stubEnv("RAZORPAY_KEY_SECRET", "secret-for-tests");
  ledger = new MemoryBillingStore();
  setBillingStoreForTests(ledger);
  await stateStore.put(PLATFORM_TENANT, "wj.courses", null);
  forgetControl();
  await saveCourse(course.slug, { access: "buy", pricing: { price: 79_900, sale: 39_900, free: 1 } });
});

describe("a course for sale", () => {
  it("is listed with its price, and only its free lessons open until it's bought", async () => {
    const seen = (await coursesListedFor(asha))!.find((c) => c.slug === course.slug)!;
    expect(seen).toMatchObject({ locked: true, offer: { amount: 39_900, list: 79_900, free: [lessons[0].id], canBuy: true } });
    expect(await isOpen()).toBe(false);
    expect(await lessonOpenTo(asha, course.slug, lessons[0].id)).not.toBeNull();
    expect(await lessonOpenTo(asha, course.slug, lessons[1].id)).toBeNull();
    // Anyone may be sent its page, with the price on it.
    expect((await sharedCourse(courseShare(course).url.split("/").pop()!))?.course.offer?.amount).toBe(39_900);
  });

  it("opens to the member who paid, and to nobody else", async () => {
    await buys();
    expect(await isOpen()).toBe(true);
    expect(await isOpen(ravi)).toBe(false);
    expect(await lessonOpenTo(asha, course.slug, lessons[1].id)).not.toBeNull();
    expect(await startPurchase(asha, course.slug).catch((e: Error) => e.message)).toMatch(/already open/);
    // Kept when the admin later hides it.
    await saveCourse(course.slug, { access: "hidden" });
    expect(await isOpen()).toBe(true);
  });

  it("charges the server's price, and one order serves repeated presses", async () => {
    const a = await startPurchase(asha, course.slug);
    const b = await startPurchase(asha, course.slug);
    expect(a).toEqual(b);
    expect(rz.create).toHaveBeenCalledTimes(1);
    expect(rz.create.mock.calls[0][1]).toMatchObject({ amount: 39_900, currency: "INR", notes: { tenant_id: "asha", course: course.slug } });
  });

  it("opens a course paid for without our hearing of it instead of charging again, and daily", async () => {
    const s = await startPurchase(asha, course.slug);
    if (s.state !== "pay") throw new Error();
    pays(s.orderId);
    expect(await startPurchase(asha, course.slug)).toEqual({ state: "owned" });
    const r = await startPurchase(ravi, course.slug);
    if (r.state !== "pay") throw new Error();
    pays(r.orderId);
    expect(await reconcileCourseOrders()).toEqual({ checked: 1, paid: 1, errors: 0 });
    expect(await isOpen(ravi)).toBe(true);
  });

  it("believes Razorpay, not the browser", async () => {
    const s = await startPurchase(asha, course.slug);
    if (s.state !== "pay") throw new Error();
    const signature = hmacSha256Hex("secret-for-tests", `${s.orderId}|pay_1`);
    await expect(confirmPurchase(asha, { orderId: s.orderId, paymentId: "pay_1", signature: "0".repeat(64) })).rejects.toThrow(/verified/);
    await expect(confirmPurchase(ravi, { orderId: s.orderId, paymentId: "pay_1", signature })).rejects.toThrow(/isn't yours/);
    expect(await confirmPurchase(asha, { orderId: s.orderId, paymentId: "pay_1", signature })).toEqual({ paid: false });
    expect(await isOpen()).toBe(false);
    pays(s.orderId);
    expect(await confirmPurchase(asha, { orderId: s.orderId, paymentId: "pay_1", signature })).toEqual({ paid: true });
    await settleCourseOrder(s.orderId);
    expect((await ledger.ledgerForTenant("asha")).map((r) => [r.kind, r.amount])).toEqual([["payment_succeeded", 39_900]]);
    // An order that isn't what was sold opens nothing.
    const r = await startPurchase(ravi, course.slug);
    if (r.state !== "pay") throw new Error();
    pays(r.orderId);
    rz.orders.get(r.orderId)!.notes.course = "another";
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(await settleCourseOrder(r.orderId)).toBe("mismatch");
    expect(await isOpen(ravi)).toBe(false);
  });

  it("takes money only with live keys; on test keys only an admin can try it", async () => {
    vi.stubEnv("RAZORPAY_KEY_ID", "rzp_test_abcdefgh");
    expect((await coursesListedFor(asha))!.find((c) => c.slug === course.slug)!.offer!.canBuy).toBe(false);
    await expect(startPurchase(asha, course.slug)).rejects.toThrow(/aren't open yet/);
    await buys(admin);
    expect(await salesReport()).toMatchObject({ sold: 0, taken: 0, sales: [{ test: true, status: "paid" }] });
  });

  it("applies a coupon, counts its uses, and refuses it once used up", async () => {
    await saveCoupons([{ code: "launch", percent: 80, maxUses: 1 }, { code: "SMALL", percent: 5 }]);
    expect(await quote(asha, course.slug, "Launch")).toMatchObject({ amount: 16_000, coupon: "LAUNCH" });
    expect(await quote(asha, course.slug, "SMALL")).not.toHaveProperty("coupon");
    await buys(asha, "LAUNCH");
    await expect(quote(ravi, course.slug, "LAUNCH")).rejects.toThrow(/used up/);
    await expect(saveCoupons([{ code: "FREE", percent: 100 }])).rejects.toThrow(/99 percent/);
  });
});

describe("refunds", () => {
  it("are asked for by the buyer within 30 days and given by an admin, once", async () => {
    const id = await buys();
    await expect(askRefund(ravi, id, "")).rejects.toThrow(/isn't yours/);
    await expect(askRefund(asha, id, "", new Date(Date.now() + 31 * 86_400_000))).rejects.toThrow(/30 days/);
    expect(await askRefund(asha, id, " Too basic ")).toMatchObject({ status: "refund_requested", canAsk: false });
    expect(rz.refund).not.toHaveBeenCalled();
    expect(await isOpen()).toBe(true);
    const { sales } = await salesReport();
    expect(sales[0]).toMatchObject({ refundReason: "Too basic", opened: 0, lessons: lessons.length });
    expect(JSON.stringify(sales)).not.toContain("asha");
    await refundPurchase(id);
    await expect(refundPurchase(id)).rejects.toThrow(/nothing to refund/);
    expect(rz.refund).toHaveBeenCalledTimes(1);
    expect(await isOpen()).toBe(false);
    expect(await myPurchase(asha, course.slug)).toBeNull();
    expect((await ledger.ledgerForTenant("asha")).map((r) => r.kind)).toEqual(["payment_succeeded", "refund"]);
    expect(await salesReport()).toMatchObject({ sold: 1, taken: 39_900, refunded: 39_900 });
  });

  it("stay unfinished when Razorpay's answer is lost, and finish without paying twice", async () => {
    const id = await buys();
    rz.refund.mockRejectedValueOnce(new ProviderError("down", 502));
    await expect(refundPurchase(id)).rejects.toThrow(/Press Refund again/);
    expect((await purchases().one({ order_id: id }))!.status).toBe("refunding");
    rz.refunded.mockResolvedValue(39_900);
    await refundPurchase(id);
    expect(rz.refund).toHaveBeenCalledTimes(1);
    expect((await purchases().one({ order_id: id }))!.status).toBe("refunded");
  });

  it("go back to how they were when Razorpay refuses, and a declined one leaves the course", async () => {
    const id = await buys();
    await askRefund(asha, id, "");
    rz.refund.mockRejectedValueOnce(new ProviderError("no", 400));
    await expect(refundPurchase(id)).rejects.toThrow(/refused/);
    expect((await purchases().one({ order_id: id }))!.status).toBe("refund_requested");
    await declineRefund(id);
    expect(await isOpen()).toBe(true);
    await expect(askRefund(asha, id, "")).rejects.toThrow(/already answered/);
  });
});

describe("a refund request", () => {
  const alerts = () => mail.send.mock.calls.map(([m]) => m).filter((m) => m.subject.includes("refund"));

  it("is emailed to every admin once, without the buyer or their reason", async () => {
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("JOBSLAKE_ADMIN_EMAILS", "one@x.test, two@x.test");
    const id = await buys();
    await askRefund(asha, id, "Too basic");
    await askRefund(asha, id, "Too basic");
    await vi.waitFor(() => expect(alerts()).toHaveLength(2));
    await new Promise((f) => setTimeout(f, 20));
    expect(alerts().map((m) => m.to)).toEqual(["one@x.test", "two@x.test"]);
    const { text, html } = alerts()[0];
    expect(text).toContain(`${course.title} for ₹399`);
    expect(text).toContain("/platform/jobs-lake/course-sales");
    expect(`${text}${html}`).not.toMatch(/asha|Too basic/i);
  });

  it("is still taken when the alert can't be sent, and alerts nobody outside the live site", async () => {
    await askRefund(asha, await buys(), "");
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("JOBSLAKE_ADMIN_EMAILS", "one@x.test");
    const id = await buys(ravi);
    await vi.waitFor(() => expect(mail.send).toHaveBeenCalledTimes(2)); // the two receipts
    expect(alerts()).toEqual([]);
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    mail.send.mockRejectedValueOnce(new Error("mailbox down"));
    expect(await askRefund(ravi, id, "")).toMatchObject({ status: "refund_requested" });
  });
});

describe("the receipt", () => {
  it("is emailed to the buyer once, however often the order is settled", async () => {
    const id = await buys();
    await vi.waitFor(() => expect(mail.send).toHaveBeenCalledTimes(1));
    await settleCourseOrder(id);
    await reconcileCourseOrders();
    await new Promise((f) => setTimeout(f, 20));
    expect(mail.send).toHaveBeenCalledTimes(1);
    const sent = mail.send.mock.calls[0][0];
    expect(sent).toMatchObject({ to: "asha@x.test", subject: `Your receipt for ${course.title}` });
    expect(sent.text).toContain("Total paid: ₹399");
    expect(sent.text).toContain(`/receipt/${id}`);
    expect(sent.text).toContain("It isn't a tax invoice.");
  });

  it("opens the course even when the email can't be sent", async () => {
    mail.send.mockRejectedValueOnce(new Error("mailbox down"));
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    await buys();
    await vi.waitFor(() => expect(mail.send).toHaveBeenCalled());
    expect(await isOpen()).toBe(true);
  });

  it("opens only for the member who paid, and only once it's paid", async () => {
    const id = await buys();
    expect(await myReceipt(asha, id)).toMatchObject({ orderId: id, paymentId: `pay_${id}`, course: course.title, list: 79_900, amount: 39_900, status: "paid", test: false });
    expect(await myReceipt(ravi, id)).toBeNull();
    const open = await startPurchase(ravi, course.slug);
    if (open.state !== "pay") throw new Error();
    expect(await myReceipt(ravi, open.orderId)).toBeNull();
  });

  it("shows what came off the price, and a refund after it", async () => {
    await saveCoupons([{ code: "LAUNCH", percent: 80 }]);
    const id = await buys(asha, "LAUNCH");
    expect(receiptLines((await myReceipt(asha, id))!)).toEqual([{ label: "Full price", amount: "₹799" }, { label: "Coupon LAUNCH", amount: "−₹639" }, { label: "Total paid", amount: "₹160" }]);
    expect(receiptStatus((await myReceipt(asha, id))!)).toBeUndefined();
    await refundPurchase(id);
    expect(receiptStatus((await myReceipt(asha, id))!)).toMatch(/^Refunded in full on /);
  });

  it("says a test payment moved no money, and escapes what it's given", async () => {
    const r = (await myReceipt(asha, await buys()))!;
    const m = receiptEmail({ ...r, course: "<b>x</b>", test: true });
    expect(m.subject).toMatch(/^Test payment: /);
    expect(m.text).toContain("no money moved");
    expect(m.html).not.toContain("<b>x</b>");
  });
});

it("is in the member's export and goes with their account; the payment stays in the ledger", async () => {
  await buys();
  await buys(ravi);
  const entry = ACCOUNT_DATA.find((d) => d.key === "coursePurchases")!;
  expect(await entry.export("asha")).toEqual([expect.objectContaining({ course: course.slug, amount: 39_900, status: "paid" })]);
  await entry.erase("asha");
  expect(await entry.export("asha")).toEqual([]);
  expect(await isOpen(ravi)).toBe(true);
  expect(await ledger.ledgerForTenant("asha")).toHaveLength(1);
});
