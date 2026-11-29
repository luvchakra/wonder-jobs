import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const shop = { id: 11139747905729, title: "Hand-block printed cushion cover", handle: "hand-block-printed-cushion-cover", vendor: "Rangsutra", product_type: "Cushion Cover", published_at: "2026-10-20T10:00:00+05:30", body_html: "<p>Cotton, <b>hand-block</b> printed by artisans.</p>", variants: [{ price: "650.00", compare_at_price: "0.00", available: true }], images: [{ src: "https://cdn.shopify.com/s/files/1/0001/img.jpg?v=1" }] };

// Every shop catalogue in sources/ (a file named <shop>-products.json): Buy, Sell & Rent's reviewed Shopify feeds.
const dir = new URL("../sources/", import.meta.url);
const names = fs.readdirSync(dir).filter((f) => f.endsWith("-products.json")).map((f) => f.slice(0, -5));
const read = (name) => JSON.parse(fs.readFileSync(new URL(`${name}.json`, dir), "utf8"));

test("the shop catalogues are all there", () => {
  for (const name of ["chumbak-products", "okhai-products", "tjori-products", "khadi-india-products", "ziniosa-products", "ten-thousand-villages-products"]) assert.ok(names.includes(name), name);
  const urls = names.map((n) => new URL(read(n).url).hostname.replace(/^www\./, ""));
  assert.equal(new Set(urls).size, urls.length, "one file per shop");
});

for (const name of names) {
  test(`${name}: a reviewed Shopify catalogue for Buy, Sell & Rent`, async () => {
    const { validateSource, normalizeAll } = await import("../src/core.mjs");
    const def = read(name);
    // Only a business's own catalogue, in this module alone, with the terms question recorded for the owner.
    assert.deepEqual(def.modules, ["marketplace"]);
    assert.equal(def.datasets, undefined);
    assert.equal(def.geography.length, 1);
    assert.match(def.geography[0], /^[A-Z]{2}$/);
    assert.equal(def.publicBusinesses, true);
    assert.equal(def.externalRedistributionAllowed, false);
    assert.match(def.permissionEvidence, /^terms pending:/);
    assert.ok(def.minIntervalMinutes >= 720 && def.requestDelayMs >= 1500, "twice a day at most, pages 1.5 s apart");
    const src = validateSource(def);
    const host = new URL(def.url).hostname;
    // Every further page stays on the shop's own host (the gateway refuses anything else).
    for (const u of def.extraUrls ?? []) assert.equal(new URL(u).hostname, host);
    // A product the shop's own filter (pre-owned items only) would keep.
    const f = def.moduleFilter?.marketplace;
    const kept = { ...shop, ...(f?.field === "title" ? { title: "MacBook Air - Pre-owned, Refurbished - OPEN BOX" } : {}), ...(f?.field === "attr.category" ? { product_type: f.match.includes("iphone") ? "iPhone" : "Refurbished" } : {}) };
    const all = normalizeAll(src, [kept, ...(f ? [shop] : [])]);
    assert.equal(all.results.length, 1, "a product makes a listing; one the filter doesn't name is left out");
    assert.equal(all.filtered, f ? 1 : 0);
    const r = all.results[0];
    // The seller is the shop, as its reviewed file names it; the three first shops' feeds name the maker instead.
    if (def.mapping.employer.startsWith("=")) { assert.equal(r.organization, def.mapping.employer.slice(1)); assert.ok(def.attribution.startsWith(r.organization + " (")); }
    else assert.equal(r.organization, "Rangsutra");
    assert.equal(new URL(r.canonicalUrl).hostname, host);
    assert.match(r.canonicalUrl, /\/products\/hand-block-printed-cushion-cover$/);
    assert.equal(r.attributes.price, "650.00");
    assert.equal(r.attributes.available, true);
    assert.match(r.attributes.image, /^https:\/\/cdn\.shopify\.com\//);
    assert.ok(!/<\/?[a-z]/i.test(r.description), "source HTML is stored as plain text");
    // A shop outside India states its currency; an Indian shop's prices are rupees and carry none.
    if (def.geography[0] !== "IN") assert.match(r.attributes.currency, /^(USD|GBP)$/);
    else if (!def.mapping["attr.currency"]) assert.equal(r.attributes.currency, undefined);
    // Only a shop that sells nothing new says so for every item.
    if (def.mapping["attr.condition"]) assert.match(r.attributes.condition, /^(Used|Open box)$/);
    else assert.equal(r.attributes.condition, undefined);
  });
}

test("a mapping's \"=\" value is the source's own stated fact: an extra field or the organisation, never a title or link", async () => {
  const { validateSource, normalize } = await import("../src/core.mjs");
  const base = read("okhai-products");
  const ok = normalize(validateSource({ ...base, mapping: { ...base.mapping, "attr.currency": "=USD", "attr.condition": "= ", employer: "=Okhai" } }), shop, "marketplace");
  assert.equal(ok.organization, "Okhai");
  assert.equal(ok.attributes.currency, "USD");
  assert.equal(ok.attributes.condition, undefined, "an empty one is nothing");
  assert.equal(normalize(validateSource({ ...base, mapping: { ...base.mapping, employer: "=" } }), shop, "marketplace"), null, "an empty name is no business");
  assert.equal(normalize(validateSource({ ...base, mapping: { ...base.mapping, title: "=Made up" } }), shop, "marketplace"), null, "a title is only ever read from the record");
  assert.equal(normalize(validateSource({ ...base, mapping: { ...base.mapping, applyUrl: "=https://okhai.org/" } }), shop, "marketplace"), null, "and so is its link");
});
