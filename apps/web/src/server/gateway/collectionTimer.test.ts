import { beforeEach, describe, expect, it, vi } from "vitest";

const s = vi.hoisted(() => ({ active: false, recent: false, askedMinutes: 0, dispatch: vi.fn(), record: vi.fn() }));
vi.mock("./liveRun", () => ({ readLiveRun: async () => ({}), liveActive: () => s.active }));
vi.mock("./importRuns", () => ({ lastScheduledRunWithin: async (m: number) => ((s.askedMinutes = m), s.recent) }));
vi.mock("./dispatch", () => ({ dispatchCollection: s.dispatch }));
vi.mock("@/server/jobslake/platformKeys", () => ({ loadPlatformKeys: async () => undefined }));
vi.mock("@/server/scheduler/store", () => ({ recordCronRun: s.record }));

import { TRIGGER_EVERY_HOURS } from "@/domain/gateway/budget";
import { startScheduledCollection } from "./collectionTimer";
import { GET } from "@/app/api/cron/collection-timer/route";

beforeEach(() => {
  Object.assign(s, { active: false, recent: false });
  s.dispatch.mockReset().mockResolvedValue({ ok: true });
  s.record.mockReset();
});

describe("the collection timer", () => {
  it("starts the scheduled collection on GitHub", async () => {
    expect(await startScheduledCollection()).toMatchObject({ ok: true, started: true });
    expect(s.dispatch).toHaveBeenCalledExactlyOnceWith({ mode: "scheduled", by: "the scheduled run" });
    expect(s.record).not.toHaveBeenCalled();
  });

  it("starts nothing while one runs or just after one", async () => {
    s.active = true;
    expect(await startScheduledCollection()).toMatchObject({ ok: true, started: false });
    Object.assign(s, { active: false, recent: true });
    expect(await startScheduledCollection()).toMatchObject({ ok: true, started: false });
    expect(s.dispatch).not.toHaveBeenCalled();
  });

  it("allows for ticks 3 hours apart landing 2 hours apart, and a run of up to 25 minutes between them", async () => {
    await startScheduledCollection();
    expect(s.askedMinutes).toBeLessThanOrEqual((TRIGGER_EVERY_HOURS - 1) * 60 - 25);
  });

  it("records a refusal, so a run that never started shows", async () => {
    s.dispatch.mockResolvedValue({ ok: false, message: "GitHub refused to start the collection (401)." });
    expect(await startScheduledCollection()).toMatchObject({ ok: false, started: false });
    expect(s.record).toHaveBeenCalledWith(expect.objectContaining({ job: "gateway-collect", outcome: "failed", summary: expect.stringContaining("401") }));
  });

  it("answers only a caller with the cron secret", async () => {
    vi.stubEnv("CRON_SECRET", "timer-secret");
    expect((await GET(new Request("https://x.test/api/cron/collection-timer"))).status).toBe(401);
    expect(s.dispatch).not.toHaveBeenCalled();
    expect((await GET(new Request("https://x.test/api/cron/collection-timer", { headers: { authorization: "Bearer timer-secret" } }))).status).toBe(200);
    vi.unstubAllEnvs();
  });
});
