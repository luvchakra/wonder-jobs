#!/usr/bin/env node
/**
 * The weekly search-coverage probes on the GitHub Actions runner (.github/workflows/search-coverage.yml): runs the
 * app's own WorksLake search for every probe (src/server/jobslake/coverage.ts) in this process, against Supabase, and
 * saves the report Admin → Sources → Search coverage reads. The site is never called. Same secrets as the gateway
 * collection; source keys come from Admin → Keys in the same database.
 *
 *   WJ_COVERAGE_BUDGET_MIN  minutes before it stops starting new probes (default 35)
 *   WJ_KEY_RUN              a key family ("jsearch"): Test its key and run its sources once, as Admin → Keys does, instead of the probes
 *   WJ_RUNNER_CHECK         1 to only load the code and exit (a smoke test; nothing is searched)
 */
import { fileURLToPath } from "node:url";
import { createJiti } from "jiti";

const REQUIRED = ["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "SECRET_ENCRYPTION_KEY"];
const check = process.env.WJ_RUNNER_CHECK === "1";
const missing = REQUIRED.filter((k) => !process.env[k]?.trim());
if (missing.length && !check) {
  console.error(`Missing: ${missing.join(", ")}. These are repository secrets (GitHub → Settings → Secrets and variables → Actions); see .github/workflows/search-coverage.yml.`);
  process.exit(2);
}

const jiti = createJiti(import.meta.url, { alias: { "@": fileURLToPath(new URL("../src", import.meta.url)) } });
const { runCoverage } = await jiti.import("../src/server/jobslake/coverage.ts");
if (check) {
  console.log("coverage code loads");
  process.exit(0);
}
const keyRun = process.env.WJ_KEY_RUN?.trim();
if (keyRun) {
  const { KEY_FAMILIES, testPlatformKey } = await jiti.import("../src/server/jobslake/keyTest.ts");
  const { startKeyRun, runKeyFamily } = await jiti.import("../src/server/jobslake/keyRuns.ts");
  const family = KEY_FAMILIES.find((f) => f.id === keyRun);
  if (!family) {
    console.error(`Unknown key family. One of: ${KEY_FAMILIES.map((f) => f.id).join(", ")}`);
    process.exit(2);
  }
  console.log(`Test: ${(await testPlatformKey(family.needs[0])).message}`);
  const started = await startKeyRun(family.id, "GitHub run", {});
  if (!started.ok) {
    console.error(started.message);
    process.exit(1);
  }
  const run = await runKeyFamily(family.id);
  for (const i of run.items) console.log(`${i.name}: ${i.status}, ${i.retrieved ?? 0} listings${i.asked ? ` for "${i.asked}"` : ""}${i.message ? ` (${i.message})` : ""}`);
  console.log(`${run.status}; ${run.stored ?? 0} stored`);
  process.exit(run.status === "done" ? 0 : 1);
}
const budgetMin = Math.min(55, Math.max(5, Number(process.env.WJ_COVERAGE_BUDGET_MIN) || 35));
try {
  const r = await runCoverage({ ranOn: "github", budgetMs: budgetMin * 60_000 });
  const measured = r.probes.filter((p) => p.matches !== null);
  const gaps = measured.filter((p) => p.matches < 3).length;
  console.log(`done: ${r.probes.length} searches in ${Math.round(r.durationMs / 60_000)} min; ${gaps} gaps, ${r.probes.length - measured.length} failed`);
  process.exit(0);
} catch (e) {
  console.error(`failed: ${e instanceof Error ? e.message : String(e)}`);
  process.exit(1);
}
