/**
 * Where a source that reads the data gateway is with its listings (owner, 2026-12-25: "show proper message instead of
 * failing", "ask user to wait, tell them alert will be sent once done"). A test of one that hasn't been loaded yet isn't
 * a failure; one whose collection failed, or that was collected and still shows nothing, is.
 */
import { DIRECTORIES as THERAPIST_DIRECTORIES } from "@/modules/therapists/directories";
import { OPENSTREETMAP_THERAPISTS } from "@/server/therapists/sources";
import { DIRECTORIES as SERVICE_DIRECTORIES, HOUZZ, HOUZZ_GATEWAY_NAME, OPENSTREETMAP, WEDMEGOOD, WEDMEGOOD_GATEWAY_NAME } from "@/server/services/sources";
import { COF_OUTSIDE, POST_SOURCES, STARTUP_SOURCES } from "@/server/cofounders/outside";
import { gatewayOverview, type GatewayOverview } from "@/server/gateway/admin";
import { readSetupJob, type SetupJob } from "@/server/gateway/setupJob";
import { OSM_GATEWAY_NAME } from "@/wonderworks/find/osm";
import type { ModuleId } from "@/wonderworks/manifest";
import { gatewayModuleForSource } from "./gatewaySources";
import type { SourceRecord } from "./types";

/** What a gateway-fed source reads: its module's gateway sources whose name (their `attribution`) matches. */
export interface GatewayFeed {
  module: ModuleId;
  match: (attribution: string) => boolean;
}

const named = (module: ModuleId, name: string): GatewayFeed => ({ module, match: (a) => a === name });

// Built on first use: the source modules it reads import this one through the registry.
let built: Record<string, GatewayFeed> | undefined;
const feeds = (): Record<string, GatewayFeed> => (built ??= {
  [OPENSTREETMAP_THERAPISTS]: named("therapists", OSM_GATEWAY_NAME),
  ...Object.fromEntries(THERAPIST_DIRECTORIES.map((d) => [d.sourceId, named("therapists", d.gatewayName)])),
  [OPENSTREETMAP]: named("services", OSM_GATEWAY_NAME),
  [HOUZZ]: named("services", HOUZZ_GATEWAY_NAME),
  [WEDMEGOOD]: named("services", WEDMEGOOD_GATEWAY_NAME),
  ...Object.fromEntries(SERVICE_DIRECTORIES.map((d): [string, GatewayFeed] => [d.id, d.family ? { module: "services", match: (a) => a.startsWith(d.gatewayName) } : named("services", d.gatewayName)])),
  [COF_OUTSIDE]: { module: "cofounders", match: (a) => POST_SOURCES.has(a) || STARTUP_SOURCES.has(a) },
});

/** The gateway sources a source reads; undefined for one that asks an outside site itself. */
export function gatewayFeed(src: Pick<SourceRecord, "id" | "builtin">): GatewayFeed | undefined {
  const bridged = gatewayModuleForSource(src.id);
  if (bridged) return { module: bridged, match: () => true };
  return src.builtin === true ? feeds()[src.id] : undefined;
}

export type LoadState =
  /** Its listings are on their way: nobody needs to do anything. */
  | { state: "loading"; /** They come with a bulk collection that runs every week or two, not within the hour. */ scheduled?: true }
  /** Nothing brings its listings in until an admin adds it or switches it on. */
  | { state: "not_started" }
  /** Every gateway source it reads failed its last collection or test. */
  | { state: "failed"; reason: string }
  /** Collected. If nothing shows, that is a real fault. */
  | { state: "loaded" };

/** Pure: a feed's state from the gateway's sources and the set-up job. */
export function loadStateOf(feed: GatewayFeed, overview: Pick<GatewayOverview, "sources" | "catalogue">, job: SetupJob | null): LoadState {
  const mine = overview.sources.filter((s) => s.modules.includes(feed.module) && feed.match(s.name));
  if (mine.some((s) => s.enabled && s.lastSuccessAt && !s.lastError)) return { state: "loaded" };
  // Queued or being added right now by an admin's import.
  if (job && !job.finishedAt) {
    const files = new Set(overview.catalogue.filter((c) => c.modules.includes(feed.module) && feed.match(c.name)).map((c) => c.file));
    const ids = new Set(mine.map((s) => s.id));
    const open = job.items.some((i) => (i.status === "pending" || i.status === "running") && (i.run.kind === "add" ? files.has(i.run.file) : ids.has(i.run.sourceId)));
    if (open) return { state: "loading" };
  }
  // Switched on and not collected yet, or waiting for its GitHub collection.
  if (mine.some((s) => s.enabled && !s.lastSuccessAt && !s.lastError)) return { state: "loading" };
  if (mine.some((s) => s.awaitsDelivery)) return { state: "loading", scheduled: true };
  const failed = mine.find((s) => s.lastError) ?? mine.find((s) => s.lastTest && !s.lastTest.ok);
  if (failed) return { state: "failed", reason: failed.lastError ?? "its last collection found nothing it could use" };
  return { state: "not_started" };
}

/** Where this source's listings are; null when it doesn't read the gateway, or the gateway can't say. */
export async function loadState(src: Pick<SourceRecord, "id" | "builtin">): Promise<LoadState | null> {
  const feed = gatewayFeed(src);
  if (!feed) return null;
  try {
    const overview = await gatewayOverview();
    if (!overview.configured) return null;
    return loadStateOf(feed, overview, await readSetupJob());
  } catch {
    // Unknown is not "please wait": the test then reports what it found.
    return null;
  }
}

/** The built-in source that shows what this gateway source collects, if one does. */
export function sourceIdForGateway(name: string, modules: string[]): string | undefined {
  return Object.entries(feeds()).find(([, f]) => modules.includes(f.module) && f.match(name))?.[0];
}

/** What the admin reads instead of "Test failed" while there is nothing to test yet; null for a real result. */
export function waitingText(s: LoadState | null): string | null {
  if (s?.state === "loading") return s.scheduled ? "Please wait: its listings come with a collection that runs every week or two, and the next one hasn't arrived yet." : "Please wait: its listings are still loading.";
  if (s?.state === "not_started") return "Nothing is loaded yet, because its collection isn't switched on. Press Import now on Sources → Import, then wait while its listings load.";
  return null;
}
