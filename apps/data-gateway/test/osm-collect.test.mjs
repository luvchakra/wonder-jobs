import { test } from "node:test";
import assert from "node:assert/strict";
import { notAdded, readOverpass } from "../scripts/osm-collect.mjs";

// What the overpass.kumi.systems mirror answered on 2026-12-16, status 200.
const BROKEN_MIRROR = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Strict//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-strict.dtd">
<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="en" lang="en">
<head><title>OSM3S Response</title></head>
<body>
<p>The data included in this document is from www.openstreetmap.org. The data is made available under ODbL.</p>
<p><strong style="color:#FF0000">Error</strong>: runtime error: open64: 2 No such file or directory /opt/osm/db//osm3s_osm_base Unix_Socket::7 </p>
</body></html>`;

test("an Overpass error page is a failed query that says the server's error", () => {
  assert.throws(() => readOverpass("overpass.kumi.systems", BROKEN_MIRROR), /overpass\.kumi\.systems answered a page, not data \(runtime error: open64: 2 No such file or directory/);
  assert.throws(() => readOverpass("overpass-api.de", "<html>busy</html>"), /^Error: overpass-api\.de answered a page, not data$/);
});

test("a query that ran out of time is a failed query, not a short answer", () => {
  const timedOut = JSON.stringify({ elements: [{ type: "node", id: 1 }], remark: 'runtime error: Query timed out in "query" at line 1 after 26 seconds.' });
  assert.throws(() => readOverpass("overpass-api.de", timedOut), /Query timed out/);
});

test("a full answer gives its elements, and an empty one none", () => {
  assert.deepEqual(readOverpass("overpass-api.de", JSON.stringify({ elements: [{ type: "way", id: 7 }] })), [{ type: "way", id: 7 }]);
  assert.deepEqual(readOverpass("overpass-api.de", JSON.stringify({ version: 0.6 })), []);
});

test("a source not added from Admin is told apart from a refused delivery", () => {
  assert.equal(notAdded({ status: 404, body: { ok: false, error: "No gateway source reads this URL (add it from the catalogue first)" } }), true);
  assert.equal(notAdded({ status: 404, body: {} }), false);
  assert.equal(notAdded({ status: 401, body: { error: "No gateway source reads this URL" } }), false);
});
