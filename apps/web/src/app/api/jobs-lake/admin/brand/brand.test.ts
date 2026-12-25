import { deflateSync } from "node:zlib";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";

vi.mock("@/server/supabase", () => ({ getSupabaseAdmin: () => null, touchTenant: async () => undefined }));
const revalidated: unknown[][] = [];
vi.mock("next/cache", () => ({
  unstable_cache: (read: () => unknown) => read,
  revalidateTag: (...a: unknown[]) => revalidated.push(["tag", ...a]),
  revalidatePath: (...a: unknown[]) => revalidated.push(["path", ...a]),
}));
const sent: Record<string, unknown>[] = [];
vi.mock("nodemailer", () => ({ default: { createTransport: () => ({ sendMail: async (m: Record<string, unknown>) => void sent.push(m), close: () => undefined }) } }));
let admin: string | null = "admin@wonderapps.biz";
vi.mock("@/server/jobslake/access", async (orig) => {
  const real = await orig<typeof import("@/server/jobslake/access")>();
  return { ...real, requireAdmin: async () => (admin ? { actor: admin, session: {} } : NextResponse.json({ error: { code: "FORBIDDEN", message: "Admins only" } }, { status: 403 })) };
});

import { GET, PUT } from "./route";
import { GET as publicGET } from "../../../brand/route";
import { GET as pictureGET } from "../../../brand/[file]/route";
import { setCurrentBrand } from "@/lib/brand/current";
import { PLATFORM_TENANT } from "@/server/billing/plansConfig";
import { renderEmailLayout } from "@/server/email/layout";
import { jobsLakeStore } from "@/server/jobslake/store";
import { sendMail } from "@/server/notify";
import { stateStore } from "@/server/state";

const put = (body: unknown) => PUT(new Request("http://localhost/api/jobs-lake/admin/brand", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }));
const picture = (file: string) => pictureGET(new Request("http://localhost"), { params: Promise.resolve({ file }) });
/** The start of a PNG of this size: all the server reads of one. */
const png = (w: number, h: number) => {
  const head = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]).copy(head);
  head.writeUInt32BE(w, 16);
  head.writeUInt32BE(h, 20);
  return Buffer.concat([head, deflateSync(Buffer.alloc(16))]).toString("base64");
};
const SMTP = { SMTP_HOST: "127.0.0.1", SMTP_PORT: "2525", SMTP_USER: "connect@wonderapps.biz", SMTP_PASS: "x" };
const mail = async () => {
  sent.length = 0;
  const m = renderEmailLayout({ origin: "https://works.wonderapps.biz", bodyHtml: "<p>Wonder found 3 jobs on WonderWorks</p>", bodyText: "Wonder found 3 jobs on WonderWorks", reason: "You asked for it." });
  expect(await sendMail({ to: "a@example.com", subject: "Your WonderWorks digest", ...m }, SMTP)).toEqual({ sent: true });
  return sent[0] as { from: string; subject: string; html: string; text: string; attachments?: { cid: string; content: Buffer }[] };
};

beforeEach(async () => {
  admin = "admin@wonderapps.biz";
  revalidated.length = 0;
  setCurrentBrand({});
  for (const k of ["wj.brand", "wj.brandfiles"] as const) await stateStore.remove(PLATFORM_TENANT, k);
});
afterAll(() => setCurrentBrand({}));

describe("the platform's branding", () => {
  it("only an admin reads who set it or changes it", async () => {
    admin = null;
    expect((await GET()).status).toBe(403);
    expect((await put({ fields: { name: "Acme" } })).status).toBe(403);
    expect(await stateStore.get(PLATFORM_TENANT, "wj.brand")).toBeFalsy();
  });

  it("saves for everyone, remakes every page, audits it, and never tells the public who did it", async () => {
    expect((await put({ fields: { name: "Acme", main: "#0b63ce" } })).status).toBe(200);
    expect(revalidated).toEqual([["tag", "brand", { expire: 0 }], ["path", "/", "layout"]]);
    expect((await (await GET()).json()).brand).toMatchObject({ name: "Acme", main: "#0b63ce", updatedBy: "admin@wonderapps.biz" });
    const pub = await (await publicGET()).text();
    expect(pub).toContain("Acme");
    expect(pub).not.toContain("admin@wonderapps.biz");
    expect((await jobsLakeStore().listAudit(3))[0]).toMatchObject({ action: "brand.update", actor: "admin@wonderapps.biz" });
  });

  it("goes back to the built-in branding when everything is cleared", async () => {
    await put({ fields: { name: "Acme" }, pictures: { logo: png(300, 60) } });
    await put({ fields: {}, pictures: { logo: null } });
    const { brand } = await (await GET()).json();
    expect(Object.keys(brand).sort()).toEqual(["updatedAt", "updatedBy"]);
    expect((await picture("logo")).status).toBe(404);
  });

  it("serves an uploaded picture, keeps it when only a word changes, and refuses what isn't a usable one", async () => {
    await put({ fields: {}, pictures: { logo: png(300, 60) } });
    await put({ fields: { name: "Acme" } });
    const res = await picture("logo");
    expect(res.headers.get("content-type")).toBe("image/png");
    expect(Buffer.from(await res.arrayBuffer()).toString("base64")).toBe(png(300, 60));
    for (const [which, data] of [["logo", Buffer.from("<svg onload=alert(1)>".repeat(5)).toString("base64")], ["icon", png(300, 60)], ["logo", png(5000, 60)]] as const) {
      const bad = await put({ fields: { name: "Changed" }, pictures: { [which]: data } });
      expect(bad.status).toBe(400);
    }
    expect((await (await GET()).json()).brand.name).toBe("Acme");
    for (const other of ["wj.brand", "constructor", "../logo"]) expect((await picture(other)).status).toBe(404);
  });
});

describe("emails follow the branding", () => {
  it("are exactly as before, with no picture, when nothing is set", async () => {
    const m = await mail();
    expect(m.subject).toBe("Your WonderWorks digest");
    expect(m.html).not.toContain("<img");
    expect(m.attachments ?? []).toHaveLength(0);
  });

  it("take the names in the sender, subject and both bodies", async () => {
    await put({ fields: { name: "Acme", assistant: "Nova" } });
    const m = await mail();
    expect(m.from).toBe("Acme <connect@wonderapps.biz>");
    expect(m.subject).toBe("Your Acme digest");
    expect(m.text).toContain("Nova found 3 jobs on Acme");
    expect(m.html + m.text).not.toMatch(/Wonder(?!apps)/);
  });

  it("are still sent from the mailbox itself, whatever contact address or name is set", async () => {
    await put({ fields: { name: "Acme, Inc", contactEmail: "hello@acme.test" } });
    expect((await mail()).from).toBe('"Acme, Inc" <connect@wonderapps.biz>');
  });

  it("carry the uploaded logo inside the email, never loaded from the web, and drop it when switched off", async () => {
    await put({ fields: { name: "Acme" }, pictures: { logo: png(300, 60) } });
    const m = await mail();
    const src = m.html.match(/<img[^>]*src="([^"]+)"/)?.[1];
    expect(src).toBe(`cid:${m.attachments?.[0].cid}`);
    expect(m.html.match(/<img/g)).toHaveLength(1);
    expect(m.html).toMatch(/<img[^>]*alt="Acme"/);
    await put({ fields: { name: "Acme", plainEmails: true } });
    const plain = await mail();
    expect(plain.html).not.toContain("<img");
    expect(plain.attachments ?? []).toHaveLength(0);
  });
});
