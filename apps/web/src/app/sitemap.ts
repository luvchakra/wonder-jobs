import type { MetadataRoute } from "next";
import { lessonsOf } from "@/domain/skills/courses";
import { playerUrl, publicCoursePath, videosOf } from "@/domain/skills/courseVideos";
import { siteUrl } from "@/lib/siteUrl";
import { publicCourses, videoPicture } from "@/server/skillup/publicCourses";

export const runtime = "nodejs";
// Admin → Courses decides which courses are listed, so it is made when it's asked for.
export const dynamic = "force-dynamic";

const PAGES = ["/", "/courses", "/features", "/extension", "/api-reference", "/about", "/contact", "/careers", "/security", "/privacy", "/terms", "/cookies"];
/** Next.js writes a video's words into the XML as they are. */
const xml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** sitemap.xml: the public pages and every public course, with its videos. Members' own pages (portfolios) are never listed. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const site = siteUrl();
  return [
    ...PAGES.map((p) => ({ url: new URL(p, site).href })),
    ...(await publicCourses()).map((c) => {
      const videos = videosOf(c);
      return {
        url: new URL(publicCoursePath(c), site).href,
        ...(videos && {
          videos: lessonsOf(c).flatMap((l) => {
            const v = videos.lessons[l.id];
            return v ? [{ title: xml(l.title), description: xml(l.goal), thumbnail_loc: videoPicture(c, l, v.id, site), player_loc: playerUrl(v.id), publication_date: v.date }] : [];
          }),
        }),
      };
    }),
  ];
}
