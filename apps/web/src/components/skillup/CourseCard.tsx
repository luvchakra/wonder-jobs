"use client";
import { useId, useRef } from "react";
import Link from "next/link";
import { Atom, BadgeCheck, Banknote, Bot, BrainCircuit, ChevronLeft, ChevronRight, Cloud, CodeXml, FileLock2, KeyRound, Landmark, Megaphone, Radar, ShieldCheck, TrendingUp, Users, Workflow, type LucideIcon } from "lucide-react";
import { courseMinutes, courseProgress, lessonsOf, thumbnailOf, type Course, type CourseLesson } from "@/domain/skills/courses";
import { levelLabel } from "@/domain/skills/courseCatalogue";
import { courseHref, useWatched } from "@/components/skillup/Courses";
import { Price } from "@/components/skillup/Price";
import { PathButton } from "@/components/skillup/PathButton";
import { useFindText } from "@/wonderworks/find/text";
import { cn } from "@/lib/cn";

/** A cover's colours, by the course's area: deep enough at every point for white text (WCAG AA). */
const COVERS: Record<string, string> = {
  Identity: "from-[#5b21b6] via-[#6d28d9] to-[#86198f]",
  Security: "from-[#0f3d63] via-[#075985] to-[#0f766e]",
  "Quantum computing": "from-[#1e3a8a] via-[#4338ca] to-[#6d28d9]",
  "Cloud and DevOps": "from-[#7c2d12] via-[#9a3412] to-[#92400e]",
  Management: "from-[#1e3a8a] via-[#1d4ed8] to-[#075985]",
  Communication: "from-[#7f1d1d] via-[#b91c1c] to-[#9f1239]",
  SAP: "from-[#134e4a] via-[#0f766e] to-[#155e75]",
  Leadership: "from-[#1e293b] via-[#334155] to-[#1e3a8a]",
  Finance: "from-[#365314] via-[#3f6212] to-[#854d0e]",
  "Digital marketing": "from-[#701a75] via-[#a21caf] to-[#be123c]",
  Design: "from-[#4c1d95] via-[#a21c5b] to-[#c2410c]",
  "Software development": "from-[#312e81] via-[#4338ca] to-[#0e7490]",
  Data: "from-[#065f46] via-[#047857] to-[#0f766e]",
  "AI at work": "from-[#9d174d] via-[#be185d] to-[#9a3412]",
};
const icon = (I: LucideIcon) => <I className="size-8" strokeWidth={1.7} />;
const ICONS: [RegExp, React.ReactNode][] = [
  [/^quantum/, icon(Atom)],
  [/^iam/, icon(KeyRound)],
  [/agents/, icon(Bot)],
  [/automation/, icon(Workflow)],
  [/governance/, icon(Landmark)],
  [/marketing/, icon(Megaphone)],
  [/-hr$/, icon(Users)],
  [/finance/, icon(Banknote)],
  [/sales/, icon(TrendingUp)],
  [/^ai-app/, icon(BrainCircuit)],
  [/cloud/, icon(Cloud)],
  [/operations/, icon(Radar)],
  [/dpdp/, icon(FileLock2)],
  [/application/, icon(CodeXml)],
];
const iconOf = (slug: string) => ICONS.find(([r]) => r.test(slug))?.[1] ?? icon(ShieldCheck);
/** The colours and icon of a cover drawn here, for a series without a picture. */
export const coverLook = (c: Pick<Course, "slug" | "area">) => ({ colours: COVERS[c.area] ?? COVERS.Security, icon: iconOf(c.slug) });

/** The course's thumbnail, or a cover drawn here: its area's colours, its icon, and which season it is. The card under it gives the name. */
export function CourseCover({ course, small }: { course: Pick<Course, "slug" | "title" | "area" | "plainCover" | "charged">; /** At a thumbnail's size: the season is left to the title beside it. */ small?: boolean }) {
  const picture = thumbnailOf(course.slug);
  // The thumbnail's words are the card's own, so it's decoration to a screen reader.
  if (picture && !course.plainCover)
    return (
      <span aria-hidden className="@container relative block">
        {/* eslint-disable-next-line @next/next/no-img-element -- our own static thumbnail */}
        <img src={picture} alt="" width={960} height={540} loading="lazy" decoding="async" className="aspect-video w-full bg-ink object-cover" />
        {/* Every thumbnail has FREE drawn at this spot. */}
        {course.charged && <span className="absolute left-[3.8%] top-[83.8%] grid h-[11.2%] w-[9.6%] place-items-center rounded-[0.8cqw] bg-amber-400 text-[2.3cqw] font-extrabold leading-none text-black">PAID</span>}
      </span>
    );
  const season = /Season \d+$/.exec(course.title)?.[0];
  return (
    <span aria-hidden className={cn("relative grid aspect-video w-full place-items-center overflow-hidden bg-gradient-to-br text-white", COVERS[course.area] ?? COVERS.Security)}>
      <span className="absolute -right-6 -top-8 size-32 rounded-full bg-white/10" />
      <span className="absolute -bottom-14 -left-4 size-32 rounded-full bg-white/[0.07]" />
      <span className={cn("relative grid place-items-center rounded-[20px]", small ? "size-12" : "size-16", "bg-white/15 ring-1 ring-white/20")}>{iconOf(course.slug)}</span>
      {season && !small && <span className="absolute left-3 top-3 rounded-full bg-black/25 px-2.5 py-1 text-[11.5px] font-semibold">{season}</span>}
    </span>
  );
}

/** One course as a card: its cover, what it covers, its level and length, how far this member has got, and + for their learning path. */
export function CourseCard({ course, why, lessons, compact }: { course: Course; /** For Skill Up's own page: Find's text, and closer together on a phone. */ compact?: boolean; /** Why it's suggested. */ why?: string; /** Lessons a search found. */ lessons?: CourseLesson[] }) {
  const p = courseProgress(course, useWatched());
  const done = !p.next;
  const text = useFindText();
  return (
    <div className="relative h-full">
      <Link href={courseHref(course)} className="group flex h-full flex-col overflow-hidden rounded-[16px] border border-line bg-surface transition-shadow hover:shadow-md focus-visible:outline-2 focus-visible:outline-brand-500">
        <CourseCover course={course} />
        <span className={cn("flex flex-1 flex-col gap-1.5 p-3.5", compact && "max-md:gap-1 max-md:px-3 max-md:py-2.5")}>
          <span className={cn("text-[15px] font-semibold leading-snug text-ink group-hover:text-brand-700", compact && text.title)}>{course.title}</span>
          <span className={cn("line-clamp-2 text-[13px] leading-snug text-ink-3", compact && text.summary)}>{course.summary}</span>
          {lessons?.map((l) => (
            <span key={l.id} className={cn("truncate text-[12px] text-ink-2", compact && [text.facts, text.fact])}>
              Lesson {l.id}: {l.title}
            </span>
          ))}
          <span className={cn("mt-auto pr-9 pt-1 text-[12px] text-ink-3", compact && [text.facts, "max-md:pt-0"])}>
            <span className={cn("font-semibold text-ink-2", compact && text.fact)}>{levelLabel(course.level)}</span> · {lessonsOf(course).length} lessons · {courseMinutes(course)} min
          </span>
          {course.offer && !course.bought && <Price offer={course.offer} small={compact} className="pr-9" />}
          {p.watched > 0 ? (
            <span className="flex items-center gap-2 pr-9 text-[12px] font-medium text-brand-700">
              {done ? (
                <>
                  <BadgeCheck className="size-4 text-success-600" aria-hidden /> Completed
                </>
              ) : (
                <>
                  <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-line" aria-hidden>
                    <span className="block h-full rounded-full bg-brand-600" style={{ width: `${Math.round((p.watched / p.total) * 100)}%` }} />
                  </span>
                  {p.watched} of {p.total}
                </>
              )}
            </span>
          ) : why ? (
            <span className={cn("truncate pr-9 text-[12px] font-medium text-brand-700", compact && [text.reason, "max-md:whitespace-normal"])}>{why}</span>
          ) : null}
          {course.note && <span className="self-start rounded-full bg-warning-100 px-2 py-0.5 text-[11px] font-semibold text-warning-600">{course.note}</span>}
        </span>
      </Link>
      <PathButton course={course} round className="absolute bottom-1.5 right-1.5" />
    </div>
  );
}

/** A heading over a row of cards that scrolls sideways: by touch on a phone (the next card peeks in), with arrows from 768px. */
export function CourseRail({ title, href, hint, action, compact, children }: { title: string; /** Where all of them are listed: the heading opens it. */ href?: string; /** For Skill Up's own page: Find's text, and closer together on a phone. */ compact?: boolean; hint?: string; action?: { label: string; onClick: () => void }; children: React.ReactNode[] }) {
  const id = useId();
  const text = useFindText();
  const row = useRef<HTMLUListElement>(null);
  const move = (d: 1 | -1) => row.current?.scrollBy({ left: d * row.current.clientWidth * 0.9, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  const arrow = "hidden size-9 place-items-center rounded-full border border-line bg-surface text-ink-2 hover:bg-bg-soft md:grid";
  return (
    <section aria-labelledby={id}>
      <div className={cn("mb-3 flex items-end justify-between gap-3 lg:justify-start lg:gap-5", compact && "max-md:mb-2 max-md:items-center")}>
        <div className={cn("min-w-0", href && "max-lg:flex-1")}>
          <h2 id={id} className={cn("text-[18px] font-semibold leading-tight tracking-tight text-ink", compact && text.title)}>
            {href ? (
              // The whole line is the target on a phone, a thumb high, without pushing the cards down.
              <Link href={href} className="-my-3 flex min-h-11 items-center gap-1 rounded-[8px] hover:text-brand-700 focus-visible:outline-2 focus-visible:outline-brand-500">
                {title}
                <ChevronRight className="size-4 shrink-0 text-brand-600" aria-hidden />
              </Link>
            ) : (
              title
            )}
          </h2>
          {hint && <p className={cn("mt-0.5 text-[13px] text-ink-3", compact && text.line)}>{hint}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {action && (
            <button type="button" onClick={action.onClick} className={cn("min-h-11 text-[13px] font-semibold text-brand-600 hover:underline", compact && [text.link, "max-md:-my-2"])}>
              {action.label}
            </button>
          )}
          {children.length > 4 && (
            <>
              <button type="button" aria-label={`${title}: back`} onClick={() => move(-1)} className={arrow}>
                <ChevronLeft className="size-4" aria-hidden />
              </button>
              <button type="button" aria-label={`${title}: more`} onClick={() => move(1)} className={arrow}>
                <ChevronRight className="size-4" aria-hidden />
              </button>
            </>
          )}
        </div>
      </div>
      <ul ref={row} className={cn("wj-scrollbar-none -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-4 px-4 pb-1 md:mx-0 md:scroll-px-0 md:gap-4 md:px-0", compact && "max-md:pb-0")}>
        {children.map((c, i) => (
          <li key={i} className={cn("w-[76%] max-w-[300px] shrink-0 snap-start md:w-[calc((100%-2rem)/3)] md:max-w-none xl:w-[calc((100%-3rem)/4)]", compact && "max-md:w-[68%]")}>
            {c}
          </li>
        ))}
      </ul>
    </section>
  );
}
