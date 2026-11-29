import { test } from "node:test";
import assert from "node:assert/strict";
import { normalize, scrubContacts, validateSource, ApiError } from "../src/core.mjs";

const base = { url: "https://hn.algolia.com/api/v1/search_by_date?query=cofounder", kind: "json_api", modules: ["cofounders"], permission: "terms_permit", permissionEvidence: "terms pending: confirm Hacker News terms for reuse", termsReviewed: true, redistributionAllowed: true, itemsPath: "hits", mapping: { id: "objectID", title: "title", applyUrl: "https://news.ycombinator.com/item?id={objectID}" }, retentionHours: 24 };

test("a public-posts source for Co-founders is allowed only with contact scrubbing, and only for Co-founders", () => {
  assert.doesNotThrow(() => validateSource({ ...base, publicPosts: true, scrubContacts: true, organizationOptional: true }));
  assert.throws(() => validateSource({ ...base, publicPosts: true }), (e) => e instanceof ApiError && e.status === 400 && /scrubContacts/.test(e.message));
  assert.throws(() => validateSource({ ...base, modules: ["services"], publicPosts: true, scrubContacts: true }), (e) => e instanceof ApiError && e.status === 403);
  assert.throws(() => validateSource({ ...base, modules: ["cofounders", "jobs"], publicPosts: true, scrubContacts: true }), (e) => e instanceof ApiError && e.status === 403);
});

test("Co-founders still needs verified opt-in unless the source is public posts or company listings; companies are for Co-founders only", () => {
  assert.throws(() => validateSource({ ...base }), (e) => e instanceof ApiError && e.status === 403);
  assert.doesNotThrow(() => validateSource({ ...base, publicCompanies: true }));
  assert.throws(() => validateSource({ ...base, modules: ["therapists"], publicCompanies: true }), (e) => e instanceof ApiError && e.status === 403);
  assert.throws(() => validateSource({ ...base, publicPosts: "yes", scrubContacts: true }), (e) => e instanceof ApiError);
});

test("scrubContacts removes email addresses, phone numbers and messaging handles, and keeps dates and ranges", () => {
  assert.equal(scrubContacts("Reach me at jane.doe@example.com or jane [at] example [dot] com"), "Reach me at or");
  assert.equal(scrubContacts("Call +91 98765 43210 now"), "Call now");
  assert.equal(scrubContacts("Posted 2026-11-05, built 2019-2024, 3 co-founders"), "Posted 2026-11-05, built 2019-2024, 3 co-founders");
  assert.ok(!/telegram|@raj/i.test(scrubContacts("Telegram: @raj_builds, looking for a CTO")));
  assert.match(scrubContacts("Looking for a technical co-founder in fintech"), /technical co-founder in fintech/);
});

test("a normalised public post carries no contact details in its title or text", () => {
  const src = { ...base, id: "src_x", attribution: "Hacker News", organizationOptional: true, publicPosts: true, scrubContacts: true, mapping: { ...base.mapping, description: "story_text", postedAt: "created_at", "attr.handle": "author" } };
  const n = normalize(src, { objectID: "1", title: "Ask HN: Looking for a co-founder (email me: a@b.co)", story_text: "<p>I build payments. Telegram: @raj_x. Phone +91 98765 43210.</p>", created_at: "2026-11-05T10:00:00Z", author: "raj" }, "cofounders");
  const all = JSON.stringify(n);
  assert.ok(!/a@b\.co|98765|@raj_x/.test(all), all);
  assert.equal(n.attributes.handle, "raj");
  assert.equal(n.canonicalUrl, "https://news.ycombinator.com/item?id=1");
});

test("a registered source keeps what it is: public posts, public companies and contact scrubbing (WJ-960)", () => {
  const posts = validateSource({ ...base, publicPosts: true, scrubContacts: true, organizationOptional: true });
  assert.equal(posts.publicPosts, true);
  assert.equal(posts.scrubContacts, true);
  const companies = validateSource({ ...base, publicCompanies: true });
  assert.equal(companies.publicCompanies, true);
  assert.equal(companies.scrubContacts, undefined);
  // So the stored source, not only its file, has the listing's contact details removed.
  const n = normalize({ ...posts, attribution: "X", mapping: { ...base.mapping, description: "story_text" } }, { objectID: "1", title: "Looking for a co-founder", story_text: "Mail me at a.b@example.com", url: "https://example.com/1" }, "cofounders");
  assert.ok(n && !/example\.com/.test(n.description));
});

test("a date given as Unix time is read as that moment; a company feed's author is never its organisation (WJ-960)", () => {
  const src = { ...validateSource({ ...base, publicPosts: true, scrubContacts: true, organizationOptional: true }), attribution: "X", mapping: { ...base.mapping, postedAt: "pubDate" } };
  assert.equal(normalize(src, { objectID: "1", title: "Founding engineer", pubDate: 1795744858, url: "https://example.com/1" }, "cofounders").publishedAt, new Date(1795744858000).toISOString());
  assert.equal(normalize(src, { objectID: "2", title: "Founding engineer", pubDate: "1795744858000", url: "https://example.com/2" }, "cofounders").publishedAt, new Date(1795744858000).toISOString());
  assert.equal(normalize(src, { objectID: "3", title: "Founding engineer", pubDate: "2026", url: "https://example.com/3" }, "cofounders").publishedAt, new Date("2026").toISOString());
  const feed = { ...validateSource({ url: "https://example.com/feed", kind: "rss", modules: ["cofounders"], permission: "terms_permit", permissionEvidence: "terms pending: test", termsReviewed: true, redistributionAllowed: true, publicCompanies: true, organizationOptional: true }), attribution: "X" };
  const n = normalize(feed, { id: "1", title: "Tano", organization: "A Person", canonicalUrl: "https://example.com/p/tano", description: "An app" }, "cofounders");
  assert.equal(n.organization, "");
});
