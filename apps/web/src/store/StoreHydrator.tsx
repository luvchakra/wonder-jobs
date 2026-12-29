"use client";
import { useEffect, useLayoutEffect } from "react";
import { markHydrated, useHydration } from "./hydration";
import { useCareerStore } from "./career";
import { useJobsStore } from "./jobs";
import { useApplicationsStore } from "./applications";
import { useAutomationStore } from "./automation";
import { useAIStore } from "./ai";
import { useWorkflowStore } from "./workflow";
import { useUIStore } from "./ui";
import { useActionsStore } from "./actions";
import { useAuthStore } from "./auth";
import { onRemoteChange } from "./remoteStorage";
import { setScheduleOwner } from "@/services/scheduler";
import { getWorkflowService } from "@/services/workflow/service";
import { getClientMode } from "@/lib/mode";
import { setNotCounted } from "@/lib/notCounted";
import { getSupabaseBrowser } from "@/lib/auth/browser";
import { leaveIfSignedOut } from "@/lib/auth/signedOut";
import { WonderWorksAIProvider } from "@/services/ai/service";
import { PrivacyNoticeGate } from "@/components/privacy/PrivacyNoticeGate";
import { SchedulerRunner } from "@/components/automation/SchedulerRunner";
import { setJobsLakeCapability } from "@/services/jobs/jobsLakeMode";

const STORES = {
  "wj.career": useCareerStore,
  "wj.jobs": useJobsStore,
  "wj.applications": useApplicationsStore,
  "wj.automation": useAutomationStore,
  "wj.ai": useAIStore,
  "wj.workflow": useWorkflowStore,
  "wj.ui": useUIStore,
  "wj.actions": useActionsStore,
} as const;

let booting = false;

/** Non-critical boot work runs after the first paint. */
function afterPaint(fn: () => void) {
  if (typeof requestIdleCallback === "function") requestIdleCallback(fn, { timeout: 500 });
  else setTimeout(fn, 0);
}

/** Signed-in users: fill in the name from the account the first time, before onboarding asks for anything. */
async function bootstrapIdentity() {
  const sb = getSupabaseBrowser();
  if (!sb) return;
  const { data } = await sb.auth.getSession();
  const user = data.session?.user;
  if (!user) return;
  useAuthStore.getState().set({ email: user.email ?? null, userId: user.id });
  const career = useCareerStore.getState();
  if (!career.dna.name) {
    const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
    // Never the start of their email in its place: this name is shown to other members (Network), and an email isn't.
    const name = typeof meta.full_name === "string" ? meta.full_name.trim() : "";
    if (name) career.updateDNA({ name });
  }
}

function finishBoot() {
  const mode = getClientMode();
  useAuthStore.getState().set({ mode: mode.mode, userId: mode.mode === "user" ? mode.userId : null });
  if (typeof performance !== "undefined") performance.mark("wj:boot");
  useJobsStore.getState().loadInitial();
  markHydrated();
  afterPaint(() => {
    getWorkflowService().hydrate();
    void useAIStore.getState().refreshKeys();
    WonderWorksAIProvider.setRemote(mode.mode === "user" ? null : false);
    if (mode.mode === "user") {
      void bootstrapIdentity();
      void fetch("/api/jobs/sources", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d: { available?: Record<string, boolean>; scheduledRuns?: "server" | "browser"; jobsLake?: { search: boolean; streaming: boolean }; notCounted?: boolean } | null) => {
          if (d?.available) useJobsStore.getState().setSourceAvailability(d.available);
          if (d?.jobsLake) setJobsLakeCapability(d.jobsLake);
          if (d?.notCounted) setNotCounted(true);
          if (d?.scheduledRuns) setScheduleOwner(d.scheduledRuns);
        })
        .catch(() => {});
    }
  });
}

/**
 * Rehydrate every persisted store. With a local copy present this completes
 * synchronously (see remoteStorage), so calling it from a layout effect lets
 * the hydrated tree replace the SSR skeleton before the browser paints.
 */
export function bootStores() {
  if (booting) return;
  booting = true;
  const stores = Object.values(STORES);
  const results = stores.map((s) => s.persist.rehydrate());
  if (stores.every((s) => s.persist.hasHydrated())) finishBoot();
  else void Promise.all(results).then(finishBoot, finishBoot);
}

/** Rehydrates persisted stores on the client, then boots the workflow service. */
export function StoreHydrator({ children }: { children: React.ReactNode }) {
  const hydrated = useHydration((s) => s.hydrated);
  // Stale-while-revalidate: when the server has a newer copy of a store, re-read it in place. Listening before the stores
  // are read: the account's copy can be there already, and a change nobody heard would be saved over by the older one.
  useLayoutEffect(
    () =>
      onRemoteChange((name) => {
        const store = STORES[name as keyof typeof STORES];
        if (store) void store.persist.rehydrate();
      }),
    [],
  );
  useLayoutEffect(() => {
    if (!hydrated && !leaveIfSignedOut(null)) bootStores();
  }, [hydrated]);
  // Signed out meanwhile, here or in another tab: Back, or returning to this tab, asks for sign-in instead of showing it.
  useEffect(() => {
    const check = () => {
      if (document.visibilityState === "visible") leaveIfSignedOut(useAuthStore.getState().userId);
    };
    window.addEventListener("pageshow", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      window.removeEventListener("pageshow", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);
  // Back on the tab after a while: what the server added to the bell meanwhile (the morning's reminders, a
  // company's message) shows without a reload. At most every five minutes, and only for signed-in accounts.
  useEffect(() => {
    let last = Date.now();
    const onVisible = () => {
      if (document.visibilityState !== "visible" || getClientMode().mode !== "user" || Date.now() - last < 5 * 60_000) return;
      last = Date.now();
      void fetch("/api/inbox", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((inbox) => inbox && useCareerStore.getState().mergeInbox(inbox))
        .catch(() => {});
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, []);
  // Matches follow the candidate: any Career DNA change re-scores the catalog.
  useEffect(
    () =>
      useCareerStore.subscribe((s, prev) => {
        if (s.dna !== prev.dna) useJobsStore.getState().rescore();
      }),
    [],
  );
  return (
    <>
      {hydrated && <SchedulerRunner />}
      {children}
      {/* Here, not in the app's shell, so onboarding and the first module pick ask too: the server refuses until it's accepted. */}
      <PrivacyNoticeGate />
    </>
  );
}
