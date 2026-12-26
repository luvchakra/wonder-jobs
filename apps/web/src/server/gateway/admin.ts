import { gatewayAdminToken } from "./secrets";
import { CATALOGUE, catalogueEntries, type CatalogueEntry } from "./catalogue";
import { hostedGateway } from "./index";
import { syncCatalogueDefinitions } from "./catalogueSync";

/** The gateway activates a source only after a passing test or delivery within a day (handler.mjs). */
const freshTest = (t: unknown, now: number) => {
  const { ok, at } = (t ?? {}) as { ok?: boolean; at?: string };
  return ok === true && now - Date.parse(at ?? "") < 86_400_000;
};

/** One source as the admin page shows it: what it is, how it is doing, how far a crawl has got. Never a secret. */
export interface GatewaySourceRow {
  id: string;
  name: string;
  kind: string;
  modules: string[];
  host: string;
  /** The URL's path, to tell apart sources of one site that share a name (Houzz's one per trade). */
  path?: string;
  enabled: boolean;
  /** Its permission evidence says its terms are still to be confirmed by the owner. */
  termsPending: boolean;
  /** The countries it covers (two-letter codes, "global" or "remote"), as its definition states. */
  geography: string[];
  listings: number;
  lastSuccessAt: string | null;
  lastError: string | null;
  nextRunAt: string | null;
  intervalMinutes: number;
  lastTest: { at: string; ok: boolean; discovered: number; valid: number } | null;
  /** Paused, delivered by a GitHub collection, and with no good delivery in the last day: it can't be activated until the next one. */
  awaitsDelivery?: boolean;
  crawl: { pagesPerRun: number; progress: string | null; lastRead: number | null; lastFailed: number | null } | null;
}
export interface GatewayRunRow { at: string; sourceId: string; source: string; trigger: string; ok: boolean; discovered?: number; valid?: number; kept?: number; ms?: number; read?: number; failed?: number; code?: string; /** What went wrong, as the gateway said it. */ detail?: string }
export interface GatewayOverview {
  configured: boolean;
  sources: GatewaySourceRow[];
  runs: GatewayRunRow[];
  byModule: { module: string; listings: number }[];
  last24h: { runs: number; ok: number; failed: number; collected: number };
  usageToday: { route: string; module: string; calls: number; results: number }[];
  /** The reviewed source files shipped with the gateway, and whether each is added. */
  catalogue: CatalogueEntry[];
}

type Rec = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" ? v : null);
const numOr = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? v : d);

/** The hosted gateway's state for platform admins (the route checks the admin first). */
export async function gatewayOverview(now = Date.now()): Promise<GatewayOverview> {
  const hosted = hostedGateway();
  if (!hosted) return { configured: false, sources: [], runs: [], byModule: [], last24h: { runs: 0, ok: 0, failed: 0, collected: 0 }, usageToday: [], catalogue: [] };
  const sources0 = await hosted.store.read((s) => (s.sources as Rec[]).map((x) => ({ sourceId: String(x.id), modules: ((x.modules as string[]) ?? []) })));
  const { bySource, byModule } = await hosted.store.listings.counts(sources0);
  return hosted.store.read((s) => {
    const counts = new Map(Object.entries(bySource));
    const perModule = new Map(Object.entries(byModule));
    const names = new Map((s.sources as Rec[]).map((x) => [String(x.id), String(x.attribution ?? x.id)]));
    const sources: GatewaySourceRow[] = (s.sources as Rec[]).map((x) => {
      const crawlish = x.kind === "crawl" || typeof x.nextPath === "string";
      const lastCrawl = (x.lastCrawl ?? null) as Rec | null;
      const cursor = x.crawlCursor;
      return {
        id: String(x.id),
        name: String(x.attribution ?? x.id),
        kind: String(x.kind),
        modules: (x.modules as string[]) ?? [],
        host: (() => { try { return new URL(String(x.url)).hostname; } catch { return ""; } })(),
        path: (() => { try { return new URL(String(x.url)).pathname; } catch { return ""; } })(),
        enabled: x.enabled === true,
        termsPending: /terms pending/i.test(String(x.permissionEvidence ?? "")),
        geography: Array.isArray(x.geography) ? (x.geography as string[]) : [],
        listings: counts.get(String(x.id)) ?? 0,
        lastSuccessAt: str(x.lastSuccessAt),
        lastError: str(x.lastError),
        nextRunAt: str(x.nextRunAt),
        intervalMinutes: numOr(x.minIntervalMinutes, 0),
        lastTest: (x.lastTest as GatewaySourceRow["lastTest"]) ?? null,
        awaitsDelivery: x.enabled !== true && x.externalCollection === true && !freshTest(x.lastTest, now),
        crawl: crawlish
          ? {
              pagesPerRun: numOr(x.maxPagesPerRun, 0),
              progress: typeof cursor === "number" ? (lastCrawl?.pages ? `page ${cursor} of ${String(lastCrawl.pages)}` : `page ${cursor}`) : typeof cursor === "string" && cursor ? "part-way (carries on next run)" : lastCrawl ? "from the start next run" : null,
              lastRead: lastCrawl ? numOr(lastCrawl.read, 0) : null,
              lastFailed: lastCrawl ? numOr(lastCrawl.failed, 0) : null,
            }
          : null,
      };
    });
    const runs = ((s.runs ?? []) as Rec[]).slice(-100).reverse().map((r) => ({ ...(r as unknown as GatewayRunRow), source: names.get(String(r.sourceId)) ?? String(r.sourceId) }));
    const recent = ((s.runs ?? []) as Rec[]).filter((r) => Date.parse(String(r.at)) > now - 86_400_000 && r.trigger === "collect");
    const day = new Date(now).toISOString().slice(0, 10);
    return {
      configured: true,
      catalogue: catalogueEntries(new Set((s.sources as Rec[]).map((x) => String(x.url)))),
      sources,
      runs,
      byModule: [...perModule].map(([module, listings]) => ({ module, listings })).sort((a, b) => b.listings - a.listings),
      last24h: { runs: recent.length, ok: recent.filter((r) => r.ok).length, failed: recent.filter((r) => !r.ok).length, collected: recent.reduce((n, r) => n + numOr(r.valid, 0), 0) },
      usageToday: (s.usage as Rec[]).filter((u) => u.day === day).map((u) => ({ route: String(u.route), module: String(u.module), calls: numOr(u.count, 0), results: numOr(u.results, 0) })),
    };
  });
}

/** Collects one source now (platform admin only, checked by the route). */
export async function collectGatewaySource(sourceId: string, budgetMs?: number) {
  const hosted = hostedGateway();
  if (!hosted) return { ok: false as const, code: "NOT_CONFIGURED" };
  try {
    const r = await hosted.gateway.collectOne(sourceId, false, budgetMs);
    return { ok: true as const, valid: r.valid, discovered: r.discovered };
  } catch (e) {
    return { ok: false as const, code: (e as { code?: string }).code ?? "SOURCE_UNAVAILABLE" };
  }
}

/** The gateway's own admin call, made in process with the deployment's admin token (never sent to a browser). */
export async function adminCall(path: string, body: unknown): Promise<{ status: number; body: Record<string, unknown> }> {
  const hosted = hostedGateway();
  const token = gatewayAdminToken();
  if (!hosted || !token) return { status: 503, body: { error: { code: "NOT_CONFIGURED", message: "The gateway is not configured on this deployment" } } };
  const r = await hosted.gateway.handle(new Request("https://gateway.internal" + path, { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify(body ?? {}) }));
  return { status: r.status, body: (await r.json()) as Record<string, unknown> };
}

export interface PartnerInput { name: string; website: string; module: string; permissionEvidence: string; consentVerified: boolean }

/**
 * Registers a partner who gave written permission for its list (it starts paused): the partner's name is shown as the
 * listings' source, its website is where they link from, and the permission is recorded with it.
 */
export function registerPartner(p: PartnerInput) {
  return adminCall("/v1/admin/sources", {
    url: p.website,
    kind: "upload",
    modules: [p.module],
    permission: "granted_in_writing",
    permissionEvidence: p.permissionEvidence,
    termsReviewed: true,
    redistributionAllowed: true,
    externalRedistributionAllowed: false,
    consentVerified: p.consentVerified,
    attribution: p.name,
    // An event's organiser can be the event itself; every other listing names who offers it.
    organizationOptional: p.module === "events",
  });
}

/** A partner's list, checked and (when good) replacing what it had. */
export function uploadPartnerList(sourceId: string, format: "csv" | "json", content: string) {
  return adminCall(`/v1/admin/sources/${encodeURIComponent(sourceId)}/upload`, { format, content });
}

/** Start or stop serving a source (activation needs a passing test or upload in the last day). */
export function setGatewaySource(sourceId: string, action: "activate" | "pause") {
  return adminCall(`/v1/admin/sources/${encodeURIComponent(sourceId)}/${action}`, {});
}

/** Adds a reviewed source from the catalogue (paused, as `register.mjs` would). */
export function registerFromCatalogue(file: string) {
  const def = CATALOGUE[file];
  if (!def) return Promise.resolve({ status: 404, body: { error: { code: "NOT_FOUND", message: "No such source in the catalogue" } } as Record<string, unknown> });
  return adminCall("/v1/admin/sources", def);
}

/** Tests a source now (a dry fetch through the gateway's own checks); activation needs a passing test. */
/** A source's test; `budgetMs` (5–45 s) caps a crawl's time, so a step fits inside one serverless call. */
export function testGatewaySource(sourceId: string, budgetMs?: number) {
  return adminCall(`/v1/admin/sources/${encodeURIComponent(sourceId)}/test`, budgetMs ? { budgetMs } : {});
}

/**
 * Records collected outside the app (the weekly GitHub job for OpenStreetMap, osm-collect.yml), delivered to every
 * registered source read from `url`: mapped and checked as the source's own fetch would be, then they replace its
 * listings and count as its test. Returns each source's result.
 */
export async function ingestByUrl(url: string, items: unknown[], batch: { merge?: boolean; observedAt?: string } = {}): Promise<{ sourceId: string; status: number; body: Record<string, unknown> }[]> {
  const hosted = hostedGateway();
  if (!hosted) return [];
  // The delivery is read with the reviewed definition's current bindings (a source newly bound to a prospect dataset).
  await syncCatalogueDefinitions().catch(() => undefined);
  const ids = await hosted.store.read((s) => s.sources.filter((x) => x.url === url && x.kind === "json_api").map((x) => x.id as string));
  const out = [];
  for (const id of ids) out.push({ sourceId: id, ...(await adminCall(`/v1/admin/sources/${encodeURIComponent(id)}/ingest`, { items, ...(batch.merge !== undefined ? { merge: batch.merge } : {}), ...(batch.observedAt ? { observedAt: batch.observedAt } : {}) })) });
  return out;
}

/** The modules a gateway source feeds ([] for an unknown source or no gateway). */
export async function gatewaySourceModules(sourceId: string): Promise<string[]> {
  const hosted = hostedGateway();
  if (!hosted) return [];
  return hosted.store.read((s) => ((s.sources as { id: string; modules?: string[] }[]).find((x) => x.id === sourceId)?.modules ?? []).slice());
}

/** The prospect datasets a gateway source read from `url` feeds ([] when none does, or no gateway). */
export async function gatewayUrlDatasets(url: string): Promise<string[]> {
  const hosted = hostedGateway();
  if (!hosted) return [];
  return hosted.store.read((s) => [...new Set((s.sources as { url: string; datasets?: string[] }[]).filter((x) => x.url === url).flatMap((x) => x.datasets ?? []))]);
}
