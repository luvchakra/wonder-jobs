import { NextResponse } from "next/server";
import { requireSession } from "@/server/auth";
import { rateLimit } from "@/server/rateLimit";
import { recordServerAudit } from "@/server/audit";
import { MINIMUM_AGE, PRIVACY_NOTICE_VERSION } from "@/content/privacy";
import { listMember } from "@/server/network/network";
import { numberMember } from "@/server/network/founding";
import { suspensionOf } from "@/server/suspensions";
import { consentHistory, isErased, noticeAccepted, noticeCounts, recordConsent, toldOf } from "@/server/privacy/records";
import { isSeenBody, parseConsentBody } from "@/server/privacy/consentBody";
import type { SuspendedNotice } from "@/domain/privacy/suspended";
import { routeFailed } from "@/server/platform/crash";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Privacy-notice acknowledgement (GDPR Art. 13, DPDP s.5–6). Every decision is a new row in
 * `consent_records`; nothing is ever overwritten. `current` is true only when the latest decision
 * is an acceptance of a version that still counts. `told` is false when the notice changed since: the page then says how, in a card. `suspended` says when and why, while the account is.
 */
export async function GET() {
  const session = await requireSession({ beforeNotice: true });
  if (session instanceof NextResponse) return session;
  try {
    const [history, stopped] = await Promise.all([consentHistory(session.tenantId), suspensionOf(session.tenantId, session.email)]);
    const latest = history.find((c) => c.purpose === "privacy_notice");
    return NextResponse.json({ noticeVersion: PRIVACY_NOTICE_VERSION, current: noticeCounts(latest), told: toldOf(history, PRIVACY_NOTICE_VERSION), latest: latest ?? null, history, ...(stopped ? { suspended: { since: stopped.at, reason: stopped.reason } satisfies SuspendedNotice } : {}) }, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    routeFailed("privacy consent read failed", e);
    // Fail closed: if we can't show a record of acceptance, the notice is shown again.
    return NextResponse.json({ noticeVersion: PRIVACY_NOTICE_VERSION, current: false, latest: null, history: [] });
  }
}

export async function POST(req: Request) {
  const session = await requireSession({ beforeNotice: true });
  if (session instanceof NextResponse) return session;
  const rl = rateLimit(`consent:${session.tenantId}`, { capacity: 10, refillPerSec: 0.1 });
  if (!rl.ok) return NextResponse.json({ error: "Too many requests" }, { status: 429, headers: { "retry-after": String(rl.retryAfterSec) } });
  const body: unknown = await req.json().catch(() => null);
  if (isSeenBody(body)) {
    try {
      if ((await isErased(session.tenantId)) || !(await noticeAccepted(session.tenantId))) return NextResponse.json({ error: "Accept the privacy notice first." }, { status: 409 });
      await recordConsent(session.tenantId, { purpose: "privacy_notice_seen", noticeVersion: PRIVACY_NOTICE_VERSION, granted: true });
      await listMember(session).catch((e) => routeFailed("network default profile failed", e));
      return NextResponse.json({ told: true });
    } catch (e) {
      routeFailed("privacy notice seen write failed", e);
      return NextResponse.json({ error: "Couldn't save that. Try again in a minute." }, { status: 503 });
    }
  }
  const age = parseConsentBody(body);
  if (!age) return NextResponse.json({ error: `Confirm you are ${MINIMUM_AGE} or older and accept the current privacy notice.` }, { status: 400 });
  try {
    // Another device's session can outlive a deleted account for up to an hour; accepting mustn't bring it back.
    if (await isErased(session.tenantId)) return NextResponse.json({ error: "This account was deleted." }, { status: 410 });
    await recordConsent(session.tenantId, { purpose: "age_confirmation", noticeVersion: PRIVACY_NOTICE_VERSION, granted: true });
    // 16 or 17: their own statement that a parent or guardian agrees, kept as its own record (owner, 2026-12-03).
    if (age === "guardian") await recordConsent(session.tenantId, { purpose: "guardian_consent", noticeVersion: PRIVACY_NOTICE_VERSION, granted: true });
    const rec = await recordConsent(session.tenantId, { purpose: "privacy_notice", noticeVersion: PRIVACY_NOTICE_VERSION, granted: true });
    await recordServerAudit(session.tenantId, { actionId: `notice:${PRIVACY_NOTICE_VERSION}`, actionType: "privacy_notice", event: "accepted" });
    // The notice says every member is on the Network with their basics; if this fails, opening Network does it.
    await listMember(session).catch((e) => routeFailed("network default profile failed", e));
    // Their place in the order members joined (Founding member); if this fails, opening You or their profile does it.
    await numberMember(session).catch((e) => routeFailed("member number failed", e));
    return NextResponse.json({ current: true, latest: rec });
  } catch (e) {
    routeFailed("privacy consent write failed", e);
    return NextResponse.json({ error: "Your acceptance couldn't be saved. Try again in a minute." }, { status: 503 });
  }
}
