import type { MetadataRoute } from "next";
import { lessonsOf } from "@/domain/skills/courses";
import { playerUrl, publicCoursePath, videosOf } from "@/domain/skills/courseVideos";
import { findOpenToVisitors, visitorFindHref } from "@/domain/growth/visitorFind";
import { MODULES, isLive } from "@/modules/registry";
import { siteUrl } from "@/lib/siteUrl";
import { publicCourses, videoPicture } from "@/server/skillup/publicCourses";

export const runtime = "nodejs";
// Admin → Courses decides which courses are listed: remade when it changes one (server/skillup/catalogue.ts), and every hour.
export const revalidate = 3600;

const PAGES = ["/", "/courses", "/features", "/extension", "/api-reference", "/about", "/contact", "/careers", "/security", "/privacy", "/terms", "/cookies"];
/** Next.js writes a video's words into the XML as they are. */
const xml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** sitemap.xml: the public pages and every public course, with its videos. Members' own pages (portfolios) are never listed. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const site = siteUrl();
  return [
    ...[...PAGES, ...(findOpenToVisitors() ? MODULES.filter(isLive).map((m) => visitorFindHref(m.id)) : [])].map((p) => ({ url: new URL(p, site).href })),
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
