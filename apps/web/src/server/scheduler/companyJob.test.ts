import { expect, it, vi } from "vitest";

const s = vi.hoisted(() => ({ record: vi.fn(async () => undefined) }));
vi.mock("./store", () => ({ loadScheduler: async () => ({ companyRefresh: { enabled: true, logoLimit: 1, budgetSec: 1 } }), recordCronRun: s.record }));
vi.mock("@/server/jobslake/store", () => ({ jobsLakeStore: () => ({ listOpportunities: async () => [] }) }));
vi.mock("@/server/jobslake/companies", async (orig) => ({ ...(await orig<object>()), companyStore: () => ({ upsert: async () => Promise.reject(new Error("write refused")) }) }));

import { runCompanyRefresh } from "./companyJob";

it("records the step the company refresh stopped at", async () => {
  await runCompanyRefresh("cron");
  expect(s.record).toHaveBeenCalledWith(expect.objectContaining({ outcome: "failed", failedSteps: [{ step: "Saving companies", times: 1, why: "write refused" }] }));
});
