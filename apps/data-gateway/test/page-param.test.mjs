import { test } from "node:test";
import assert from "node:assert/strict";
import { pagedRecords } from "../src/collect.mjs";
import { validateSource } from "../src/core.mjs";

const base = { url: "https://shop.example.in/products.json?limit=2&page=1", kind: "json_api", modules: ["marketplace"], publicBusinesses: true, permission: "terms_permit", permissionEvidence: "terms pending: the shop confirms reuse of its public product feed", termsReviewed: true, robotsReviewed: true, redistributionAllowed: true, attribution: "Example Shop", itemsPath: "products", pageParam: "page", maxPagesPerRun: 2, mapping: { id: "id", title: "title", employer: "=Example Shop", applyUrl: "https://shop.example.in/products/{handle}", "attr.price": "variants.0.price" } };
const product = (n) => ({ id: n, title: `Handwoven stole ${n}`, handle: `stole-${n}`, variants: [{ price: "1200.00" }] });
// Five products, two a page: pages 1-3 have items, page 4 is empty.
const shop = (calls) => async (url) => {
  calls.push(url);
  const page = Number(new URL(url).searchParams.get("page"));
  return JSON.stringify({ products: [1, 2, 3, 4, 5].filter((n) => Math.ceil(n / 2) === page).map(product) });
};
const deps = (calls) => ({ get: shop(calls), sleep: async () => {}, now: () => 0 });

test("a numbered feed is read a few pages a run, from where the last run stopped, and starts again after the end", async () => {
  const s = { ...validateSource(base), id: "src_shop" };
  assert.equal(s.pageParam, "page");
  const calls = [];
  const one = await pagedRecords(s, deps(calls));
  assert.deepEqual(one.results.map((r) => r.title), ["Handwoven stole 1", "Handwoven stole 2", "Handwoven stole 3", "Handwoven stole 4"]);
  assert.equal(one.crawl.cursor, "https://shop.example.in/products.json?limit=2&page=3");
  assert.equal(one.merge, true, "adds to what earlier runs found");
  const two = await pagedRecords({ ...s, crawlCursor: one.crawl.cursor }, deps(calls));
  assert.deepEqual(two.results.map((r) => r.title), ["Handwoven stole 5"]);
  assert.equal(two.crawl.cursor, null, "an empty page is the end; the next run starts from the first");
  // A cursor past the end (the shop sold out its last page) goes back to the first page in the same run.
  const three = await pagedRecords({ ...s, crawlCursor: "https://shop.example.in/products.json?limit=2&page=9" }, deps(calls));
  assert.equal(three.results.length, 4);
  assert.ok(calls.every((u) => new URL(u).hostname === "shop.example.in"));
});

test("pageParam must name a whole-number parameter of the source's own URL, on a JSON source without other paging", () => {
  assert.throws(() => validateSource({ ...base, pageParam: "offset" }), /pageParam/);
  assert.throws(() => validateSource({ ...base, url: "https://shop.example.in/products.json?page=one" }), /pageParam/);
  assert.throws(() => validateSource({ ...base, nextPath: "links.next" }), /pageParam/);
  assert.throws(() => validateSource({ ...base, extraUrls: ["https://shop.example.in/products.json?limit=2&page=2"] }), /pageParam/);
  assert.throws(() => validateSource({ ...base, maxPagesPerRun: 80 }), /maxPagesPerRun/);
});
