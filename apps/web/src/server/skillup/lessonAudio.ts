/**
 * The sound of a lesson's video as a file of its own (WJ-1067). A phone pauses anything with a picture when it locks or
 * the learner opens another app; it lets sound carry on. The AAC sound is copied out of the MP4 as it is, never
 * re-encoded, into a small MP4 with that one track. It reads the plain (not fragmented) MP4s our courses are saved as.
 */
interface Box {
  type: string;
  /** The box with its header. */
  start: number;
  body: number;
  end: number;
}

function boxes(b: Buffer, from: number, to: number): Box[] {
  const out: Box[] = [];
  let at = from;
  while (at + 8 <= to) {
    let size = b.readUInt32BE(at);
    let head = 8;
    if (size === 1) {
      if (at + 16 > to) break;
      size = Number(b.readBigUInt64BE(at + 8));
      head = 16;
    } else if (size === 0) size = to - at;
    if (size < head || at + size > to) break;
    out.push({ type: b.toString("latin1", at + 4, at + 8), start: at, body: at + head, end: at + size });
    at += size;
  }
  return out;
}

const inside = (b: Buffer, box: Box) => boxes(b, box.body, box.end);
const find = (b: Buffer, box: Box, ...path: string[]): Box | undefined => path.reduce<Box | undefined>((at, type) => at && inside(b, at).find((x) => x.type === type), box);
function pack(type: string, ...parts: Buffer[]): Buffer {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(8 + parts.reduce((n, p) => n + p.length, 0), 0);
  head.write(type, 4, "latin1");
  return Buffer.concat([head, ...parts]);
}
const words = (...n: number[]) => {
  const b = Buffer.alloc(n.length * 4);
  n.forEach((x, i) => b.writeUInt32BE(x, i * 4));
  return b;
};

/** Where each piece of the sound lies in the file. */
function pieces(b: Buffer, stbl: Box): { ranges: [number, number][]; count: number } | null {
  const get = (type: string) => find(b, stbl, type);
  const [stsz, stsc, stco, co64] = [get("stsz"), get("stsc"), get("stco"), get("co64")];
  const offsets = stco ?? co64;
  if (!stsz || !stsc || !offsets) return null;
  const same = b.readUInt32BE(stsz.body + 4);
  const count = b.readUInt32BE(stsz.body + 8);
  const chunks = b.readUInt32BE(offsets.body + 4);
  const runs = b.readUInt32BE(stsc.body + 4);
  if (!count || !chunks || !runs) return null;
  const ranges: [number, number][] = [];
  let sample = 0;
  let run = 0;
  for (let c = 0; c < chunks && sample < count; c++) {
    while (run + 1 < runs && b.readUInt32BE(stsc.body + 8 + (run + 1) * 12) <= c + 1) run++;
    const each = b.readUInt32BE(stsc.body + 8 + run * 12 + 4);
    const from = stco ? b.readUInt32BE(offsets.body + 8 + c * 4) : Number(b.readBigUInt64BE(offsets.body + 8 + c * 8));
    let size = 0;
    for (let i = 0; i < each && sample < count; i++, sample++) size += same || b.readUInt32BE(stsz.body + 12 + sample * 4);
    if (from + size > b.length) return null;
    ranges.push([from, from + size]);
  }
  return sample === count ? { ranges, count } : null;
}

/** The sound-only MP4, or null when this file has no sound we can copy. */
export function soundOf(film: Buffer): Buffer | null {
  try {
    const top = boxes(film, 0, film.length);
    const moov = top.find((x) => x.type === "moov");
    if (!moov) return null;
    const trak = inside(film, moov).find((x) => {
      const hdlr = x.type === "trak" && find(film, x, "mdia", "hdlr");
      return hdlr && film.toString("latin1", hdlr.body + 8, hdlr.body + 12) === "soun";
    });
    const stbl = trak && find(film, trak, "mdia", "minf", "stbl");
    const found = stbl && pieces(film, stbl);
    if (!trak || !found) return null;
    const sound = Buffer.concat(found.ranges.map(([from, to]) => film.subarray(from, to)));

    // The same boxes, with the sample table pointing at one run of sound.
    const table = (offset: number) => (box: Box): Buffer[] => {
      if (box.type === "stsc") return [pack("stsc", words(0, 1, 1, found.count, 1))];
      if (box.type === "stco" || box.type === "co64") return [pack("stco", words(0, 1, offset))];
      return ["stsd", "stts", "stsz"].includes(box.type) ? [film.subarray(box.start, box.end)] : [];
    };
    const track = (offset: number, box: Box): Buffer => {
      if (box.type === "stbl") return pack("stbl", ...inside(film, box).flatMap(table(offset)));
      if (["trak", "mdia", "minf"].includes(box.type)) return pack(box.type, ...inside(film, box).map((x) => track(offset, x)));
      return film.subarray(box.start, box.end);
    };
    const mvhd = inside(film, moov).find((x) => x.type === "mvhd");
    const tkhd = find(film, trak, "tkhd");
    if (!mvhd || !tkhd) return null;
    const head = Buffer.from(film.subarray(mvhd.start, mvhd.end));
    // The film's length is its longest track's; this file's is its sound's.
    if (film[mvhd.body] === 0 && film[tkhd.body] === 0) head.writeUInt32BE(film.readUInt32BE(tkhd.body + 20), mvhd.body - mvhd.start + 16);
    const ftyp = pack("ftyp", Buffer.from("M4A ", "latin1"), words(0), Buffer.from("M4A mp42isom", "latin1"));
    const build = (offset: number) => pack("moov", head, track(offset, trak));
    const start = ftyp.length + build(0).length + 8;
    return Buffer.concat([ftyp, build(start), pack("mdat", sound)]);
  } catch {
    return null;
  }
}
