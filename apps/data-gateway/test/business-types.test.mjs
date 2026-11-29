import { test } from "node:test";
import assert from "node:assert/strict";
import { parseStructured } from "../src/collect.mjs";

const page = (blocks) => `<html><head>${blocks.map((b) => `<script type="application/ld+json">${JSON.stringify(b)}</script>`).join("")}</head></html>`;

test("a services directory's trade types are read as businesses: town, rating, never phone or street (WJ-970)", () => {
  const html = page([{ "@context": "https://schema.org", "@type": "ItemList", itemListElement: [
    { "@type": "ListItem", item: { "@type": "BeautySalon", name: "Salon A", url: "https://example.com/a", telephone: "+91 98000 00000", address: { addressLocality: "Mumbai", addressRegion: "Maharashtra", streetAddress: "1 Road" }, aggregateRating: { ratingValue: 4.8, reviewCount: 12 } } },
    { "@type": "ListItem", item: { "@type": "MovingCompany", name: "Movers B", url: "https://example.com/b", address: { addressLocality: "Pune" } } },
    { "@type": "ListItem", item: { "@type": "Florist", name: "Florist C", url: "https://example.com/c" } },
  ] }]);
  const out = parseStructured(html);
  assert.deepEqual(out.map((r) => [r.title, r.location]), [["Salon A", "Mumbai, Maharashtra"], ["Movers B", "Pune"], ["Florist C", ""]]);
  assert.deepEqual(out[0].attributes, { rating: 4.8, reviews: 12 });
  assert.doesNotMatch(JSON.stringify(out), /98000|1 Road/);
});

test("a job posting or an event is still read as before", () => {
  const out = parseStructured(page([{ "@type": "JobPosting", title: "Plumber", hiringOrganization: { name: "Org" }, url: "https://example.com/j", datePosted: "2026-11-20" }]));
  assert.equal(out[0].title, "Plumber");
  assert.equal(out[0].organization, "Org");
});

test("a breadcrumb trail survives being stored: its separator isn't one plain text drops", async () => {
  const { plainText } = await import("../src/core.mjs");
  const html = page([{ "@type": "BreadcrumbList", itemListElement: [{ "@type": "ListItem", item: { name: "Home" } }, { "@type": "ListItem", item: { name: "New York, NY" } }, { "@type": "ListItem", item: { name: "Plumbers" } }] }, { "@type": "LocalBusiness", name: "A", url: "https://example.com/a" }]);
  const trail = parseStructured(html)[0].attributes.breadcrumb;
  assert.equal(plainText(trail), "New York, NY › Plumbers");
});
