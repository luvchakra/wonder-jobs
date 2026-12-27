#!/usr/bin/env node
/**
 * How much of Vercel's free plan the live site uses (WJ-1749). Past an allowance Vercel pauses the site, so look before
 * and after a change to a scheduled job, the proxy or a page many people open.
 *
 *   node apps/web/scripts/server-usage.mjs
 *
 * Needs Vercel access (a cloud session has it; elsewhere sign in with `npx vercel login`). Reads only. Exits 1 when an
 * allowance is half used, or would run out at the pace of the last 7 days.
 */
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const SCOPE = process.env.VERCEL_SCOPE || "wonder-works-team";
/** Half used, or a pace that would use it all in 30 days: the same limits as WonderApps' check of its other apps. */
const USED = 50;
const PACE = 100;
const run = promisify(execFile);

const args = ["-y", "vercel@latest", "billing", "usage", "--json", "--breakdown", "daily", "--scope", SCOPE];
// A cloud session's proxy puts the real token in; the command only needs to find one set.
const env = { ...process.env, ...(process.env.CLAUDE_CODE_REMOTE && !process.env.VERCEL_TOKEN ? { VERCEL_TOKEN: "0".repeat(24) } : {}) };
const { stdout } = await run("npx", args, { env, maxBuffer: 20_000_000 });
const usage = JSON.parse(stdout.slice(stdout.indexOf("{")));

let high = false;
console.log(`Vercel ${usage.plan}, the 30 days to ${usage.period.to.slice(0, 10)}`);
for (const a of usage.allowances) {
  // Whole days only: today isn't over.
  const week = a.periods.slice(-8, -1);
  const pace = week.length ? ((week.reduce((n, d) => n + d.used, 0) / week.length) * 30 * 100) / a.included : 0;
  const warn = a.percentUsed >= USED || pace >= PACE;
  high ||= warn;
  console.log(`${warn ? "LOOK" : "ok  "} ${a.name.padEnd(22)} ${a.used.toFixed(2)} of ${a.included} ${a.unit} (${a.percentUsed.toFixed(0)}%); at the last 7 days' pace ${pace.toFixed(0)}%`);
}
const by = (product) => new Map(usage.allowances.find((a) => a.product === product)?.periods.map((d) => [d.periodKey, d.used]));
const calls = by("function-invocations");
console.log("\nDay          CPU seconds   function calls");
for (const [day, hours] of [...by("active-cpu")].slice(-10)) console.log(`${day}   ${String(Math.round(hours * 3600)).padStart(9)}   ${String(calls.get(day) ?? 0).padStart(14)}`);
process.exitCode = high ? 1 : 0;
