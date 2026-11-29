import { test } from "node:test";
import assert from "node:assert/strict";
import { normalize } from "../src/core.mjs";

const source = { id: "src_osm", kind: "json_api", attribution: "OpenStreetMap contributors (ODbL)", organizationOptional: true, retentionHours: 48, mapping: { id: "{type}/{id}", title: "tags.name", organization: "tags.name", applyUrl: "https://www.openstreetmap.org/{type}/{id}", location: ["tags.addr:suburb", "tags.addr:city"], "attr.craft": "tags.craft", "attr.clat": "center.lat" } };

test("a mapping value with {paths} is a template filled from the record", () => {
  const r = normalize(source, { type: "way", id: 4242, center: { lat: 18.52, lon: 73.85 }, tags: { name: "Sharma Plumbing Works", craft: "plumber", "addr:suburb": "Kothrud" } }, "services");
  assert.equal(r.canonicalUrl, "https://www.openstreetmap.org/way/4242");
  assert.equal(r.title, "Sharma Plumbing Works");
  assert.equal(r.location, "Kothrud");
  assert.deepEqual(r.attributes, { craft: "plumber", clat: 18.52 });
});

test("a node and a way with the same number are two listings, and a template with a missing path leaves the field out (here: no URL, so no listing)", () => {
  const node = normalize(source, { type: "node", id: 7, tags: { name: "A" } }, "services");
  const way = normalize(source, { type: "way", id: 7, tags: { name: "A" } }, "services");
  assert.notEqual(node.id, way.id);
  assert.equal(normalize(source, { id: 7, tags: { name: "A" } }, "services"), null);
});

test("a mapping value starting with = is the same text for every record (one company's own board)", () => {
  const board = { id: "src_amzn", kind: "json_api", attribution: "Amazon Jobs (amazon.jobs)", retentionHours: 168, mapping: { id: "id_icims", title: "title", employer: "=Amazon", organizationUrl: "=https://www.amazon.jobs", applyUrl: "https://www.amazon.jobs/en/jobs/{id_icims}", "attr.entity": "company_name" } };
  const r = normalize(board, { id_icims: "10615801", title: "Data Center Logistics Specialist", company_name: "ADSIPL - Maharashtra" }, "jobs");
  assert.equal(r.organization, "Amazon");
  assert.equal(r.organizationDomain, "amazon.jobs");
  assert.equal(r.canonicalUrl, "https://www.amazon.jobs/en/jobs/10615801");
  assert.deepEqual(r.attributes, { entity: "ADSIPL - Maharashtra" });
  // An empty literal is no value.
  assert.equal(normalize({ ...board, mapping: { ...board.mapping, employer: "=" } }, { id_icims: "1", title: "T" }, "jobs"), null);
});
