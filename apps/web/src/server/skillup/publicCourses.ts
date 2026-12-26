import { cache } from "react";
import type { Course } from "@/domain/skills/courses";
import { lessonsOf } from "@/domain/skills/courses";
import { playerUrl, publicCoursePath, type CourseVideos } from "@/domain/skills/courseVideos";
import { sharedPicture } from "@/components/skillup/share";
import { coursesOpenToAll } from "./catalogue";

/**
 * The courses with a public page (`/courses/<slug>`): those every member sees, as the admin set them. It throws when the
 * settings can't be read, so a search engine is told to come back, not that the courses are gone.
 */
export const publicCourses = cache(async (): Promise<Course[]> => {
  const courses = await coursesOpenToAll();
  if (!courses) throw new Error("Course settings can't be read");
  return courses;
});

/** A lesson's picture for search engines: our thumbnail, or YouTube's own. */
export const videoPicture = (course: Course, lesson: Parameters<typeof sharedPicture>[1], video: string, site: URL) => {
  const own = sharedPicture(course, lesson);
  return own ? new URL(own, site).href : `https://i.ytimg.com/vi/${video}/hqdefault.jpg`;
};

/** What a search engine reads: the course, and each video on its page. No price, rating or count: only what the page shows. */
export function courseJsonLd(course: Course, videos: CourseVideos | undefined, site: URL, provider: string) {
  const url = new URL(publicCoursePath(course), site).href;
  return {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "Course", "@id": url, url, name: course.title, description: course.summary, inLanguage: "en", provider: { "@type": "Organization", name: provider, sameAs: site.origin } },
      ...lessonsOf(course).flatMap((l) => {
        const v = videos?.lessons[l.id];
        return v ? [{ "@type": "VideoObject", name: `${l.title} (${course.title}, ${l.id})`, description: l.goal, thumbnailUrl: videoPicture(course, l, v.id, site), uploadDate: v.date, embedUrl: playerUrl(v.id), isPartOf: { "@id": url } }] : [];
      }),
    ],
  };
}
