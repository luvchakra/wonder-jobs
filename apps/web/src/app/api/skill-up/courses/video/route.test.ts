import { NextResponse } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ session: vi.fn(), member: vi.fn(), visitor: vi.fn(), media: vi.fn<(keys: unknown, file: string) => Promise<unknown>>(async () => ({ ok: true, url: "https://media/x", captions: null })) }));
vi.mock("@/server/auth", () => ({ requireSession: m.session }));
vi.mock("@/server/skillup/catalogue", () => ({ lessonOpenTo: m.member }));
vi.mock("@/server/skillup/share", () => ({ videoForAnyone: m.visitor }));
vi.mock("@/server/skillup/courseMedia", () => ({ mediaKeys: async () => ({ id: "i", secret: "s" }), lessonMedia: m.media }));
import { GET } from "./route";

const ask = (address = "1.1.1.1") => GET(new Request("http://x/api/skill-up/courses/video?course=iam&lesson=1.2", { headers: { "x-forwarded-for": address } }));
const found = (file: string) => ({ course: { slug: "iam" }, lesson: { id: "1.2", file } });
const signedOut = (status = 401) => m.session.mockImplementation(async () => NextResponse.json({ error: "no" }, { status }));
beforeEach(() => {
  vi.clearAllMocks();
  m.member.mockResolvedValue(found("members"));
  m.visitor.mockResolvedValue(found("shared"));
});

describe("a lesson's video", () => {
  it("asks what a member may open for a member, and what a shared link shows for someone signed out", async () => {
    m.session.mockResolvedValue({ userId: "u", tenantId: "t" });
    expect((await ask()).status).toBe(200);
    expect(m.visitor).not.toHaveBeenCalled();
    signedOut();
    expect(await (await ask()).json()).toEqual({ url: "https://media/x", captions: null });
    expect(m.media.mock.calls.map((c) => c[1])).toEqual(["iam/members", "iam/shared"]);
    expect(m.member).toHaveBeenCalledTimes(1);
  });

  it("gives a visitor nothing that isn't open to anyone", async () => {
    signedOut();
    m.visitor.mockResolvedValue(null);
    expect((await ask()).status).toBe(404);
    expect(m.media).not.toHaveBeenCalled();
  });

  it.each([423, 428, 503])("doesn't treat a refused member (%i) as a visitor", async (status) => {
    signedOut(status);
    expect((await ask()).status).toBe(status);
    expect(m.visitor).not.toHaveBeenCalled();
  });

  it("limits each visitor's address, and leaves others alone", async () => {
    signedOut();
    let last = 200;
    for (let i = 0; i < 41; i++) last = (await ask("9.9.9.9")).status;
    expect(last).toBe(429);
    expect((await ask("8.8.8.8")).status).toBe(200);
  });
});
