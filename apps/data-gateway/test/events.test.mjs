import { test } from "node:test";
import assert from "node:assert/strict";
import { fetchRecords } from "../src/collect.mjs";
import { normalize, normalizeAll, reconcileSource, validateSource } from "../src/core.mjs";

const base = { url: "https://data.example.org/2026/general.json", kind: "json_api", modules: ["events"], permission: "terms_permit", permissionEvidence: "MIT licence in the repository", termsReviewed: true, redistributionAllowed: true, itemsPath: "", organizationOptional: true, dropPastAfter: "endDate", extraUrls: ["https://data.example.org/2026/javascript.json"], mapping: { id: "url", title: "name", location: "city", applyUrl: "url", "attr.startDate": "startDate", "attr.endDate": "endDate", "attr.online": "online", "attr.country": "country" } };
const conf = (name, end, extra = {}) => ({ name, url: `https://${name.toLowerCase()}.example.org/2026`, startDate: end, endDate: end, city: "Pune", country: "India", online: false, ...extra });

test("an event keeps its own dates and place as stated, with no organiser invented", () => {
  const src = validateSource(base);
  const n = normalize(src, conf("JSConf", "2026-12-01", { online: true }), "events");
  assert.equal(n.organization, "");
  assert.deepEqual(n.attributes, { startDate: "2026-12-01", endDate: "2026-12-01", online: true, country: "India" });
  assert.equal(n.publishedAt, null, "an event's date is never used as a posting date");
  assert.equal(normalize(validateSource({ ...base, organizationOptional: false }), conf("X", "2026-12-01"), "events"), null, "without the flag an organiser is still required");
});

test("several files make one source; over events and repeats don't count against it", async () => {
  const files = {
    "https://data.example.org/2026/general.json": JSON.stringify([conf("Alpha", "2026-12-01"), conf("Old", "2026-01-10"), conf("Beta", "2027-02-01")]),
    "https://data.example.org/2026/javascript.json": JSON.stringify([conf("Beta", "2027-02-01"), conf("Gamma", "2026-11-20")]),
  };
  const calls = [];
  const r = await fetchRecords(validateSource(base), { get: async (u) => { calls.push(u); return files[u]; }, sleep: async (ms) => calls.push("sleep:" + ms), now: () => Date.parse("2026-11-01T08:00:00Z") });
  assert.deepEqual(r.results.map((x) => x.title).sort(), ["Alpha", "Beta", "Gamma"]);
  assert.equal(r.past, 1);
  assert.equal(r.repeats, 1);
  assert.equal(r.discovered, 3);
  assert.equal(r.valid / r.discovered, 1);
  assert.ok(calls.includes("sleep:1000"));
});

test("extra files must be on the source's host, and dropPastAfter must name a mapped field", () => {
  assert.throws(() => validateSource({ ...base, extraUrls: ["https://evil.example.com/x.json"] }), /own host/);
  assert.throws(() => validateSource({ ...base, dropPastAfter: "startsAt" }), /dropPastAfter/);
  assert.throws(() => validateSource({ ...base, extraUrls: Array.from({ length: 61 }, (_, i) => `https://data.example.org/${i}.json`) }), /up to 60/);
});

test("a listing carries its organiser's own site for its logo: the one the source names, else an event's own", () => {
  const school = validateSource({ ...base, modules: ["teaching"], organizationOptional: false, dropPastAfter: undefined, extraUrls: undefined, mapping: { id: "url", title: "name", employer: "org", applyUrl: "url", organizationUrl: "site" } });
  assert.equal(normalize(school, { name: "Maths Teacher", org: "Brixham College", url: "https://tv.example.gov.uk/jobs/1", site: "http://www.brixhamcollege.co.uk" }, "teaching").organizationDomain, "brixhamcollege.co.uk");
  assert.equal(normalize(school, { name: "Maths Teacher", org: "Brixham College", url: "https://tv.example.gov.uk/jobs/1" }, "teaching").organizationDomain, undefined, "no site named: none, never the job board's");
  const ev = normalize(validateSource(base), conf("JSConf", "2026-12-01"), "events");
  assert.equal(ev.organizationDomain, "jsconf.example.org");
});

test("a source's stated time zone is kept on each record, and only a real IANA zone is accepted", async () => {
  const { normalize, validateSource } = await import("../src/core.mjs");
  const def = { url: "https://api.hel.fi/linkedevents/v1/event/", kind: "json_api", modules: ["events"], permission: "terms_permit", permissionEvidence: "CC BY 4.0, terms pending", termsReviewed: true, redistributionAllowed: true, organizationOptional: true, itemsPath: "data", timezone: "Europe/Helsinki", mapping: { id: "id", title: "name.en", applyUrl: "info_url.en", "attr.startDate": "start_time" } };
  assert.throws(() => validateSource({ ...def, timezone: "Mars/Olympus" }), /IANA time zone/);
  assert.throws(() => validateSource({ ...def, timezone: "x; drop" }), /IANA time zone/);
  const src = validateSource(def);
  assert.equal(src.timezone, "Europe/Helsinki");
  const r = normalize(src, { id: "e1", name: { en: "Jazz night" }, info_url: { en: "https://example.fi/e1" }, start_time: "2026-11-20T17:00:00Z" }, "events");
  assert.deepEqual(r.attributes, { startDate: "2026-11-20T17:00:00Z", timezone: "Europe/Helsinki" });
});

test("a structured source reads several listing pages of its own site, skipping pages robots.txt disallows (WJ-990)", async () => {
  const { fetchRecords } = await import("../src/collect.mjs");
  const def = { url: "https://events.example.in/bangalore/all", extraUrls: ["https://events.example.in/pune/all", "https://events.example.in/manage/all", "https://events.example.in/goa/all"], kind: "structured", modules: ["events"], permission: "terms_permit", permissionEvidence: "robots allows the city pages; terms pending", termsReviewed: true, redistributionAllowed: true, robotsReviewed: true, organizationOptional: true, dropPastAfter: "endDate", requestDelayMs: 1000 };
  assert.throws(() => validateSource({ ...def, extraUrls: ["https://other.example.com/x"] }), /own host/);
  const page = (name, day) => `<script type="application/ld+json">${JSON.stringify({ "@type": "ItemList", itemListElement: [{ "@type": "Event", name, url: `https://events.example.in/e/${name}`, startDate: day, endDate: day, location: { "@type": "Place", name: "Hall", address: { addressLocality: "Pune" } } }] })}</script>`;
  const pages = { "https://events.example.in/bangalore/all": page("Alpha", "2026-12-01"), "https://events.example.in/pune/all": page("Beta", "2026-12-02") };
  const calls = [];
  const r = await fetchRecords(validateSource(def), {
    robots: async () => ({ rules: [{ type: "disallow", path: "/manage/" }], crawlDelay: null, sitemaps: [] }),
    get: async (u) => { calls.push(u); if (u.endsWith("/robots.txt")) return "User-agent: *\nDisallow: /manage/"; if (!pages[u]) throw Object.assign(new Error("Source responded 404"), { code: "SOURCE_UNAVAILABLE" }); return pages[u]; },
    sleep: async (ms) => calls.push("sleep:" + ms),
    now: () => Date.parse("2026-11-29T08:00:00Z"),
  });
  assert.deepEqual(r.results.map((x) => x.title).sort(), ["Alpha", "Beta"]);
  assert.ok(!calls.includes("https://events.example.in/manage/all"), "a disallowed page is never fetched");
  assert.equal(r.crawl.failed, 2);
});

test("a remote-only events source marks its events online unless a record says otherwise (WJ-990)", () => {
  const src = validateSource({ ...base, allRemote: true, extraUrls: undefined });
  assert.equal(normalize(src, conf("Starters", "2026-12-02"), "events").attributes.online, false, "a record's own value wins");
  const { "attr.online": _drop, ...mapping } = base.mapping;
  const noFlag = validateSource({ ...base, allRemote: true, extraUrls: undefined, mapping });
  assert.equal(normalize(noFlag, conf("Starters", "2026-12-02"), "events").attributes.online, true);
  assert.equal(normalize(validateSource({ ...base, extraUrls: undefined, mapping }), conf("X", "2026-12-02"), "events").attributes.online, undefined);
});

test("a feed that opts in leaves out records with no name in the language read, and is judged by the rest (Helsinki)", () => {
  const def = { url: "https://api.hel.fi/linkedevents/v1/event/", kind: "json_api", modules: ["events"], permission: "terms_permit", permissionEvidence: "CC BY 4.0, terms pending", termsReviewed: true, redistributionAllowed: true, organizationOptional: true, itemsPath: "data", mapping: { id: "id", title: "name.en", applyUrl: "https://tapahtumat.hel.fi/en/events/{id}" } };
  const items = [{ id: "helsinki:1", name: { en: "Concert" } }, { id: "helsinki:2", name: { fi: "Konsertti" } }, { name: { en: "No address" } }, { name: { fi: "Ei mitään" } }];
  const at = "2026-12-26T00:00:00.000Z";
  assert.equal(normalizeAll(validateSource(def), items, at).discovered, 4);
  const src = validateSource({ ...def, skipUntitled: true });
  const { valid, filtered, discovered } = normalizeAll(src, items, at);
  assert.deepEqual({ valid, filtered, discovered }, { valid: 1, filtered: 1, discovered: 3 });
  assert.throws(() => validateSource({ ...def, skipUntitled: "yes" }), /skipUntitled/);
  // Already registered sources take the setting from their reviewed file.
  const stored = validateSource(def);
  assert.deepEqual(reconcileSource(stored, { ...def, skipUntitled: true }).includes("skipUntitled"), true);
  assert.equal(stored.skipUntitled, true);
});
