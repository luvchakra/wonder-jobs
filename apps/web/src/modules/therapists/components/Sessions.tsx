"use client";
import { useEffect, useState } from "react";
import type { Tone } from "@/components/common/Badge";
import { EmptyState, ErrorState, PageLoading } from "@/components/common/States";
import { call } from "@/wonderworks/api";
import { PageHeader } from "@/wonderworks/chrome/PageHeader";
import { StageCard, StageEmpty, StageList, StageTiles } from "@/wonderworks/pipeline/parts";
import { relativeTime } from "@/lib/format";
import { DECLINE_REASONS, requestLabel, sessionLabel, STAGE_OF, STATUS_LABEL, type MySession, type SessionStatus } from "../sessions";
import { therapistsManifest } from "../manifest";
import { useTherapistsStore } from "../store";
import { THERAPISTS_OUTSIDE } from "../outside";
import { listingHref } from "../manifest";
import type { TherapistListing } from "../domain";
import { useTracked } from "@/wonderworks/pipeline/tracked";
import { UrgentHelp } from "./UrgentHelp";

export const itemHref = (id: string) => `/app/m/therapists/pipeline/${encodeURIComponent(id)}`;
export const TONE: Record<SessionStatus, Tone> = { requested: "info", confirmed: "brand", held: "success", declined: "neutral", cancelled: "neutral" };

/** One line for where a session stands. */
export function lineOf(r: Pick<MySession, "status" | "request" | "deal">): string {
  if (r.deal.session) return sessionLabel(r.deal.session);
  if (r.status === "requested") return `Waiting for a time · you asked for ${requestLabel(r.request)}`;
  if (r.status === "declined" && r.deal.reason) return DECLINE_REASONS[r.deal.reason];
  return requestLabel(r.request);
}

/** The client's sessions, fetched once on open (nothing else runs). Also brings each listing's "requested" mark up to date. */
export function useMySessions() {
  const [list, setList] = useState<MySession[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = () =>
    call<{ sessions: MySession[] }>("/api/m/therapists/sessions")
      .then((r) => {
        setList(r.sessions);
        const st = useTherapistsStore.getState();
        const seen = new Set<string>();
        for (const q of r.sessions) {
          const id = `ws_${q.listingId}`;
          if (seen.has(id)) continue;
          seen.add(id);
          if (st.responses[id]?.status !== q.status) st.setResponse(id, STAGE_OF[q.status], { status: q.status });
        }
      })
      .catch((e: Error) => setError(e.message));
  useEffect(() => {
    void load();
  }, []);
  return { list, error, reload: () => (setError(null), void load()) };
}

/**
 * Sessions, Therapists' Pipeline tab: Requested · Upcoming · Held / Closed as tiles with counts, from the client's
 * own requests on the server. Declined and Cancelled end under Held / Closed with their own badge.
 */
export function TherapistsSessions() {
  const stages = therapistsManifest.pipeline.stages;
  const { list, error, reload } = useMySessions();
  const [tab, setTab] = useState<string | null>(null);
  // Practices outside WonderWorks the client is tracking themselves (wonderworks/listing/progress.ts).
  const tracked = useTracked<TherapistListing>(useTherapistsStore, THERAPISTS_OUTSIDE, (_id, l) => l.origin === "outside");

  if (error) return <ErrorState title="Couldn't load your sessions" body={error} actions={[{ label: "Try again", onClick: reload }]} />;
  if (!list) return <PageLoading rows={3} />;

  const count = (stage: string) => list.filter((r) => STAGE_OF[r.status] === stage).length + tracked.filter((t) => t.stage === stage).length;
  const current = tab ?? stages.find((s) => count(s.id))?.id ?? stages[0].id;
  const label = stages.find((s) => s.id === current)!.label;
  const shown = list.filter((r) => STAGE_OF[r.status] === current);
  const shownTracked = tracked.filter((t) => t.stage === current);

  return (
    <div>
      <PageHeader title={therapistsManifest.pipeline.label} />
      <UrgentHelp className="mb-4" />
      {list.length === 0 && tracked.length === 0 ? (
        <EmptyState title="No sessions yet" body="Request a session from a practitioner on WonderWorks, or keep track of one you contacted on their own page: it shows here." action={{ label: "Find a practitioner", href: "/app/m/therapists" }} />
      ) : (
        <section aria-label="Sessions">
          <StageTiles label="Sessions by stage" stages={stages.map((s) => ({ id: s.id, label: s.label, count: count(s.id) }))} current={current} onPick={setTab} />
          {shown.length === 0 && shownTracked.length === 0 ? (
            <StageEmpty label={label} />
          ) : (
            <StageList label={label}>
              {shown.map((r) => (
                <li key={r.id}>
                  <StageCard href={itemHref(r.id)} logo={{ name: r.practitioner }} company={r.practitioner} title={r.title} line={lineOf(r)} tags={[]} badge={{ label: STATUS_LABEL[r.status], tone: TONE[r.status] }} when={relativeTime(r.updatedAt)} />
                </li>
              ))}
              {shownTracked.map((t) => (
                <li key={t.id}>
                  <StageCard href={listingHref(t.id)} logo={{ name: t.item.company }} company={t.item.company} title={t.item.title} line={t.line} tags={["Outside WonderWorks"]} badge={{ label: t.label, tone: "neutral" }} when={relativeTime(t.ref.at)} />
                </li>
              ))}
            </StageList>
          )}
        </section>
      )}
    </div>
  );
}
