import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { OLD_ORIGIN } from "../../../scripts/course-media/bucket.mjs";
import { check, move, newOrigin } from "../../../scripts/course-media/move.mjs";

const md5 = (b: Buffer) => createHash("md5").update(b).digest("hex");

/** A bucket in memory. A path in `parts` has the ETag of a file sent in parts, which isn't its MD5. */
function memory(parts: string[] = []) {
  const files = new Map<string, { data: Buffer; headers: Record<string, string> }>();
  const writes: string[] = [];
  return {
    files,
    writes,
    set: (p: string, text: string, headers = { "content-type": "video/mp4" }) => files.set(p, { data: Buffer.from(text), headers }),
    list: async () => new Map([...files].map(([p, f]) => [p, { etag: parts.includes(p) ? `${md5(f.data)}-2` : md5(f.data), size: f.data.length }])),
    get: async (p: string) => files.get(p)!,
    read: async (p: string) => files.get(p)!.data,
    head: async (p: string) => ({ size: files.get(p)!.data.length, headers: files.get(p)!.headers }),
    put: async (p: string, data: Buffer, { headers }: { headers: Record<string, string> }) => {
      if (files.has(p)) throw new Error("already there");
      writes.push(p);
      files.set(p, { data, headers });
    },
  };
}
let from: ReturnType<typeof memory>;
let to: ReturnType<typeof memory>;
beforeEach(() => {
  from = memory(["a/big.mp4"]);
  to = memory();
  from.set("a/1.mp4", "film");
  from.set("a/big.mp4", "long film");
  from.set("a/study.json", "{}", { "content-type": "application/json" });
});

describe("moving the course bucket", () => {
  it("copies every file with its headers, checks it, and has nothing left to do the second time", async () => {
    expect(await move(from, to)).toEqual({ copied: 3, checked: 3, bytes: 15, extra: 0 });
    expect(to.files.get("a/study.json")!.headers).toEqual({ "content-type": "application/json" });
    expect(await move(from, to)).toMatchObject({ copied: 0, checked: 3 });
    expect(from.writes).toEqual([]);
  });

  it("writes nothing over a file with other contents, over the limit, or from an empty bucket", async () => {
    await expect(move(from, to, { max: 14 })).rejects.toThrow("over its limit");
    to.set("a/big.mp4", "wrong one");
    await expect(move(from, to)).rejects.toThrow("other contents: a/big.mp4");
    await expect(move(memory(), to)).rejects.toThrow("looks empty");
    expect(to.writes).toEqual([]);
  });

  it("says which files don't match", async () => {
    await move(from, to);
    to.set("a/1.mp4", "FILM");
    to.files.delete("a/big.mp4");
    to.files.get("a/study.json")!.headers = { "content-type": "text/plain" };
    await expect(check(from, to)).rejects.toThrow(/3 of 3 files don't match.*a\/1\.mp4 \(contents\).*Missing 1, contents 1, headers 1 \[1 × content-type: application\/json → text\/plain\]/);
  });

  it("accepts the no-cache that Node's fetch adds to an upload, and no other change to it", async () => {
    await move(from, to);
    to.files.get("a/1.mp4")!.headers = { "content-type": "video/mp4", "cache-control": "no-cache" };
    expect(await check(from, to)).toMatchObject({ checked: 3 });
    to.files.get("a/1.mp4")!.headers["cache-control"] = "public";
    await expect(check(from, to)).rejects.toThrow("headers 1 [1 × cache-control: none → public]");
  });

  it("only goes to another account", () => {
    expect(newOrigin(" 0123456789ABCDEF0123456789abcdef ")).toBe("https://0123456789abcdef0123456789abcdef.r2.cloudflarestorage.com");
    expect(() => newOrigin("evil.example/#")).toThrow("Account ID");
    expect(() => newOrigin(new URL(OLD_ORIGIN).host.split(".")[0])).toThrow("old account");
  });
});
