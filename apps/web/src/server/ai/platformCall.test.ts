import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const SRC = path.resolve(__dirname, "../..");
const files = (fs.readdirSync(SRC, { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f));

describe("the platform's AI key", () => {
  it("is used only through platformComplete, so nothing is spent outside the monthly limit", () => {
    // Everything else may ask whether a model is there, but not read its key.
    const readers = files.filter((f) => {
      const code = fs.readFileSync(path.join(SRC, f), "utf8");
      return /providers\/platform"/.test(code) && /\.apiKey\b/.test(code);
    });
    expect(readers).toEqual(["server/ai/platformCall.ts"]);
  });
});
