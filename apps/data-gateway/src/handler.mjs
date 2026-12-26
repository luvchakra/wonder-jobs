import { ApiError, MODULES, RateLimiter, normalizeAll, logRun, pushAudit, searchPlan, searchResponse, stateListings, requireAdmin, requireConsumer, issueKey, revokeKey, withoutHash, validateSource, recordUsage, checkScope } from "./core.mjs";
import { fetchRecords } from "./collect.mjs";
import { uploadListings } from "./upload.mjs";
import { OPENAPI } from "./openapi.mjs";
import { createProspects, prospectSettings, updateProspectSettings } from "./prospects.mjs";

const JSON_HEADERS = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" };
const MAX_BODY = 65536;

const reply = (status, body, extra = {}) => new Response(JSON.stringify(body), { status, headers: { ...JSON_HEADERS, ...extra } });

async function readBody(request, max = MAX_BODY) {
  const text = await request.text();
  if (text.length > max) throw new ApiError(413, "TOO_LARGE", "Request too large");
  try { return JSON.parse(text); } catch { throw new ApiError(400, "BAD_JSON", "Valid JSON body required"); }
}
function publicListing(x) {
  const { expiresAt, externalRedistributionAllowed, status, ...safe } = x;
  return { ...safe, source: { id: x.sourceId, name: x.sourceName, method: x.sourceMethod } };
}
/**
 * The one country a source covers, as a code: its geography when that names a single country, else its site's
 * country domain (teaching-vacancies.service.gov.uk → GB) for a short list of unambiguous ones. Null otherwise.
 */
const CC_TLD = { uk: "GB", in: "IN", fi: "FI", au: "AU", ca: "CA", nz: "NZ", sg: "SG", za: "ZA", de: "DE", fr: "FR", ie: "IE", nl: "NL", es: "ES", it: "IT", jp: "JP", ae: "AE" };
export function sourceCountry(source) {
  const geo = source?.geography ?? [];
  if (geo.length) return geo.length === 1 && /^[A-Z]{2}$/.test(geo[0]) && geo[0] !== "EU" ? geo[0] : null;
  try { return CC_TLD[new URL(source.url).hostname.split(".").pop()] ?? null; } catch { return null; }
}
const COUNTRY_ALIASES = { GB: ["uk", "u.k.", "england", "scotland", "wales", "northern ireland", "great britain"], US: ["usa", "u.s.a.", "u.s.", "us"], AE: ["uae"] };
/** The place with its country after it (owner, 2026-11-02: "ensure the country is mentioned in the card and the details page"), unless it already names it. */
export function withCountry(location, code) {
  if (!code) return location;
  let name;
  try { name = new Intl.DisplayNames(["en"], { type: "region" }).of(code); } catch { return location; }
  if (!name) return location;
  const loc = String(location ?? "").trim();
  if (!loc) return name;
  const low = loc.toLowerCase();
  const names = [name.toLowerCase(), ...(COUNTRY_ALIASES[code] ?? [])];
  if (names.some((n) => new RegExp(`(^|[\\s,(])${n.replace(/[.]/g, "\\.")}($|[\\s,)])`).test(low))) return loc;
  return `${loc}, ${name}`;
}
function workslakeItem(x, country = null) {
  // An event (its dates in attributes, often no organiser) goes as kind "event"; WorksLake keeps the attributes as given.
  const event = x.module === "events" || (x.attributes && "startDate" in x.attributes);
  return { id: x.id, title: x.title, employer: x.organization, location: withCountry(x.location, country), description: x.description, postedAt: x.publishedAt, applyUrl: x.canonicalUrl, remote: x.remote, sourceId: x.sourceId, kind: event ? "event" : "job", attributes: x.attributes ?? {}, employerDomain: x.organizationDomain ?? "" };
}
function sourcePublic(s) {
  return { id: s.id, attribution: s.attribution, kind: s.kind, modules: s.modules, enabled: s.enabled, lastSuccessAt: s.lastSuccessAt, lastError: s.lastError };
}

/**
 * The gateway's whole API as one function from a web `Request` to a `Response`, so the standalone Node service and the
 * Next app serve the very same code. `store` has read(fn), change(fn), lazy(fn) and flush(); `env` is the settings
 * (GATEWAY_ADMIN_TOKEN, GATEWAY_CURSOR_SECRET, GATEWAY_ALLOW_EXTERNAL_CONSUMERS, GATEWAY_RATE_LIMIT_PER_MINUTE,
 * GATEWAY_COLLECTORS_ENABLED); `storage` names where state lives, for /v1/health; `prospectHooks` are what the host
 * adds to the prospect routes (its company directory; tests pass a site reader).
 */
export function createGateway({ store, env = {}, storage = "local_durable_file", limiter, prospectHooks = {} }) {
  const adminToken = env.GATEWAY_ADMIN_TOKEN;
  const cursorSecret = env.GATEWAY_CURSOR_SECRET;
  if (!adminToken || adminToken.length < 32 || !cursorSecret || cursorSecret.length < 32 || adminToken === cursorSecret) throw Error("Set GATEWAY_ADMIN_TOKEN and GATEWAY_CURSOR_SECRET to separate 32+ character random secrets");
  const perMinute = Number.isInteger(Number(env.GATEWAY_RATE_LIMIT_PER_MINUTE)) && Number(env.GATEWAY_RATE_LIMIT_PER_MINUTE) > 0 ? Number(env.GATEWAY_RATE_LIMIT_PER_MINUTE) : 120;
  const rate = limiter ?? new RateLimiter(perMinute);
  // Outside consumers (WJ-815): an administrator's setting, off until turned on. A deployment that set the old
  // variable keeps what it had.
  const allowExternal = (s) => env.GATEWAY_ALLOW_EXTERNAL_CONSUMERS === "1" || prospectSettings(s).allowExternalConsumers;
  const activeCrawls = new Set();
  // Where listings live: the store's own table when it has one, else the state document.
  const listings = store.listings ?? stateListings(store);
  const prospects = createProspects({ store, listings, cursorSecret, reply, readBody, hooks: prospectHooks });

  async function collectOne(sourceId, testOnly = false, budgetMs = undefined) {
    if (activeCrawls.has(sourceId)) throw new ApiError(409, "CRAWL_IN_PROGRESS", "Collection already running");
    activeCrawls.add(sourceId);
    const startedAt = Date.now();
    try {
      const source = await store.read((s) => s.sources.find((src) => src.id === sourceId));
      if (!source) throw new ApiError(404, "NOT_FOUND", "Unknown source");
      if (source.kind === "upload") throw new ApiError(409, "UPLOAD_SOURCE", "This source is filled by uploading the partner's file");
      // Collected outside the app (the weekly GitHub job, osm-collect.yml): its test is the last delivery, and the app
      // never fetches it itself (OpenStreetMap queries outlast a serverless call; 2026-11-02).
      if (source.externalCollection) {
        if (!testOnly) return { ok: true, skipped: true, code: "EXTERNAL_COLLECTION" };
        if (!source.lastTest) throw new ApiError(409, "EXTERNAL_COLLECTION", "Added. A GitHub collection delivers its records, and none have arrived yet: after the next delivery it can go live");
        return { ok: source.lastTest.ok, discovered: source.lastTest.discovered, valid: source.lastTest.valid };
      }
      if (!testOnly && !source.enabled) throw new ApiError(409, "SOURCE_PAUSED", "Source is not active");
      // A scheduled pass gives each source only the time it has left, so one long crawl can't outlast the serverless call.
      const report = await fetchRecords(source, budgetMs ? { budgetMs } : {});
      const ok = report.discovered > 0 && report.valid / report.discovered >= .9;
      const ms = Date.now() - startedAt;
      const progress = report.crawl ? { read: report.crawl.read, failed: report.crawl.failed, pages: report.crawl.pages } : {};
      if (testOnly) {
        await store.change((s) => {
          const src = s.sources.find((x) => x.id === sourceId);
          src.lastTest = { at: new Date().toISOString(), ok, discovered: report.discovered, valid: report.valid };
          pushAudit(s, { at: new Date().toISOString(), action: "source.tested", target: sourceId, ok });
          logRun(s, { at: new Date().toISOString(), sourceId, trigger: "test", ok, discovered: report.discovered, valid: report.valid, ms, ...progress });
        });
        return { ok, discovered: report.discovered, valid: report.valid, ...(report.crawl ? { crawl: report.crawl } : {}) };
      }
      if (!ok) throw new ApiError(422, "INVALID_SOURCE", "Source quality below 90% or no records found");
      const now = new Date().toISOString();
      const still = await store.read((s) => s.sources.find((x) => x.id === sourceId)?.enabled);
      if (!still) throw new ApiError(409, "SOURCE_PAUSED", "Source was paused during collection");
      // Only this source's listings change. A feed replaces what it had; a crawl or paged feed reads part of a source per
      // run, so it adds to (and refreshes) what earlier runs found. Expired ones go.
      const kept = await listings.replace(sourceId, report.results, !!report.merge).catch((e) => { throw new ApiError(500, "SAVE_FAILED", e?.message || "The listings couldn't be saved"); });
      await store.change((s) => {
        const src = s.sources.find((x) => x.id === sourceId);
        if (!src) return;
        if (report.crawl) { src.crawlCursor = report.crawl.cursor; if (report.crawl.watermark) src.crawlWatermark = report.crawl.watermark; src.lastCrawl = { at: now, pages: report.crawl.pages, read: report.crawl.read, failed: report.crawl.failed }; }
        src.lastSuccessAt = now;
        src.lastError = null;
        src.nextRunAt = new Date(Date.now() + src.minIntervalMinutes * 60000).toISOString();
        pushAudit(s, { at: now, action: "source.collected", target: sourceId, valid: report.valid });
        logRun(s, { at: now, sourceId, trigger: "collect", ok: true, discovered: report.discovered, valid: report.valid, kept, ms, ...progress });
      });
      return { ok: true, discovered: report.discovered, valid: report.valid, ...(report.crawl ? { crawl: report.crawl } : {}) };
    } catch (e) {
      if (e.code !== "SOURCE_PAUSED" && e.code !== "NOT_FOUND") await store.change((s) => {
        const src = s.sources.find((x) => x.id === sourceId);
        if (src && !testOnly) { src.lastError = e.code || "SOURCE_UNAVAILABLE"; src.nextRunAt = new Date(Date.now() + Math.max(15, src.minIntervalMinutes) * 60000).toISOString(); }
        logRun(s, { at: new Date().toISOString(), sourceId, trigger: testOnly ? "test" : "collect", ok: false, code: e.code || "SOURCE_UNAVAILABLE", ...(e.message ? { detail: String(e.message).slice(0, 200) } : {}), ms: Date.now() - startedAt });
      }).catch(() => undefined);
      throw e;
    } finally { activeCrawls.delete(sourceId); }
  }

  /** How many sources a long run collects at once (on different sites). */
  const PARALLEL = 4;

  /** Collects every active source that is due. Returns what happened to each, never a secret or a payload. */
  /** `onProgress` (optional, never awaited by the crawl's own pace): `{ type: "due", ids }` once, then `start` and `done` per source. */
  async function collectDue(budgetMs = 35000, skipModules = [], floorMinutes = 0, onProgress = null) {
    const tell = (e) => { try { onProgress?.(e); } catch { /* progress never fails a collection */ } };
    // A source feeding only paused modules (Data → Import) waits; one that also feeds a live module runs.
    const paused = new Set(skipModules);
    // `floorMinutes`: the scheduled run collects no source more often than this, whatever its own interval (a plan's budget).
    const rested = (x) => !floorMinutes || !x.lastSuccessAt || Date.now() - Date.parse(x.lastSuccessAt) >= floorMinutes * 60000;
    const due = await store.read((s) => s.sources.filter((x) => x.enabled && x.kind !== "upload" && !x.externalCollection && (!x.nextRunAt || Date.parse(x.nextRunAt) < Date.now()) && rested(x) && !(paused.size && x.modules.every((m) => paused.has(m)))).map((x) => x.id));
    const outcomes = [];
    const started = Date.now();
    tell({ type: "due", ids: due });
    const push = (o) => { outcomes.push(o); tell({ type: "done", ...o }); };
    const one = async (sourceId) => {
      // One pass fits one serverless call: a source not started with at least 8 s left waits for the next pass (still
      // due), and the one that starts gets only the time that's left (a crawl's own 45 s cap otherwise).
      const left = budgetMs - (Date.now() - started);
      if (left < 8000) { push({ sourceId, ok: true, code: "DEFERRED" }); return; }
      tell({ type: "start", sourceId });
      try { const r = await collectOne(sourceId, false, left); push({ sourceId, ...r }); }
      catch (e) { push({ sourceId, ok: false, code: e.code || "SOURCE_UNAVAILABLE" }); }
    };
    // A long run (the GitHub Actions runner's minutes; 2026-11-07, crawl speed) collects up to PARALLEL sources at once,
    // never two on the same site, so each site still sees one request at a time at its own pace while the waits overlap.
    // A short (serverless) pass stays one at a time.
    const parallel = budgetMs > 60000 ? PARALLEL : 1;
    const hostOf = await store.read((s) => Object.fromEntries(s.sources.map((x) => { try { return [x.id, new URL(x.url).hostname.replace(/^www\./, "")]; } catch { return [x.id, x.id]; } })));
    const queue = [...due];
    const busy = new Set();
    const worker = async () => {
      for (;;) {
        const i = queue.findIndex((id) => !busy.has(hostOf[id] ?? id));
        if (i < 0) { if (!queue.length) return; await new Promise((r) => setTimeout(r, 250)); continue; }
        const [sourceId] = queue.splice(i, 1);
        const host = hostOf[sourceId] ?? sourceId;
        busy.add(host);
        try { await one(sourceId); } finally { busy.delete(host); }
      }
    };
    await Promise.all(Array.from({ length: Math.min(parallel, Math.max(1, due.length)) }, worker));
    return outcomes;
  }

  async function handle(request) {
    try {
      const url = new URL(request.url);
      const method = request.method;
      const p = url.pathname.split("/").filter(Boolean);
      if (method === "GET" && url.pathname === "/v1/health") return reply(200, { ok: true, storage, workersEnabled: env.GATEWAY_COLLECTORS_ENABLED === "1" });
      if (method === "GET" && url.pathname === "/v1/openapi.json") return reply(200, OPENAPI);
      if (p[0] !== "v1") throw new ApiError(404, "NOT_FOUND", "No such route");
      const auth = request.headers.get("authorization");
      if (p[1] === "admin") {
        requireAdmin(auth, adminToken);
        const is = (...parts) => parts.every((part, i) => p[i + 2] === part) && p.length === parts.length + 2;
        if (method === "GET" && is("keys")) return reply(200, { keys: await store.read((s) => s.keys.map(withoutHash)) });
        if (method === "GET" && is("consumers")) return reply(200, { consumers: await store.read((s) => s.consumers) });
        if (method === "POST" && is("keys")) {
          const input = await readBody(request);
          return reply(201, await store.change((s) => issueKey(s, input, allowExternal(s))));
        }
        if (method === "POST" && p[2] === "keys" && p.length === 5 && p[4] === "revoke") return reply(200, await store.change((s) => revokeKey(s, p[3])));
        if (method === "POST" && p[2] === "keys" && p.length === 5 && p[4] === "rotate") return reply(201, await store.change((s) => {
          const old = s.keys.find((x) => x.id === p[3] && !x.revokedAt);
          if (!old) throw new ApiError(404, "NOT_FOUND", "Active key not found");
          const issued = issueKey(s, { consumerId: old.consumerId, scopes: old.scopes, expiresAt: old.expiresAt }, allowExternal(s));
          revokeKey(s, old.id);
          return issued;
        }));
        if (method === "GET" && is("settings")) return reply(200, { settings: await store.read((s) => ({ ...prospectSettings(s), allowExternalConsumers: allowExternal(s) })) });
        if (method === "POST" && is("settings")) {
          const patch = await readBody(request);
          return reply(200, { settings: await store.change((s) => {
            const fields = updateProspectSettings(s, patch);
            pushAudit(s, { at: new Date().toISOString(), action: "settings.updated", fields });
            return { ...prospectSettings(s), allowExternalConsumers: allowExternal(s) };
          }) });
        }
        if (method === "GET" && is("sources")) return reply(200, { sources: await store.read((s) => s.sources) });
        if (method === "POST" && is("sources")) {
          const created = validateSource(await readBody(request));
          await store.change((s) => { s.sources.push(created); pushAudit(s, { at: new Date().toISOString(), action: "source.created", target: created.id }); });
          return reply(201, created);
        }
        if (method === "POST" && p[2] === "sources" && p.length === 5) {
          const id = p[3], action = p[4];
          if (action === "test" || action === "refresh") {
            // An optional time limit (5–45 s): the app's import job runs each step inside a 60 s serverless call, and a
            // full 45 s crawl test followed by a 45 s first collection was cut off there.
            const body = await readBody(request).catch(() => null);
            const asked = Number(body?.budgetMs);
            const budgetMs = Number.isFinite(asked) && asked > 0 ? Math.min(45000, Math.max(5000, asked)) : undefined;
            return reply(200, await collectOne(id, action === "test", budgetMs));
          }
          if (action === "upload") {
            // A partner's list, uploaded by an admin: checked like any source's records, then it replaces the partner's
            // listings. The check counts as the source's test (so it can be activated after a good upload).
            const { format, content } = await readBody(request, 2_200_000) ?? {};
            const source = await store.read((s) => s.sources.find((x) => x.id === id));
            if (!source) throw new ApiError(404, "NOT_FOUND", "Unknown source");
            if (source.kind !== "upload") throw new ApiError(409, "NOT_AN_UPLOAD_SOURCE", "Only a partner upload source takes a file");
            const startedAt = Date.now();
            const report = uploadListings(source, format, content);
            const ok = report.discovered > 0 && report.valid / report.discovered >= .9;
            // A failed upload changes nothing the partner already has; only a good one replaces it.
            const kept = ok ? await listings.replace(id, report.results, false) : null;
            const at = new Date().toISOString();
            await store.change((s) => {
              const src = s.sources.find((x) => x.id === id);
              if (!src) return;
              src.lastTest = { at, ok, discovered: report.discovered, valid: report.valid };
              if (ok) src.lastSuccessAt = at;
              src.lastError = ok ? null : "UPLOAD_QUALITY";
              pushAudit(s, { at, action: "source.uploaded", target: id, rows: report.rows, valid: report.valid });
              logRun(s, { at, sourceId: id, trigger: "upload", ok, discovered: report.discovered, valid: report.valid, kept, ms: Date.now() - startedAt });
            });
            return reply(200, { ok, rows: report.rows, valid: report.valid, discovered: report.discovered, repeats: report.repeats, kept, columns: report.columns, problems: report.problems });
          }
          if (action === "ingest") {
            // Records collected outside the app (the weekly GitHub job), checked and mapped like the source's own
            // fetch, then they replace its listings. Counts as the source's test, as a partner upload does.
            // A bulk collection (WJ-817, Overture Maps) arrives in batches: every batch carries the run's start as
            // `observedAt`, the ones before the last say `merge: true` (add to what the source holds), and the last
            // one replaces: whatever this run did not bring goes.
            const { items, merge, observedAt } = await readBody(request, 4_000_000) ?? {};
            const source = await store.read((s) => s.sources.find((x) => x.id === id));
            if (!source) throw new ApiError(404, "NOT_FOUND", "Unknown source");
            if (source.kind !== "json_api") throw new ApiError(409, "NOT_INGESTIBLE", "Only a JSON source takes delivered records");
            if (!Array.isArray(items) || items.length > 10000) throw new ApiError(400, "INVALID_REQUEST", "items: an array of up to 10,000 records");
            const startedAt = Date.now();
            if (merge !== undefined && typeof merge !== "boolean") throw new ApiError(400, "INVALID_REQUEST", "merge must be true or false");
            const given = observedAt === undefined ? null : Date.parse(String(observedAt));
            if (given !== null && (!Number.isFinite(given) || given > startedAt + 300_000 || given < startedAt - 48 * 3600_000)) throw new ApiError(400, "INVALID_REQUEST", "observedAt must be the run's start, within the last 48 hours");
            const at = given !== null ? new Date(given).toISOString() : new Date().toISOString();
            const report = normalizeAll(source, items, at, Date.now());
            const ok = report.discovered > 0 && report.valid / report.discovered >= .9;
            const kept = ok ? await listings.replace(id, report.results, merge === true) : null;
            await store.change((s) => {
              const src = s.sources.find((x) => x.id === id);
              if (!src) return;
              src.externalCollection = true;
              src.lastTest = { at, ok, discovered: report.discovered, valid: report.valid };
              if (ok) src.lastSuccessAt = at;
              src.lastError = ok ? null : "INGEST_QUALITY";
              pushAudit(s, { at, action: "source.ingested", target: id, valid: report.valid });
              logRun(s, { at, sourceId: id, trigger: "ingest", ok, discovered: report.discovered, valid: report.valid, kept, ms: Date.now() - startedAt });
            });
            return reply(200, { ok, discovered: report.discovered, valid: report.valid, kept });
          }
          if (action === "update") {
            // Changes how an existing source is read (its mapping, attribution, pages per run) and keeps its id, so its
            // listings keep theirs. Everything is validated again, as when it was registered.
            const patch = await readBody(request);
            const allowed = ["mapping", "attribution", "maxPagesPerRun", "requestDelayMs", "retentionHours", "minIntervalMinutes"];
            if (!patch || typeof patch !== "object" || Object.keys(patch).some((k) => !allowed.includes(k))) throw new ApiError(400, "INVALID_REQUEST", "Only " + allowed.join(", ") + " can be updated");
            return reply(200, await store.change((s) => {
              const source = s.sources.find((x) => x.id === id);
              if (!source) throw new ApiError(404, "NOT_FOUND", "Unknown source");
              const checked = validateSource({ ...source, ...patch });
              for (const k of Object.keys(patch)) source[k] = checked[k];
              pushAudit(s, { at: new Date().toISOString(), action: "source.updated", target: id, fields: Object.keys(patch) });
              return sourcePublic(source);
            }));
          }
          if (action === "activate" || action === "pause") {
            return reply(200, await store.change((s) => {
              const source = s.sources.find((x) => x.id === id);
              if (!source) throw new ApiError(404, "NOT_FOUND", "Unknown source");
              if (action === "activate" && (!source.lastTest?.ok || Date.now() - Date.parse(source.lastTest.at) > 86400000)) throw new ApiError(409, "VALIDATION_REQUIRED", "Passing source test within 24h required");
              source.enabled = action === "activate";
              source.nextRunAt = source.enabled ? new Date().toISOString() : null;
              pushAudit(s, { at: new Date().toISOString(), action: "source." + action, target: id });
              return sourcePublic(source);
            }));
          }
        }
        throw new ApiError(404, "NOT_FOUND", "Unknown administrator route");
      }
      const caller = await requireConsumer(store, auth);
      const wait = rate.take(caller.id);
      if (wait) throw new ApiError(429, "RATE_LIMITED", "Too many requests; retry in " + wait + "s", { "retry-after": String(wait) });
      // Prospect data (docs/PROSPECT_DATA_API.md): its own scopes, its own datasets, a tenant on every request.
      if (p[1] === "prospects") return await prospects.handle(request, caller, p, method);
      const module = p[2];
      if (method === "GET" && p[1] === "modules" && p.length === 2) return reply(200, { modules: MODULES.filter((m) => caller.scopes.includes("read:" + m)) });
      if (method === "GET" && p[1] === "sources" && p.length === 2) {
        const selected = url.searchParams.get("module");
        checkScope(caller, selected);
        const sources = await store.read((s) => s.sources.filter((x) => x.enabled && x.modules.includes(selected)).filter((x) => caller.consumerId === "workslake" || x.externalRedistributionAllowed).map(sourcePublic));
        store.lazy((s) => recordUsage(s, caller, "/v1/sources", selected));
        return reply(200, { sources });
      }
      if (method === "GET" && p[1] === "usage" && p.length === 2) return reply(200, { usage: await store.read((s) => s.usage.filter((u) => u.consumerId === caller.consumerId)) });
      if (method === "POST" && p[1] === "search" && p.length === 2) {
        const payload = await readBody(request);
        const plan = await store.read((s) => searchPlan(s, caller, payload, cursorSecret));
        const found = await listings.search(plan);
        const result = searchResponse(plan, found.rows.map(publicListing), found.matched, cursorSecret);
        store.lazy((s) => recordUsage(s, caller, "/v1/search", payload.module, result.results.length));
        return reply(200, result);
      }
      if (method === "GET" && p[1] === "workslake" && p[3] === "listings" && p.length === 4) {
        checkScope(caller, module);
        const plan = await store.read((s) => searchPlan(s, caller, { module, query: url.searchParams.get("q") || "", locations: url.searchParams.has("location") ? [url.searchParams.get("location")] : [], limit: Math.min(100, Number(url.searchParams.get("limit")) || 100), ...(url.searchParams.get("cursor") ? { cursor: url.searchParams.get("cursor") } : {}) }, cursorSecret));
        // Paged (owner, 2026-11-05: Find held at most 100 per module because this answered one page and no more).
        const found = await listings.search(plan);
        const result = { results: found.rows, nextCursor: searchResponse(plan, [], found.matched, cursorSecret).nextCursor };
        // Undated items go too: WorksLake records when it first saw them and says so (postedAtFrom "first_seen"), never
        // presenting that as a posting date.
        const countries = await store.read((s) => new Map(s.sources.map((x) => [x.id, sourceCountry(x)])));
        const items = result.results.map((x) => workslakeItem(x, countries.get(x.sourceId) ?? null));
        store.lazy((s) => recordUsage(s, caller, "/v1/workslake", module, items.length));
        return reply(200, { items, nextCursor: result.nextCursor });
      }
      if (method === "GET" && p[1] === "listings" && p.length === 3) {
        const found = await listings.get(p[2]);
        const entry = found && found.status === "active" && Date.parse(found.expiresAt) > Date.now() ? found : null;
        // A prospect dataset's row is not a module listing: this route never serves it.
        if (!entry || !MODULES.includes(entry.module)) throw new ApiError(404, "NOT_FOUND", "Listing unavailable");
        checkScope(caller, entry.module);
        const allowed = await store.read((s) => s.sources.some((x) => x.id === entry.sourceId && x.enabled && x.redistributionAllowed && (caller.consumerId === "workslake" || x.externalRedistributionAllowed)));
        if (!allowed) throw new ApiError(404, "NOT_FOUND", "Listing unavailable");
        store.lazy((s) => recordUsage(s, caller, "/v1/listings", entry.module, 1));
        return reply(200, { listing: publicListing(entry) });
      }
      throw new ApiError(404, "NOT_FOUND", "No such route");
    } catch (e) {
      const status = e instanceof ApiError ? e.status : 500;
      if (status === 500) console.error("Gateway request failed:", e?.code || e?.name || "INTERNAL");
      return reply(status, { error: { code: e instanceof ApiError ? e.code : "INTERNAL", message: status === 500 ? "Internal error" : e.message } }, e instanceof ApiError ? e.headers : {});
    }
  }

  return { handle, collectDue, collectOne, listings };
}
