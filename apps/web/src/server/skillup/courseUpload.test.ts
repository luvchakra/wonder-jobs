import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { COURSE_MEDIA_BUCKET, COURSE_MEDIA_ORIGIN } from "@/domain/skills/courseMedia";
import { signedUrl } from "./courseMedia";
import { keyPairFrom, open, seal } from "../../../scripts/course-media/box.mjs";
import { BUCKET, ORIGIN, bucket, sign } from "../../../scripts/course-media/bucket.mjs";
import { upload } from "../../../scripts/course-media/upload.mjs";

const pair = keyPairFrom("test-secret");
const keys = { id: "id", secret: "test-secret" };
const md5 = (b: Buffer | string) => createHash("md5").update(b).digest("hex");

/** A stand-in bucket over HTTP: lists two files a page and honours If-None-Match, as R2 does. */
let files: Map<string, Buffer>;
let calls: string[];
let server: Server;
let store: ReturnType<typeof bucket>;
let dir: string;

beforeEach(async () => {
  files = new Map();
  calls = [];
  dir = mkdtempSync(join(tmpdir(), "course-media-"));
  server = createServer(async (req, res) => {
    const url = new URL(req.url!, "http://x");
    const path = decodeURIComponent(url.pathname).slice(`/${BUCKET}/`.length);
    calls.push(`${req.method} ${path}`);
    if (req.method === "PUT") {
      if (req.headers["if-none-match"] === "*" && files.has(path)) return res.writeHead(412).end();
      const body: Buffer[] = [];
      for await (const c of req) body.push(c as Buffer);
      files.set(path, Buffer.concat(body));
      return res.end();
    }
    if (path) return res.end(files.get(path));
    const from = Number(url.searchParams.get("continuation-token") ?? 0);
    const all = [...files].sort();
    const page = all.slice(from, from + 2).map(([k, v]) => `<Contents><Key>${k}</Key><ETag>&quot;${md5(v)}&quot;</ETag><Size>${v.length}</Size></Contents>`);
    const more = from + 2 < all.length;
    res.end(`<R><IsTruncated>${more}</IsTruncated>${page.join("")}${more ? `<NextContinuationToken>${from + 2}</NextContinuationToken>` : ""}</R>`);
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  store = bucket(keys, { origin: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, wait: 1 });
});
afterEach(() => {
  server.close();
  rmSync(dir, { recursive: true, force: true });
});

function put(path: string, text: string) {
  mkdirSync(join(dir, path, ".."), { recursive: true });
  writeFileSync(join(dir, `${path}.box`), seal(pair.publicKey, path, Buffer.from(text)));
}

describe("course file boxes", () => {
  it("open only with the matching key, at the path they were sealed for", () => {
    const box = seal(pair.publicKey, "a/study.json", Buffer.from("the answers"));
    expect(box.includes("the answers")).toBe(false);
    expect(open(pair, "a/study.json", box).toString()).toBe("the answers");
    expect(() => open(pair, "b/study.json", box)).toThrow("can't be opened");
    expect(() => open(keyPairFrom("other"), "a/study.json", box)).toThrow("can't be opened");
    expect(() => open(pair, "a/study.json", Buffer.from("plain"))).toThrow("not a sealed file");
  });

  it("are made by the kit's command", () => {
    const from = join(dir, "from");
    mkdirSync(join(from, "a"), { recursive: true });
    writeFileSync(join(from, "a/1-1.vtt"), "WEBVTT");
    execFileSync("node", [resolve("scripts/course-media/seal.mjs"), from, join(dir, "to"), "--replace", "--key", pair.publicKey]);
    expect(open(pair, "a/1-1.vtt", readFileSync(join(dir, "to/a/1-1.vtt.box"))).toString()).toBe("WEBVTT");
    expect(readFileSync(join(dir, "to/REPLACE"), "utf8")).toBe("a/1-1.vtt\n");
  });
});

describe("course uploads", () => {
  it("go to the bucket the app reads, signed the same way", () => {
    expect([ORIGIN, BUCKET]).toEqual([COURSE_MEDIA_ORIGIN, COURSE_MEDIA_BUCKET]);
    const now = new Date("2026-12-24T10:00:00Z");
    expect(sign(keys, "GET", "a/1-1.mp4", { now, seconds: 60 })).toBe(signedUrl(keys, "a/1-1.mp4", { now, seconds: 60 }));
  });

  it("add new files and leave the rest of the bucket alone", async () => {
    for (const n of [1, 2, 3, 4, 5]) files.set(`old/${n}.mp4`, Buffer.from(`old ${n}`));
    put("old/5.mp4", "old 5");
    put("new/1-1.mp4", "film");
    expect(await upload(dir, pair, store)).toEqual({ added: 1, replaced: 0, same: 1, total: 6, bytes: 29 });
    expect(files.get("new/1-1.mp4")!.toString()).toBe("film");
    expect(calls.filter((c) => c.startsWith("PUT"))).toEqual(["PUT new/1-1.mp4"]);
  });

  it("write nothing when a file would change one in the bucket, unless it's listed to be replaced", async () => {
    files.set("a/study.json", Buffer.from("first"));
    put("a/study.json", "second");
    put("a/1-1.mp4", "film");
    await expect(upload(dir, pair, store)).rejects.toThrow("Nothing was uploaded");
    expect(calls.some((c) => c.startsWith("PUT"))).toBe(false);
    writeFileSync(join(dir, "REPLACE"), "a/study.json\n");
    expect(await upload(dir, pair, store)).toEqual({ added: 1, replaced: 1, same: 0, total: 2, bytes: 10 });
    expect(files.get("a/study.json")!.toString()).toBe("second");
  });

  it("write nothing when the bucket would go over its limit", async () => {
    files.set("old/1.mp4", Buffer.from("12345"));
    put("new/1-1.mp4", "678901");
    await expect(upload(dir, pair, store, { max: 10 })).rejects.toThrow("over its limit");
    expect(calls.some((c) => c.startsWith("PUT"))).toBe(false);
    expect(await upload(dir, pair, store, { max: 11 })).toMatchObject({ added: 1, bytes: 11 });
  });

  it("refuse a branch that holds an unsealed file", async () => {
    mkdirSync(join(dir, "a"));
    writeFileSync(join(dir, "a/study.json"), "answers");
    await expect(upload(dir, pair, store)).rejects.toThrow("only sealed course files");
  });

  it("with no files only check the bucket", async () => {
    expect(await upload(join(dir, "none"), pair, store)).toEqual({ added: 0, replaced: 0, same: 0, total: 0, bytes: 0 });
  });
});
