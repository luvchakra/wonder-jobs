import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import nextConfig from "../../../next.config";

const src = join(__dirname, "../..");
const files = readdirSync(src, { recursive: true, encoding: "utf8" }).filter((f) => /\.tsx?$/.test(f) && !f.includes(".test."));
const using = (words: RegExp) => files.filter((f) => words.test(readFileSync(join(src, f), "utf8"))).map((f) => f.replaceAll("\\", "/"));

// sharp is left out of every server function but one (next.config.ts, WJ-1758). Elsewhere a call to it fails on the live
// site only, so a new use must be added there, and here.
describe("the picture library sharp", () => {
  it("is called only by the route it is packed with", () => {
    expect(using(/(?:from|import\(|require\()\s*["']sharp["']/)).toEqual(["server/skillup/share.ts"]);
    expect(using(/\bthumbnailPng\b/).sort()).toEqual(["app/s/[module]/[id]/opengraph-image.tsx", "server/skillup/share.ts"]);
    expect(Object.keys(nextConfig.outputFileTracingIncludes ?? {})).toEqual(["/s/*/*/opengraph-image*"]);
  });

  it("is packed with everything it loads", () => {
    const root = join(src, "../../../node_modules");
    const needs = Object.keys(JSON.parse(readFileSync(join(root, "sharp/package.json"), "utf8")).dependencies);
    const packed = nextConfig.outputFileTracingIncludes?.["/s/*/*/opengraph-image*"].join(" ") ?? "";
    for (const name of needs) expect(packed).toContain(name.replace("@img/", ""));
  });
});
