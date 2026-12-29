/**
 * Whether the sidebar shows the Feedback / complaints button (owner, 2026-12-26: the feedback option prominent, "with an off
 * switch"). Kept under the platform tenant like the look (server/platform/ui.ts); only platform admins write it, and it
 * holds no one's data. Off takes the button away; Feedback / complaints stays in the avatar menu, its only place on a phone (owner, 2026-12-29).
 */
import { PLATFORM_TENANT } from "@/server/billing/plansConfig";
import { stateStore } from "@/server/state";

const KEY = "wj.feedbackbutton";

/** On until an admin turns it off, and when the choice can't be read. */
export async function feedbackButtonOn(): Promise<boolean> {
  try {
    const doc = await stateStore.get(PLATFORM_TENANT, KEY);
    return (doc?.state as { on?: unknown } | undefined)?.on !== false;
  } catch (e) {
    console.error(`[feedback] button setting unreadable, showing it: ${e instanceof Error ? e.message : "unknown"}`);
    return true;
  }
}

export async function setFeedbackButton(on: boolean, actor: string): Promise<boolean> {
  await stateStore.put(PLATFORM_TENANT, KEY, { on, updatedAt: new Date().toISOString(), updatedBy: actor });
  await (await import("@/server/jobslake/core")).audit(actor, "feedback.button", undefined, { on });
  return on;
}
