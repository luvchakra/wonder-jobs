import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("./supabase", () => ({ getSupabaseAdmin: () => ({ rpc: db.rpc }) }));
vi.mock("./platform/crash", () => ({ routeFailed: vi.fn() }));
import { saveMemberSource } from "./memberSource";

const from = { source: "youtube", medium: "video", campaign: "ww-p1", landing: "/courses" };
beforeEach(() => void db.rpc.mockReset().mockResolvedValue({ error: null }));
afterEach(() => vi.restoreAllMocks());

describe("saveMemberSource", () => {
  it("asks the database to save it for that one account", async () => {
    await saveMemberSource({ email: " Me@Example.org " }, { ...from, ip: "1.2.3.4" });
    expect(db.rpc).toHaveBeenCalledExactlyOnceWith("save_member_source", { p_id: null, p_email: "me@example.org", p_source: "youtube", p_medium: "video", p_campaign: "ww-p1", p_landing: "/courses" });
  });

  it("asks nothing for a source that isn't on the list", async () => {
    await saveMemberSource({ id: "u1" }, { ...from, source: "made-up" });
    expect(db.rpc).not.toHaveBeenCalled();
  });

  it("never fails a sign-up, whatever the database does", async () => {
    db.rpc.mockResolvedValueOnce({ error: { message: "no such function" } }).mockRejectedValueOnce(new Error("offline"));
    await expect(saveMemberSource({ id: "u1" }, from)).resolves.toBeUndefined();
    await expect(saveMemberSource({ id: "u1" }, from)).resolves.toBeUndefined();
  });
});
