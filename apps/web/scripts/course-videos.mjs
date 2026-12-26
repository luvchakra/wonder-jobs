/**
 * Brings `src/content/courseVideos.json` up to date with the WonderWorks YouTube channel, so each course's public page
 * (`/courses/<slug>`) plays the videos that are there. Run it after an upload, then commit the file:
 *
 *   node scripts/course-videos.mjs [<playlist id> ...]
 *
 * It reads only public pages, needs no key and writes nothing to YouTube. A playlist is a course when it has the course's
 * name; a video is a lesson by the number in its title. Playlists already in the file are always read again; name a
 * playlist's id when the channel's page (which lists about the 30 newest) leaves it out.
 */
import { readFile, writeFile } from "node:fs/promises";

const CHANNEL = "UCDTsOq01XoXq1PHUnSa5Yxw";
/** Playlists whose name isn't the course's title in courses.ts. */
const NAMED = { "IAM Foundations": "iam-season-1" };
const FILE = new URL("../src/content/courseVideos.json", import.meta.url);
const COURSES = new URL("../src/server/skillup/courses.ts", import.meta.url);

const get = async (url) => {
  const r = await fetch(url, { headers: { "accept-language": "en" }, signal: AbortSignal.timeout(30_000) });
  if (!r.ok) throw new Error(`${r.status} from ${url}`);
  return r.text();
};
const plain = (s) => s.replace(/&(amp|lt|gt|quot|#39);/g, (_, e) => ({ amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'" })[e]);
const tag = (xml, name) => plain(new RegExp(`<${name}>([^<]*)</${name}>`).exec(xml)?.[1] ?? "");

const slugs = new Map(Object.entries(NAMED));
for (const m of (await readFile(COURSES, "utf8")).matchAll(/^ {4}slug: "([^"]+)",\s+title: "([^"]+)"/gm)) slugs.set(m[2], m[1]);

const before = JSON.parse(await readFile(FILE, "utf8").catch(() => "{}"));
const page = await get(`https://www.youtube.com/channel/${CHANNEL}/playlists`);
const lists = new Set([...Object.values(before).map((c) => c.playlist), ...process.argv.slice(2), ...[...page.matchAll(/"playlistId":"(PL[\w-]+)"/g)].map((m) => m[1])]);

const found = {};
for (const playlist of lists) {
  const [head, ...entries] = (await get(`https://www.youtube.com/feeds/videos.xml?playlist_id=${playlist}`)).split("<entry>");
  const name = tag(head, "title");
  const slug = slugs.get(name);
  if (!head.includes(CHANNEL)) throw new Error(`${playlist} isn't on our channel`);
  if (!slug) {
    console.warn(`Skipped "${name}" (${playlist}): no course has that name.`);
    continue;
  }
  const lessons = {};
  for (const e of entries) {
    // "IAM Foundations 1.1 - Joiners", or "What is an AI agent? | AI Automation Season 2, 1.1".
    const title = tag(e, "title");
    const lesson = /(?:^|\s)(\d\.\d{1,2})$/.exec(title)?.[1] ?? /\s(\d\.\d{1,2}) - /.exec(title)?.[1];
    if (!lesson || lessons[lesson]) throw new Error(`Which lesson of ${slug} is "${title}"?`);
    lessons[lesson] = { id: tag(e, "yt:videoId"), date: tag(e, "published") };
  }
  found[slug] = { playlist, lessons: Object.fromEntries(Object.entries(lessons).sort(([a], [b]) => a.localeCompare(b, "en", { numeric: true }))) };
}
await writeFile(FILE, `${JSON.stringify(Object.fromEntries(Object.entries(found).sort(([a], [b]) => a.localeCompare(b))), null, 1)}\n`);
for (const [slug, c] of Object.entries(found)) console.log(slug, Object.keys(c.lessons).length);
