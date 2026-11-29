import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { lenientJson, parsePageMeta, parseRobots, parseStructured } from "../src/collect.mjs";
import { crawlRecords } from "../src/crawl.mjs";
import { validateSource } from "../src/core.mjs";

// A directory's profile page as such sites publish them: share tags in the head, labelled values in the body, people below.
const page = (name = "Acme Rockets LLP") => `<!doctype html><html><head>
<title>${name} | Kernel Platform - Example Mission</title>
<meta name="description" content="${name} is a recognised startup in Kochi. Low-cost launch &amp; logistics...">
<meta property="og:title" content="${name}">
<meta property="og:url" content="https://dir.example.org/startups/abc">
<link rel="canonical" href="https://dir.example.org/startups/abc?ref=1&amp;x=2">
<script>var Sector = "not this";</script><style>.Location{}</style>
</head><body>
<h1>${name}</h1><a class="btn" href="https://acme.example.com">Visit <b>website</b></a><a href="http://plain.example.com">Old site</a><a href="mailto:hi@acme.example.com">Contact</a>
<dl><dt>Sector</dt><dd>Aerospace &amp; Defense</dd><dt>Industry:</dt><dd><span>Space</span></dd><dt>Stage</dt><dt>Location</dt><dd> Kochi,\n Kerala </dd><dt>Founded</dt><dd>2023</dd></dl>
<h2>Team</h2><div><p>Priya Menon</p><p>Founder</p></div>
<!-- <dt>Founded</dt><dd>1900</dd> -->
</body></html>`;
const cfg = { titleStrip: "\\s*\\|\\s*Kernel Platform.*$", labels: { location: "Location", "attr.sector": "Sector", "attr.industry": "Industry", "attr.stage": "Stage", "attr.founded": "Founded", "attr.funding": "Funding" }, links: { "attr.website": "Visit website", "attr.old": "Old site", "attr.contact": "Contact" } };

test("a page is read from its own title, description, address and the labels the source names", () => {
  const [rec, ...more] = parsePageMeta(page(), cfg);
  assert.equal(more.length, 0, "one record a page");
  assert.equal(rec.title, "Acme Rockets LLP");
  assert.equal(rec.description, "Acme Rockets LLP is a recognised startup in Kochi. Low-cost launch & logistics...");
  assert.equal(rec.canonicalUrl, "https://dir.example.org/startups/abc?ref=1&x=2", "the canonical link, its & decoded");
  assert.equal(rec.location, "Kochi, Kerala");
  assert.deepEqual(rec.attributes, { sector: "Aerospace & Defense", industry: "Space", founded: "2023", website: "https://acme.example.com" });
});

test("nothing is guessed or taken beyond what was named", () => {
  const [rec] = parsePageMeta(page(), cfg);
  // "Stage" is printed with no value (the next text is another label), and "Funding" isn't on the page at all.
  assert.equal(rec.attributes.stage, undefined);
  assert.equal(rec.attributes.funding, undefined);
  // A link is kept only when it is https; a mailto or http link gives nothing.
  assert.equal(rec.attributes.old, undefined);
  assert.equal(rec.attributes.contact, undefined);
  // The team on the page is never read, and script, style and comment text is not page text.
  const all = JSON.stringify(rec);
  assert.ok(!/Priya|Founder"|not this|1900/.test(all));
  // Without a title there is no record; without labels the share tags alone are read.
  assert.deepEqual(parsePageMeta("<html><body><p>Hello</p></body></html>", cfg), []);
  assert.deepEqual(Object.keys(parsePageMeta(page(), {})[0]).sort(), ["canonicalUrl", "description", "title"]);
  // The title falls back to <title>, with the site's suffix taken off.
  assert.equal(parsePageMeta(page().replace(/<meta property="og:title"[^>]*>/, ""), cfg)[0].title, "Acme Rockets LLP");
});

const base = { url: "https://dir.example.org/sitemap.xml", kind: "crawl", discover: "sitemap", pathPrefix: "/startups/", modules: ["cofounders"], publicCompanies: true, organizationOptional: true, permission: "terms_permit", permissionEvidence: "terms pending: the directory's owner confirms reuse of its public startup pages", termsReviewed: true, robotsReviewed: true, redistributionAllowed: true, attribution: "Example Mission", pageMeta: cfg };

test("a source keeps its page reader, and a malformed one is refused", () => {
  assert.deepEqual(validateSource(base).pageMeta, cfg);
  assert.throws(() => validateSource({ ...base, pageMeta: { labels: { title: "Name" } } }), /pageMeta/);
  assert.throws(() => validateSource({ ...base, pageMeta: { labels: { "attr.team": "x".repeat(81) } } }), /pageMeta/);
  assert.throws(() => validateSource({ ...base, pageMeta: { links: { location: "Map" } } }), /pageMeta/);
  assert.throws(() => validateSource({ ...base, pageMeta: { titleStrip: "(" } }), /titleStrip/);
  assert.throws(() => validateSource({ ...base, pageMeta: { selectors: {} } }), /pageMeta/);
  assert.throws(() => validateSource({ ...base, nextDataPath: "props.pageProps.item", mapping: { title: "name" } }), /pageMeta/);
  // A filter may name a field the page reader gives.
  assert.ok(validateSource({ ...base, moduleFilter: { cofounders: { field: "attr.sector", match: "space" } } }).moduleFilter);
});

test("a crawl reads each page through the reader, and the listing links to the page it came from", async () => {
  const pages = ["/startups/abc", "/startups/def"];
  const files = { "https://dir.example.org/sitemap.xml": `<urlset>${pages.map((p) => `<url><loc>https://dir.example.org${p}</loc></url>`).join("")}</urlset>` };
  const source = { ...validateSource(base), id: "src_test" };
  const out = await crawlRecords(source, { robots: async () => parseRobots("User-agent: *\nDisallow:"), get: async (url) => files[url] ?? page(url.endsWith("def") ? "Beta Looms" : "Acme Rockets LLP").replace(/<link rel="canonical"[^>]*>|<meta property="og:url"[^>]*>/g, ""), sleep: async () => {}, now: () => Date.parse("2026-11-29T00:00:00Z") });
  assert.equal(out.valid, 2);
  const beta = out.results.find((r) => r.title === "Beta Looms");
  assert.equal(beta.canonicalUrl, "https://dir.example.org/startups/def", "a page that names no address of its own takes the one it was read from");
  assert.equal(beta.location, "Kochi, Kerala");
  assert.equal(beta.attributes.website, "https://acme.example.com");
  assert.equal(beta.sourceName, "Example Mission");
});

test("the Kerala Startup Mission file is a valid source", () => {
  const def = JSON.parse(readFileSync(new URL("../sources/kerala-startup-mission-startups.json", import.meta.url), "utf8"));
  const s = validateSource(def);
  assert.equal(s.enabled, false, "starts paused");
  assert.deepEqual(Object.keys(s.pageMeta.labels).sort(), ["attr.founded", "attr.industry", "attr.sector", "location"]);
  // People are never among what it reads.
  assert.ok(!/team|founder|contact|email|phone/i.test(JSON.stringify(s.pageMeta)));
});

test("a label written with its colon passes over a search filter of the same name", () => {
  // A career site's job page: its search box offers a "School" filter ("All") before the job's own "School:" line.
  const html = `<html><head><meta property="og:title" content="Biology Teacher"></head><body>
<label>School</label><select><option>All</option></select>
<span>Job Posting Date:</span><span>25 Nov 2026</span><span>Location:</span><span>Abu Dhabi, AE</span><span>School :</span><span>The British School Al Khubairat</span>
</body></html>`;
  const [rec] = parsePageMeta(html, { labels: { organization: "School:", location: "Location", publishedAt: "Job Posting Date:" } });
  assert.equal(rec.organization, "The British School Al Khubairat");
  assert.equal(rec.location, "Abu Dhabi, AE");
  assert.equal(rec.publishedAt, "25 Nov 2026");
  const [plain] = parsePageMeta(html, { labels: { organization: "School" } });
  assert.equal(plain.organization, "All", "without the colon the first match wins, as before");
});

test("a JSON-LD block with raw line breaks or an escaped apostrophe in its strings is still read", () => {
  // As GEMS's and Taaleem's career pages print them.
  const html = `<script type="application/ld+json">{"@context":"https://schema.org/","@type":"JobPosting","title":"Primary Teacher",
"description":"<p>One of the UAE\\'s leading schools.\n\tApply now</p>","datePosted":"2026-11-27","hiringOrganization":{"name":"GEMS Wesgreen"}}</script>`;
  assert.throws(() => JSON.parse(html.match(/>([\s\S]*)<\//)[1]));
  const [rec] = parseStructured(html);
  assert.equal(rec.title, "Primary Teacher");
  assert.equal(rec.organization, "GEMS Wesgreen");
  assert.match(rec.description, /UAE's leading schools\. +Apply now/);
  assert.equal(lenientJson('{"a":"x\\\\y \\"q\\" \\u0041"}'), '{"a":"x\\\\y \\"q\\" \\u0041"}', "valid escapes are kept");
});

test("the Teaching career-site files are valid sources that read no people", () => {
  for (const f of ["nord-anglia-careers.json", "gems-education-careers.json", "taaleem-careers.json", "bayt-teaching-gulf.json", "jobsineducation-india.json"]) {
    const s = validateSource(JSON.parse(readFileSync(new URL("../sources/" + f, import.meta.url), "utf8")));
    assert.equal(s.enabled, false, f + " starts paused");
    assert.deepEqual(s.modules, ["teaching"]);
    assert.ok(!/team|founder|contact|email|phone|recruiter|cp[A-Z]/i.test(JSON.stringify({ ...s.pageMeta, ...s.mapping })), f);
  }
});

test("WJ-914: a heading as the title, double-escaped share text, and a label left blank", () => {
  const html = `<html><head><title>Startup Profile | Example Hub</title><meta property="og:description" content="We&amp;rsquo;re building &amp;ldquo;clean&amp;rdquo; cold storage &amp;ndash; for farmers"></head>
<body><h1> Krishi <b>Cold</b> Chain </h1><dl><dt>Deadline</dt><dd></dd><dd>You must be from one of the following countries:</dd><dd>India</dd><dt>Sector</dt><dd>Agritech</dd></dl></body></html>`;
  const [rec] = parsePageMeta(html, { titleFrom: "h1", labels: { "attr.deadline": "Deadline", "attr.sector": "Sector" } });
  assert.equal(rec.title, "Krishi Cold Chain");
  assert.equal(rec.description, "We\u2019re building \u201cclean\u201d cold storage \u2013 for farmers");
  // "Deadline" is printed with nothing after it but a sentence that ends in a colon: no deadline, not that sentence.
  assert.equal(rec.attributes.deadline, undefined);
  assert.equal(rec.attributes.sector, "Agritech");
  // Without titleFrom the page's own <title> is used as before.
  assert.equal(parsePageMeta(html, {})[0].title, "Startup Profile | Example Hub");
  assert.throws(() => validateSource({ ...base, pageMeta: { titleFrom: "div" } }), /titleFrom/);
  assert.equal(validateSource({ ...base, pageMeta: { titleFrom: "h1" } }).pageMeta.titleFrom, "h1");
});
