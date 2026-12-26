/**
 * A QR code for a short web address (byte mode, error level M, versions 1 to 6: up to 106 bytes), so a printed
 * portfolio leads back to its live page. Follows ISO/IEC 18004; `qr.test.ts` holds a code checked with a separate reader.
 */
const SPEC: Record<number, { data: number; ecc: number; blocks: number; align: number }> = {
  1: { data: 16, ecc: 10, blocks: 1, align: 0 },
  2: { data: 28, ecc: 16, blocks: 1, align: 18 },
  3: { data: 44, ecc: 26, blocks: 1, align: 22 },
  4: { data: 64, ecc: 18, blocks: 2, align: 26 },
  5: { data: 86, ecc: 24, blocks: 2, align: 30 },
  6: { data: 108, ecc: 16, blocks: 4, align: 34 },
};

function times(a: number, b: number): number {
  let z = 0;
  for (let i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d);
    z ^= ((b >>> i) & 1) * a;
  }
  return z & 255;
}
function divisor(degree: number): number[] {
  const out = Array<number>(degree).fill(0);
  out[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < degree; j++) {
      out[j] = times(out[j], root);
      if (j + 1 < degree) out[j] ^= out[j + 1];
    }
    root = times(root, 2);
  }
  return out;
}
function remainder(data: number[], div: number[]): number[] {
  const out = div.map(() => 0);
  for (const b of data) {
    const f = b ^ out.shift()!;
    out.push(0);
    div.forEach((d, i) => (out[i] ^= times(d, f)));
  }
  return out;
}

function codewords(bytes: Uint8Array, v: number): number[] {
  const { data, ecc, blocks } = SPEC[v];
  const bits: number[] = [];
  const put = (n: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((n >>> i) & 1);
  };
  put(4, 4);
  put(bytes.length, 8);
  bytes.forEach((b) => put(b, 8));
  put(0, Math.min(4, data * 8 - bits.length));
  while (bits.length % 8) bits.push(0);
  const all: number[] = [];
  for (let i = 0; i < bits.length; i += 8) all.push(parseInt(bits.slice(i, i + 8).join(""), 2));
  for (let pad = 0xec; all.length < data; pad ^= 0xec ^ 0x11) all.push(pad);
  const size = data / blocks;
  const div = divisor(ecc);
  const parts = Array.from({ length: blocks }, (_, i) => all.slice(i * size, (i + 1) * size));
  const checks = parts.map((p) => remainder(p, div));
  const out: number[] = [];
  for (let i = 0; i < size; i++) for (const p of parts) out.push(p[i]);
  for (let i = 0; i < ecc; i++) for (const c of checks) out.push(c[i]);
  return out;
}

const MASKS: ((x: number, y: number) => boolean)[] = [
  (x, y) => (x + y) % 2 === 0,
  (_x, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

function penalty(m: boolean[][]): number {
  const n = m.length;
  let p = 0;
  let dark = 0;
  for (const flip of [false, true]) {
    for (let y = 0; y < n; y++) {
      const row = Array.from({ length: n }, (_, x) => (flip ? m[x][y] : m[y][x]));
      let run = 1;
      for (let x = 1; x <= n; x++) {
        if (x < n && row[x] === row[x - 1]) run++;
        else {
          if (run >= 5) p += run - 2;
          run = 1;
        }
      }
      const s = row.map(Number).join("");
      for (const bad of ["10111010000", "00001011101"]) for (let i = s.indexOf(bad); i >= 0; i = s.indexOf(bad, i + 1)) p += 40;
    }
  }
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      if (m[y][x]) dark++;
      if (x && y && m[y][x] === m[y - 1][x] && m[y][x] === m[y][x - 1] && m[y][x] === m[y - 1][x - 1]) p += 3;
    }
  return p + Math.floor(Math.abs((dark * 20) / (n * n) - 10)) * 10;
}

/** The code as rows of dark squares, without its quiet border; null when the address is too long. */
export function qrOf(text: string): boolean[][] | null {
  const bytes = new TextEncoder().encode(text);
  const v = [1, 2, 3, 4, 5, 6].find((x) => bytes.length <= SPEC[x].data - 2);
  if (!v) return null;
  const n = 17 + 4 * v;
  const m = Array.from({ length: n }, () => Array<boolean>(n).fill(false));
  const fixed = Array.from({ length: n }, () => Array<boolean>(n).fill(false));
  const set = (x: number, y: number, dark: boolean) => {
    if (x < 0 || y < 0 || x >= n || y >= n) return;
    m[y][x] = dark;
    fixed[y][x] = true;
  };
  for (let i = 0; i < n; i++) {
    set(6, i, i % 2 === 0);
    set(i, 6, i % 2 === 0);
  }
  for (const [cx, cy] of [[3, 3], [n - 4, 3], [3, n - 4]])
    for (let dy = -4; dy <= 4; dy++)
      for (let dx = -4; dx <= 4; dx++) {
        const d = Math.max(Math.abs(dx), Math.abs(dy));
        set(cx + dx, cy + dy, d !== 2 && d !== 4);
      }
  const a = SPEC[v].align;
  if (a) for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(a + dx, a + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  const format = (mask: number) => {
    // Level M is 00, so the five bits are the mask alone.
    let rem = mask;
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    const bits = ((mask << 10) | rem) ^ 0x5412;
    const bit = (i: number) => ((bits >>> i) & 1) === 1;
    for (let i = 0; i <= 5; i++) set(8, i, bit(i));
    set(8, 7, bit(6));
    set(8, 8, bit(7));
    set(7, 8, bit(8));
    for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) set(n - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) set(8, n - 15 + i, bit(i));
    set(8, n - 8, true);
  };
  format(0);
  const words = codewords(bytes, v);
  let i = 0;
  for (let right = n - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let k = 0; k < n; k++)
      for (let j = 0; j < 2; j++) {
        const x = right - j;
        const y = ((right + 1) & 2) === 0 ? n - 1 - k : k;
        if (!fixed[y][x] && i < words.length * 8) {
          m[y][x] = ((words[i >>> 3] >>> (7 - (i & 7))) & 1) === 1;
          i++;
        }
      }
  }
  const flip = (mask: number) => {
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!fixed[y][x] && MASKS[mask](x, y)) m[y][x] = !m[y][x];
  };
  let best = 0;
  let least = Infinity;
  for (let k = 0; k < 8; k++) {
    flip(k);
    format(k);
    const p = penalty(m);
    if (p < least) [best, least] = [k, p];
    flip(k);
  }
  flip(best);
  format(best);
  return m;
}
