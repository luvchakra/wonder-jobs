import { deflateRawSync, inflateRawSync, crc32 } from "node:zlib";
import { describe, expect, it } from "vitest";
import { zipWithout } from "./zip";

/** A plain zip, as Python's zipfile makes one. */
function makeZip(files: Record<string, string>): Buffer {
  const locals: Buffer[] = [];
  const list: Buffer[] = [];
  let at = 0;
  for (const [name, text] of Object.entries(files)) {
    const body = Buffer.from(text);
    const packed = deflateRawSync(body);
    const facts = Buffer.alloc(26); // From "version needed" to the extra field's length.
    facts.writeUInt16LE(20, 0);
    facts.writeUInt16LE(8, 4);
    facts.writeUInt32LE(crc32(body), 10);
    facts.writeUInt32LE(packed.length, 14);
    facts.writeUInt32LE(body.length, 18);
    facts.writeUInt16LE(Buffer.byteLength(name), 22);
    const local = Buffer.concat([Buffer.from("PK\x03\x04"), facts, Buffer.from(name), packed]);
    const more = Buffer.alloc(14);
    more.writeUInt32LE(at, 10);
    list.push(Buffer.concat([Buffer.from("PK\x01\x02"), Buffer.from([20, 3]), facts, more, Buffer.from(name)]));
    locals.push(local);
    at += local.length;
  }
  const directory = Buffer.concat(list);
  const end = Buffer.alloc(22);
  end.write("PK\x05\x06", 0, "latin1");
  end.writeUInt16LE(list.length, 8);
  end.writeUInt16LE(list.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(at, 16);
  return Buffer.concat([...locals, directory, end]);
}
/** What unpacking it gives, read from the list at its end as an unzip program does. */
function readZip(zip: Buffer): Record<string, string> {
  const end = zip.length - 22;
  const out: Record<string, string> = {};
  for (let i = 0, p = zip.readUInt32LE(end + 16); i < zip.readUInt16LE(end + 10); i++) {
    const name = zip.toString("utf8", p + 46, p + 46 + zip.readUInt16LE(p + 28));
    const at = zip.readUInt32LE(p + 42);
    if (zip.readUInt32LE(at) !== 0x04034b50) throw new Error(`${name} isn't where the list says`);
    const from = at + 30 + zip.readUInt16LE(at + 26) + zip.readUInt16LE(at + 28);
    out[name] = inflateRawSync(zip.subarray(from, from + zip.readUInt32LE(p + 20))).toString();
    p += 46 + zip.readUInt16LE(p + 28);
  }
  return out;
}

const all = { "Course - Workbook.pdf": "notes ".repeat(500), "Course - Flashcards.pdf": "cards ".repeat(400), "Course - Transcript.pdf": "words ".repeat(300) };
const zip = makeZip(all);

describe("a zip without one of its files", () => {
  it("keeps every other file whole, wherever the dropped one was", () => {
    expect(readZip(zip)).toEqual(all);
    for (const gone of Object.keys(all)) {
      const left = zipWithout(zip, (n) => n === gone);
      expect(readZip(left)).toEqual(Object.fromEntries(Object.entries(all).filter(([k]) => k !== gone)));
      expect(left.includes(Buffer.from(gone))).toBe(false);
    }
  });
  it("leaves a zip without it as it was, and refuses what isn't a zip", () => {
    expect(zipWithout(zip, () => false).equals(zip)).toBe(true);
    expect(() => zipWithout(Buffer.from("no"), () => false)).toThrow();
  });
});
