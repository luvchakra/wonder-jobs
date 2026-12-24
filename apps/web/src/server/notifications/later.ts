import { after } from "next/server";
import { deliver, type Notice, type NudgeOptions } from "./deliver";

export interface Telling {
  tenantId: string;
  notice: Notice;
  opts?: NudgeOptions;
}

/**
 * Tells people once the answer has gone out, so whoever pressed the button never waits on someone else's push or email
 * (an email can take seconds). One at a time: a whole event's attendees never open that many connections to the mailbox.
 * Outside a request (tests, a script) it happens at once. Never throws: what happened stands whether or not a channel did.
 */
export async function tellLater(...people: Telling[]): Promise<void> {
  const run = async () => {
    for (const p of people) await deliver(p.tenantId, p.notice, p.opts).catch(() => undefined);
  };
  try {
    after(run);
  } catch {
    await run();
  }
}
