/**
 * A zip without the files whose names match: their bytes are cut out and the list at its end rewritten, so nothing is
 * unpacked or packed again. For the small, plain zips the course kit makes (no zip64); throws on anything else.
 */
export function zipWithout(zip: Buffer, drop: (name: string) => boolean): Buffer {
  const end = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (end < 0) throw new Error("not a zip");
  const count = zip.readUInt16LE(end + 10);
  const list = zip.readUInt32LE(end + 16);
  if (count === 0xffff || list === 0xffffffff) throw new Error("zip64 isn't read here");
  const entries: { name: string; at: number; record: Buffer }[] = [];
  for (let i = 0, p = list; i < count; i++) {
    if (zip.readUInt32LE(p) !== 0x02014b50) throw new Error("the zip's list is damaged");
    const nameLength = zip.readUInt16LE(p + 28);
    const next = p + 46 + nameLength + zip.readUInt16LE(p + 30) + zip.readUInt16LE(p + 32);
    entries.push({ name: zip.toString("utf8", p + 46, p + 46 + nameLength), at: zip.readUInt32LE(p + 42), record: Buffer.from(zip.subarray(p, next)) });
    p = next;
  }
  entries.sort((a, b) => a.at - b.at);
  const files: Buffer[] = [];
  const records: Buffer[] = [];
  let at = 0;
  entries.forEach((e, i) => {
    if (drop(e.name)) return;
    const bytes = zip.subarray(e.at, entries[i + 1]?.at ?? list);
    e.record.writeUInt32LE(at, 42);
    files.push(bytes);
    records.push(e.record);
    at += bytes.length;
  });
  const directory = Buffer.concat(records);
  const tail = Buffer.from(zip.subarray(end));
  tail.writeUInt16LE(records.length, 8);
  tail.writeUInt16LE(records.length, 10);
  tail.writeUInt32LE(directory.length, 12);
  tail.writeUInt32LE(at, 16);
  return Buffer.concat([...files, directory, tail]);
}
