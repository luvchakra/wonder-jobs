import type { Metadata } from "next";
import Link from "next/link";
import { MarketingNav } from "@/components/landing/MarketingNav";
import { MarketingFooter } from "@/components/landing/Sections";
import { CourseCover } from "@/components/skillup/CourseCard";
import { levelLabel } from "@/domain/skills/courseCatalogue";
import { courseLength } from "@/domain/skills/coursePage";
import { lessonsOf, type Course } from "@/domain/skills/courses";
import { publicCoursePath } from "@/domain/skills/courseVideos";
import { brandMetadata } from "@/server/platform/brandMetadata";
import { publicCourses } from "@/server/skillup/publicCourses";

export const runtime = "nodejs";
// Kept, the same for everyone; remade when an admin changes a course (server/skillup/catalogue.ts) and every hour, for sales that end.
export const revalidate = 3600;

const META: Metadata = { title: "Online courses", description: "Short courses by WonderWorks in AI, data, cloud, cybersecurity, software, business, finance and communication, from beginner to advanced.", alternates: { canonical: "/courses" } };
export const generateMetadata = () => brandMetadata(META);

/** Every course anyone may see, by subject: the way in to their public pages for visitors and search engines. */
export default async function PublicCoursesPage() {
  const areas = new Map<string, Course[]>();
  for (const c of await publicCourses()) areas.set(c.area, [...(areas.get(c.area) ?? []), c]);
  const id = (area: string) => area.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  return (
    <div className="bg-white text-ink">
      <MarketingNav />
      <main id="main" className="mx-auto max-w-6xl px-4 pb-20 pt-24 sm:px-6">
        <h1 className="text-[32px] font-semibold leading-tight tracking-tight md:text-[42px]">Courses</h1>
        <p className="mt-2 max-w-2xl text-[16px] text-ink-2">Short lessons by WonderWorks, from beginner to advanced. Pick a subject.</p>
        {areas.size === 0 && <p className="mt-8 text-[15px] text-ink-2">No courses are open right now.</p>}
        <nav aria-label="Subjects" className="mt-5">
          <ul className="flex flex-wrap gap-2">
            {[...areas.keys()].map((a) => (
              <li key={a}>
                <a href={`#${id(a)}`} className="inline-flex min-h-10 items-center rounded-full border border-line bg-surface-2 px-3.5 text-[13.5px] text-ink-2 hover:text-ink">
                  {a}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        {[...areas].map(([area, courses]) => (
          <section key={area} id={id(area)} className="scroll-mt-20 pt-10" aria-labelledby={`${id(area)}-title`}>
            <h2 id={`${id(area)}-title`} className="text-[22px] font-semibold tracking-tight">
              {area}
            </h2>
            <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {courses.map((c) => (
                <li key={c.slug}>
                  <Link href={publicCoursePath(c)} prefetch={false} className="group flex h-full flex-col overflow-hidden rounded-[16px] border border-line bg-surface transition-shadow hover:shadow-md">
                    <CourseCover course={c} />
                    <span className="flex flex-1 flex-col gap-1.5 p-3.5">
                      <span className="text-[15px] font-semibold leading-snug text-ink group-hover:text-brand-700">{c.title}</span>
                      <span className="text-[13px] leading-snug text-ink-3">{c.summary}</span>
                      <span className="mt-auto pt-1 text-[12px] text-ink-3">
                        {levelLabel(c.level)} · {lessonsOf(c).length} lessons · {courseLength(c)}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </main>
      <MarketingFooter />
    </div>
  );
}
