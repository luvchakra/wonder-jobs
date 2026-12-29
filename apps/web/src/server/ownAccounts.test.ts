import { expect, it, vi } from "vitest";

const rpc = vi.hoisted(() => vi.fn());
vi.mock("./supabase", () => ({ getSupabaseAdmin: () => ({ rpc }) }));
const { isOwnAccount } = await import("./ownAccounts");

it("knows our own accounts, reads the list at most once an hour, and answers no when it can't", async () => {
  rpc.mockResolvedValueOnce({ data: null, error: { message: "down" } });
  expect(await isOwnAccount("ours", 0)).toBe(false);
  rpc.mockResolvedValue({ data: ["ours"], error: null });
  expect(await isOwnAccount("ours", 0)).toBe(true);
  expect(await isOwnAccount("someone", 60_000)).toBe(false);
  expect(rpc).toHaveBeenCalledTimes(2);
  await isOwnAccount("someone", 3_700_000);
  expect(rpc).toHaveBeenCalledTimes(3);
});
