import { beforeEach, describe, expect, it, vi } from "vitest";

const getUserById = vi.hoisted(() => vi.fn());
vi.mock("@/server/supabase", () => ({ getSupabaseAdmin: () => ({ auth: { admin: { getUserById } } }) }));

import { accountEmail } from "./accountEmail";

const ID = "3f0c1f6e-1111-4222-8333-444455556666";

describe("accountEmail", () => {
  beforeEach(() => {
    // As supabase-js does: an id that isn't a UUID throws.
    getUserById.mockReset().mockImplementation(async (id: string) => {
      if (id !== ID) throw new Error("@supabase/auth-js: Expected parameter to be UUID but is not");
      return { data: { user: { email: "a@example.com", user_metadata: { full_name: "Asha Rao" } } }, error: null };
    });
  });

  it("gives a real account's email and first name", async () => {
    expect(await accountEmail(ID)).toEqual({ email: "a@example.com", name: "Asha" });
  });

  // WORKS-51: a leftover test account failed the daily run's digests every day.
  it("has no email for an account that isn't a sign-in account, and doesn't throw", async () => {
    expect(await accountEmail("tenant-under-test")).toBeNull();
    expect(getUserById).not.toHaveBeenCalled();
  });
});
