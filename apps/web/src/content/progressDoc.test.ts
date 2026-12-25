import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// The WonderApps portfolio tracker reads docs/PROGRESS.md from main and finds the
// at-a-glance table by these exact header cells, then the "_Last updated: …_" line.
// The history was cut out by mistake once (#437, 2026-10-31); this keeps it in place.
const doc = readFileSync(path.resolve(__dirname, "../../../../docs/PROGRESS.md"), "utf8");

describe("docs/PROGRESS.md keeps what the WonderApps tracker reads", () => {
  it("has the at-a-glance epic table with numeric counts and a status mark", () => {
    const lines = doc.split("\n");
    const head = lines.findIndex((l) => /^\|\s*Epic\s*\|\s*Done\s*\|\s*Partial\s*\|\s*Backlog\s*\|\s*Status\s*\|$/.test(l.trim()));
    expect(head).toBeGreaterThan(-1);
    const rows: string[][] = [];
    for (const l of lines.slice(head + 2)) {
      if (!l.trim().startsWith("|")) break;
      rows.push(l.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim()));
    }
    expect(rows.length).toBeGreaterThan(0);
    for (const [epic, done, partial, backlog, status] of rows) {
      expect([done, partial, backlog].every((n) => /^\d+$/.test(n)), epic).toBe(true);
      expect(status, epic).toMatch(/^[✅🟡⬜⛔]/u);
    }
  });

  it("has the last-updated line", () => {
    expect(doc).toMatch(/^_Last updated:\s*\d{4}-\d{2}-\d{2}\s*—\s*.+_\s*$/m);
  });
});
