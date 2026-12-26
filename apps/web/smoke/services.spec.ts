import { ask, expect, test } from "./site";

/** The parts behind the pages. Nothing here signs in, sends or saves. */
const VERSION = process.env.SMOKE_VERSION || process.env.RELEASE_SHA;

test("it is the version being released", async () => {
  test.skip(!VERSION, "No version to compare with.");
  const { version } = await (await ask("/api/version")).json();
  expect(version).toHaveLength(12);
  expect(VERSION!.slice(0, 12)).toBe(version);
});

test("the site reads its database", async () => {
  const res = await ask("/api/health");
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ ok: true });
});

for (const path of ["/app", "/app/network", "/app/skill-up", "/onboarding", "/help"])
  test(`${path} asks a visitor to sign in`, async () => {
    const res = await ask(path);
    expect(res.status).toBe(307);
    const to = new URL(res.headers.get("location")!, process.env.SMOKE_URL);
    expect(to.pathname + to.search).toBe(`/sign-in?next=${encodeURIComponent(path)}`);
  });

test("the admin is hidden from visitors", async () => {
  for (const path of ["/platform", "/platform/jobs-lake"]) expect((await ask(path)).status, path).toBe(404);
});

test("members' data and the timed jobs refuse a visitor", async () => {
  for (const path of ["/api/state", "/api/skill-up/courses", "/api/privacy/export", "/api/cron/reminders", "/api/cron/scheduled-runs"]) expect((await ask(path)).status, path).toBe(401);
});

test("the contact form's service answers and refuses an empty message", async () => {
  expect((await ask("/api/contact", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" })).status).toBe(400);
});
