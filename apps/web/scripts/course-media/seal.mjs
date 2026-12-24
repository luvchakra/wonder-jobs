/**
 * Seals a folder of course files for the upload branch:
 *   node seal.mjs <folder with <course>/<file>> <output folder> [--replace] [--key <public key>]
 * `--replace` lets the upload replace files that are already in the bucket with other contents.
 */
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { parseArgs } from "node:util";
import { seal } from "./box.mjs";
import { PATH } from "./upload.mjs";

const { values, positionals } = parseArgs({ allowPositionals: true, options: { replace: { type: "boolean" }, key: { type: "string" } } });
const [from, to] = positionals;
if (!from || !to) throw new Error("Say which folder to seal, and where to put the sealed files");
const key = values.key ?? readFileSync(new URL("./public-key.txt", import.meta.url), "utf8").trim();
const paths = readdirSync(from, { recursive: true }).filter((p) => statSync(join(from, p)).isFile()).sort();
const odd = paths.filter((p) => !PATH.test(p));
if (odd.length) throw new Error(`Not <course>/<file> with plain characters: ${odd.join(", ")}`);
let bytes = 0;
for (const p of paths) {
  const data = readFileSync(join(from, p));
  mkdirSync(dirname(join(to, p)), { recursive: true });
  writeFileSync(join(to, `${p}.box`), seal(key, p, data));
  bytes += data.length;
}
if (values.replace) writeFileSync(join(to, "REPLACE"), `${paths.join("\n")}\n`);
console.log(`${paths.length} files sealed, ${Math.round(bytes / 2 ** 20)} MB`);
