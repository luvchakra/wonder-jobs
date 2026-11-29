import test from "node:test";
import assert from "node:assert/strict";
import { crawlTargets } from "../src/crawl.mjs";
import { normalize } from "../src/core.mjs";

test("pathExclude leaves matching pages out of a crawl", () => {
  const source = { url: "https://www.example.com/jobs/", pathPrefix: "/jobs/", pathPattern: "/jobs/*", pathExclude: "/jobs/category-*" };
  const got = crawlTargets(["https://www.example.com/jobs/teacher-123", "https://www.example.com/jobs/category-education", "https://www.example.com/jobs/maths-9"], source, []);
  assert.deepEqual(got, ["https://www.example.com/jobs/maths-9", "https://www.example.com/jobs/teacher-123"]);
});

test("a mapping path picks an array element by a field's value", () => {
  const source = { kind: "json_api", url: "https://api.example.com/", modules: ["therapists"], organizationOptional: true, retentionHours: 24, mapping: { title: "name", url: "link", location: ["addresses[address_purpose=LOCATION].city", "addresses[address_purpose=LOCATION].state"] } };
  const raw = { name: "Calm Clinic", link: "https://example.com/c/1", addresses: [{ address_purpose: "MAILING", city: "Albany", state: "NY" }, { address_purpose: "LOCATION", city: "Austin", state: "TX" }] };
  const n = normalize(source, raw, "therapists");
  assert.equal(n?.location, "Austin, TX");
});

test("an element pick with no match leaves the field unset", () => {
  const source = { kind: "json_api", url: "https://api.example.com/", modules: ["therapists"], organizationOptional: true, retentionHours: 24, mapping: { title: "name", url: "link", location: "addresses[address_purpose=LOCATION].city" } };
  const n = normalize(source, { name: "X", link: "https://example.com/x", addresses: [{ address_purpose: "MAILING", city: "Albany" }] }, "therapists");
  assert.ok(n && !n.location);
});
