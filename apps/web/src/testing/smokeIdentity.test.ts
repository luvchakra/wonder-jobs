import { describe, expect, it, vi } from "vitest";
import { HEADER, identityHeaders, sameSite } from "../../smoke/identity.mjs";

const env = { SMOKE_SIGN_IN: "github", ACTIONS_ID_TOKEN_REQUEST_URL: "https://github.example.com/token?v=1", ACTIONS_ID_TOKEN_REQUEST_TOKEN: "ask" } as unknown as NodeJS.ProcessEnv;
const token = (seconds: number) => `h.${Buffer.from(JSON.stringify({ exp: seconds })).toString("base64url")}.s`;

describe("getting past the hosting sign-in", () => {
  it("sends nothing, and asks GitHub for nothing, where no sign-in is in the way", async () => {
    const fetcher = vi.fn();
    expect(await identityHeaders({} as NodeJS.ProcessEnv, 0, fetcher)).toEqual({});
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("hides the token in the log, keeps it, and renews it before it runs out", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const fetcher = vi.fn().mockResolvedValueOnce(Response.json({ value: token(600) })).mockResolvedValueOnce(Response.json({ value: token(1200) }));
    expect(await identityHeaders(env, 0, fetcher)).toEqual({ [HEADER]: token(600) });
    await identityHeaders(env, 400_000, fetcher);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(await identityHeaders(env, 520_000, fetcher)).toEqual({ [HEADER]: token(1200) });
    expect(fetcher.mock.calls[0][0]).toContain("audience=https%3A%2F%2Fgithub.com%2Fluvchakra");
    expect(log).toHaveBeenCalledWith(`::add-mask::${token(600)}`);
    log.mockRestore();
  });

  it("is for the site being checked only", () => {
    expect(sameSite("https://test.example.com/a", "https://test.example.com")).toBe(true);
    expect(sameSite("https://test.example.com.evil.com/", "https://test.example.com")).toBe(false);
    expect(sameSite("https://vitals.vercel-insights.com/x", "https://test.example.com")).toBe(false);
  });
});
