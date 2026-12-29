import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, ChevronRight } from "lucide-react";
import { MarketingNav } from "@/components/landing/MarketingNav";
import { MarketingFooter } from "@/components/landing/Sections";
import { CourseCover } from "@/components/skillup/CourseCard";
import { Price } from "@/components/skillup/Price";
import { PublicLessons } from "@/components/skillup/public/PublicLessons";
import { SKILL_UP_SHARE, shareId, sharedHref } from "@/components/skillup/share";
import { brandName } from "@/domain/platform/brand";
import { levelLabel } from "@/domain/skills/courseCatalogue";
import { courseLength, relatedCourses, requirementsOf, whoFor } from "@/domain/skills/coursePage";
import { seriesOf } from "@/domain/skills/courseSeries";
import { courseKind, lessonsOf, type Course } from "@/domain/skills/courses";
import { publicCoursePath, videosOf } from "@/domain/skills/courseVideos";
import { publicPath } from "@/wonderworks/listing/share";
import { siteUrl } from "@/lib/siteUrl";
import { loadBrand } from "@/server/platform/brand";
import { courseJsonLd, publicCourses } from "@/server/skillup/publicCourses";

export const runtime = "nodejs";
// Kept, the same for everyone; remade when an admin changes a course (server/skillup/catalogue.ts) and every hour, for sales that end.
export const revalidate = 3600;

/** Each course's page is made when it's first asked for, then kept. */
export const generateStaticParams = (): { slug: string }[] => [];

type Props = { params: Promise<{ slug: string }> };

const kindOf = (c: Course) => {
  const kind = `${c.offer ? "" : "free "}${{ read: "written ", watch: "video ", both: "" }[courseKind(c)]}course`;
  return kind[0].toUpperCase() + kind.slice(1);
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const course = (await publicCourses()).find((c) => c.slug === slug);
  if (!course) return { title: "Course not found", robots: { index: false } };
  const brand = await loadBrand();
  const kind = kindOf(course);
  const title = `${course.title}: ${kind[0].toLowerCase()}${kind.slice(1)}`;
  const description = `${course.summary} ${lessonsOf(course).length} lessons, ${courseLength(course)}, ${levelLabel(course.level).toLowerCase()} level.`;
  const images = [{ url: `${publicPath(SKILL_UP_SHARE, shareId(course))}/opengraph-image`, width: 1200, height: 630 }];
  return { title, description, alternates: { canonical: publicCoursePath(course) }, openGraph: { title, description, type: "website", siteName: brandName(brand), url: publicCoursePath(course), images }, twitter: { card: "summary_large_image", title, description, images } };
}

const H2 = "text-[20px] font-semibold tracking-tight text-ink";

/**
 * A course's page for anyone, and for search engines (owner, 2026-12-26: a public page for each course with its videos).
 * Only a course every member may see. Lessons on our YouTube channel play here; the rest, and keeping one's place, need
 * a free account. Someone signed in goes straight on to the course: sign-up sends them there.
 */
export default async function PublicCoursePage({ params }: Props) {
  const { slug } = await params;
  const courses = await publicCourses();
  const course = courses.find((c) => c.slug === slug);
  if (!course) notFound();
  const brand = await loadBrand();
  const videos = videosOf(course);
  const next = encodeURIComponent(sharedHref(course));
  const paid = course.offer;
  const others = [...seriesOf(course, courses).filter((c) => c.slug !== slug), ...relatedCourses(course, courses, 4)];
  return (
    <div className="bg-white text-ink">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(courseJsonLd(course, videos, siteUrl(), brandName(brand))).replace(/</g, "\\u003c") }} />
      <MarketingNav />
      <main id="main" className="mx-auto max-w-3xl px-4 pb-20 pt-24 sm:px-6">
        <nav aria-label="Breadcrumb">
          <ol className="flex flex-wrap items-center gap-x-1.5 text-[13px] font-medium text-ink-3">
            <li>
              <Link href="/courses" className="inline-flex min-h-8 items-center hover:text-ink">
                Courses
              </Link>
            </li>
            <li className="flex items-center gap-1.5">
              <ChevronRight className="size-3.5" aria-hidden /> {course.area}
            </li>
          </ol>
        </nav>
        <h1 className="mt-2 text-[30px] font-semibold leading-tight tracking-tight md:text-[38px]">{course.title}</h1>
        <p className="mt-2 text-[16px] leading-relaxed text-ink-2">{course.summary}</p>
        <p className="mt-2 text-[14px] text-ink-3">
          {kindOf(course)} · {levelLabel(course.level)} · {lessonsOf(course).length} lessons · {courseLength(course)}
        </p>
        {paid && <Price offer={paid} large className="mt-3" />}
        <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
          <Link href={`/sign-up?next=${next}`} className="wj-gradient-bg wj-press inline-flex h-12 items-center justify-center gap-2 rounded-[12px] px-6 text-[15px] font-semibold text-white shadow-brand hover:brightness-105">
            {paid ? "See the course" : "Start free"} <ArrowRight className="size-4" aria-hidden />
          </Link>
          <p className="text-[13px] text-ink-3">{videos ? "Or watch below. A free account keeps your place." : "You need a free account."}</p>
        </div>

        <div className="mt-7">
          {!videos && (
            <div className="overflow-hidden rounded-[16px]">
              <CourseCover course={course} />
            </div>
          )}
          <PublicLessons course={course} videos={videos} />
        </div>
        {videos && (
          <p className="mt-4 text-[13px] text-ink-3">
            The narration is computer-generated, and the people and companies in the examples are invented.{" "}
            <a href={`https://www.youtube.com/playlist?list=${videos.playlist}`} className="font-semibold text-brand-600 hover:underline">
              Open the playlist on YouTube
            </a>
          </p>
        )}

        {course.skills.length > 0 && (
          <section className="mt-9" aria-labelledby="skills">
            <h2 id="skills" className={H2}>
              Skills it teaches
            </h2>
            <p className="mt-2 text-[15px] leading-relaxed text-ink-2">{course.skills.join(", ")}</p>
          </section>
        )}
        <section className="mt-9" aria-labelledby="before">
          <h2 id="before" className={H2}>
            Before you start
          </h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-[15px] leading-relaxed text-ink-2">
            <li>{whoFor(course)}</li>
            {requirementsOf(course, courses).map((r) => (
              <li key={r.text}>
                {r.text}{" "}
                {r.course && (
                  <Link href={publicCoursePath(r.course)} className="font-semibold text-brand-600 hover:underline">
                    {r.course.title}
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </section>
        {others.length > 0 && (
          <section className="mt-9" aria-labelledby="more">
            <h2 id="more" className={H2}>
              Related courses
            </h2>
            <ul className="mt-2 divide-y divide-line">
              {others.map((c) => (
                <li key={c.slug}>
                  <Link href={publicCoursePath(c)} className="block py-3 hover:underline">
                    <span className="block text-[15px] font-semibold text-ink">{c.title}</span>
                    <span className="mt-0.5 block text-[13.5px] leading-snug text-ink-3">{c.summary}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
      <MarketingFooter />
    </div>
  );
}
