import { after } from "next/server";
import { AI_FEATURES, type AiLimitAlert } from "@/domain/ai/budget";
import { crashAlertsOn } from "@/server/platform/crash";

const usd = (n: number) => `$${n.toFixed(2)}`;

/** The email for one allowance that ran out (owner, 2026-12-25: "send an alert to admin"). */
export function limitMail(a: AiLimitAlert) {
  const whose = a.allowance === "shared" ? "WonderWorks AI" : AI_FEATURES[a.allowance].label;
  return {
    id: "ai-limit" as const,
    subject: `${whose} reached its ${usd(a.limitUsd)} monthly limit`,
    head: `${whose} reached its monthly limit`,
    facts: [
      ["Spent", `${usd(a.spentMicros / 1e6)} of ${usd(a.limitUsd)} this month`],
      ["Now", a.allowance === "shared" ? "A request that could pass the limit is done without AI." : `Without AI: ${AI_FEATURES[a.allowance].without}.`],
      ["Until", "The 1st of next month (India time), or until you raise the limit."],
    ] as [string, string][],
    link: { path: "/platform/jobs-lake/ask-wonder", label: "See AI usage" },
    reason: "It is sent once a month for each limit, and again if you change the limit and that one is reached.",
  };
}

/** Emails the admins once the answer has gone, so nobody waits for it. Only the live site does. */
export function alertAdmins(a: AiLimitAlert): void {
  if (!crashAlertsOn()) return;
  const send = async () => {
    const { mailTeam } = await import("@/server/platform/teamMail");
    // Tried twice: it is marked as sent already, so there is no later request to try it again.
    for (let i = 0; i < 2; i++) if ((await mailTeam(limitMail(a)).catch(() => "failed")) !== "failed") return;
    console.error("[ai-budget] couldn't email the admins that the limit was reached");
  };
  try {
    after(send);
  } catch {
    void send(); // outside a request
  }
}
