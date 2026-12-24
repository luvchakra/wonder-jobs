"use client";
import { useState } from "react";
import Link from "next/link";
import { Award, Check, ChevronLeft, ChevronRight, CircleCheck, ClipboardList, Download, FileText, Database, GraduationCap, Layers, ListChecks, Lock, NotebookPen, PencilLine, Presentation } from "lucide-react";
import { fileSize, testName, testOn, type StudyView, type TestId } from "@/domain/skills/study";
import { lessonsOf, type Course } from "@/domain/skills/courses";
import { Button } from "@/components/common/Button";
import { Segmented } from "@/components/common/Input";
import { Tabs } from "@/components/common/Tabs";
import { cn } from "@/lib/cn";
import { Words } from "./Question";
import { assignmentHref, testHref } from "./useStudy";

function Row({ href, icon, title, note, done, slim }: { /** The icon alone, in a list without pictures. */ slim?: boolean; href: string; icon: React.ReactNode; title: string; note: string; done?: boolean }) {
  return (
    <li className="border-t border-line">
      <Link href={href} className={cn("flex items-center gap-3 py-1.5 hover:bg-bg-soft", slim ? "min-h-12 px-4" : "min-h-[56px] px-3")}>
        <span className={slim ? "shrink-0 text-ink-3" : "grid h-10 w-[92px] shrink-0 place-items-center rounded-[8px] bg-brand-50 text-brand-700"}>{icon}</span>
        <span className="min-w-0 flex-1">
          <span className="block text-[14px] font-medium leading-snug text-ink">{title}</span>
          <span className="block text-[12px] text-ink-3">{note}</span>
        </span>
        {done && <CircleCheck className="size-5 shrink-0 text-success-600" aria-label="Done" />}
      </Link>
    </li>
  );
}
const best = (study: StudyView, test: TestId) => {
  const r = study.results[test];
  return r ? ` · best ${r.best}%` : "";
};

/** A module's quiz and assignment, under its lessons in the course's contents. */
export function ModuleStudy({ course, module, study, slim }: { course: Course; module: number; study: StudyView; slim?: boolean }) {
  const quiz = study.quizzes.find((q) => q.module === module);
  const assignment = study.assignments.find((a) => a.module === module);
  const test: TestId = `quiz-${module}`;
  return (
    <>
      {quiz && testOn(test, course.slug, study.rules) && <Row slim={slim} href={testHref(course.slug, test)} icon={<ListChecks className="size-5" aria-hidden />} title={testName(test, course.modules)} note={study.running.includes(test) ? "Started: carry on" : `${quiz.questions} questions${best(study, test)}`} done={study.results[test]?.passed} />}
      {assignment && <Row slim={slim} href={assignmentHref(course.slug, module)} icon={<PencilLine className="size-5" aria-hidden />} title={`Assignment: ${assignment.title}`} note={`About ${assignment.minutes} min`} done={!!assignment.saved} />}
    </>
  );
}

/** The final assessment, the exam and the certificate, at the end of the course's contents. */
export function FinishStudy({ course, study, slim }: { course: Course; study: StudyView; slim?: boolean }) {
  const { slug } = course;
  const assessment = testOn("assessment", slug, study.rules) && study.assessmentQuestions > 0;
  const exam = testOn("exam", slug, study.rules);
  if (!assessment && !exam && !study.certificate) return null;
  const locked = !study.exam.open && !study.running.includes("exam") && !study.results.exam?.passed;
  return (
    <section aria-labelledby="finish">
      <h3 id="finish" className="bg-bg-soft px-4 py-2 text-[13px] font-semibold text-ink-2">
        Finish the course
      </h3>
      <ul>
        {assessment && <Row slim={slim} href={testHref(slug, "assessment")} icon={<ClipboardList className="size-5" aria-hidden />} title="Final assessment" note={study.running.includes("assessment") ? "Started: carry on" : `${study.assessmentQuestions} questions${best(study, "assessment")}`} done={study.results.assessment?.passed} />}
        {exam && <Row slim={slim} href={testHref(slug, "exam")} icon={locked ? <Lock className="size-5" aria-hidden /> : <GraduationCap className="size-5" aria-hidden />} title="Certification exam" note={study.running.includes("exam") ? "Started: carry on" : locked ? "Opens when you pass the assessment" : `${study.rules.examQuestions} questions · ${study.rules.examMinutes} min${best(study, "exam")}`} done={study.results.exam?.passed} />}
        {study.certificate && <Row slim={slim} href={`/certificate/${study.certificate.code}`} icon={<Award className="size-5" aria-hidden />} title="Your certificate" note="Print it, save it or share its link" />}
      </ul>
    </section>
  );
}

const ICONS: Record<string, React.ReactNode> = {
  workbook: <NotebookPen className="size-5" aria-hidden />,
  slides: <Presentation className="size-5" aria-hidden />,
  "cheat-sheet": <ClipboardList className="size-5" aria-hidden />,
  flashcards: <Layers className="size-5" aria-hidden />,
  "practice-data": <Database className="size-5" aria-hidden />,
};

/** The course's files to download (owner, 2026-12-23: "a resources section per course where users can download learning materials like pdf"). */
export function CourseResources({ course, study }: { course: Course; study: StudyView }) {
  if (!study.files.length) return null;
  const all = study.files.find((f) => f.name.endsWith(".zip"));
  const href = (name: string) => `/api/skill-up/study/file?course=${encodeURIComponent(course.slug)}&file=${encodeURIComponent(name)}`;
  return (
    <section id="resources" aria-labelledby="resources-title" className="min-w-0 scroll-mt-[calc(5rem+var(--tabs,0px))] rounded-[18px] border border-line bg-surface p-4 md:p-5">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <h2 id="resources-title" className="text-[17px] font-semibold text-ink">
          Resources
        </h2>
        {all && (
          <Button variant="outline" size="sm" external href={href(all.name)} icon={<Download className="size-4" aria-hidden />}>
            Download all ({fileSize(all.bytes)})
          </Button>
        )}
      </div>
      <ul className="mt-3 grid gap-2.5 sm:grid-cols-2">
        {study.files
          .filter((f) => f !== all)
          .map((f) => (
            <li key={f.name}>
              {/* A plain link: the route answers with a redirect to the file, which only a full request follows. */}
              <a href={href(f.name)} target="_blank" rel="noopener" className="flex h-full min-h-[68px] items-center gap-3 rounded-[14px] border border-line px-3 py-2.5 hover:border-brand-300 hover:bg-brand-50/50">
                <span className="grid size-10 shrink-0 place-items-center rounded-[10px] bg-brand-50 text-brand-700">{ICONS[f.name.split(".")[0]] ?? <FileText className="size-5" aria-hidden />}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[14.5px] font-medium text-ink">{f.title}</span>
                  <span className="block text-[12.5px] leading-snug text-ink-3">{f.about}</span>
                  <span className="block text-[12px] text-ink-3">
                    {f.name.split(".").pop()?.toUpperCase()}, {fileSize(f.bytes)}
                  </span>
                </span>
                <Download className="size-5 shrink-0 text-ink-3" aria-hidden />
              </a>
            </li>
          ))}
      </ul>
    </section>
  );
}

type Tab = "learn" | "terms" | "summary";

/** Under the lesson: what the course teaches, key terms (as a list or flashcards) and a one-page summary. */
export function CourseAids({ course, study, told }: { course: Course; study: StudyView | null; /** The page already lists what it teaches: only the key terms and the summary. */ told?: boolean }) {
  const [chosen, setTab] = useState<Tab>("learn");
  const lessons = lessonsOf(course);
  const items: { value: Tab; label: string }[] = [
    ...(told ? [] : [{ value: "learn" as const, label: "Overview" }]),
    ...(study?.terms.length ? [{ value: "terms" as const, label: "Key terms" }] : []),
    ...(study?.sheet.length ? [{ value: "summary" as const, label: "Summary" }] : []),
  ];
  if (!items.length) return null;
  const tab = items.some((i) => i.value === chosen) ? chosen : items[0].value;
  return (
    <section aria-labelledby="learn" className="min-w-0 rounded-[18px] border border-line bg-surface p-4 md:p-5">
      {items.length > 1 ? (
        <>
          <h2 id="learn" className="sr-only">
            Learning aids
          </h2>
          <Tabs value={tab} onChange={setTab} items={items} label="Learning aids" variant="underline" className="-mx-1 mb-1" />
        </>
      ) : (
        <h2 id="learn" className="text-[17px] font-semibold text-ink">
          {tab === "learn" ? "What you'll learn" : items[0].label}
        </h2>
      )}
      {tab === "learn" && (
        <ul className="mt-3 grid gap-x-6 gap-y-2.5 sm:grid-cols-2">
          {lessons.map((l) => (
            <li key={l.id} className="flex gap-2 text-[14px] leading-snug text-ink-2">
              <Check className="mt-0.5 size-4 shrink-0 text-brand-600" aria-hidden />
              {l.goal}
            </li>
          ))}
        </ul>
      )}
      {tab === "terms" && study && <Terms terms={study.terms} />}
      {tab === "summary" && study && (
        <div className="mt-3 grid gap-x-8 gap-y-5 sm:grid-cols-2">
          {study.sheet.map((s) => (
            <section key={s.title}>
              <h3 className="text-[14.5px] font-semibold text-ink">
                <Words>{s.title}</Words>
              </h3>
              <ul className="mt-1.5 flex list-disc flex-col gap-1 pl-4 text-[13.5px] leading-snug text-ink-2">
                {s.lines.map((l) => (
                  <li key={l}>
                    <Words>{l}</Words>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </section>
  );
}

function Terms({ terms }: { terms: StudyView["terms"] }) {
  const [cards, setCards] = useState<"list" | "cards">("list");
  const [at, setAt] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const go = (by: number) => {
    setAt((i) => (i + by + terms.length) % terms.length);
    setFlipped(false);
  };
  const [term, meaning] = terms[at];
  return (
    <div className="mt-3">
      <Segmented value={cards} onChange={setCards} label="Show key terms as" size="sm" options={[{ value: "list", label: "List" }, { value: "cards", label: "Flashcards" }]} />
      {cards === "list" ? (
        <dl className="mt-3 divide-y divide-line">
          {terms.map(([t, m]) => (
            <div key={t} className="py-2.5 sm:grid sm:grid-cols-[minmax(0,1fr)_minmax(0,2.4fr)] sm:gap-4">
              <dt className="text-[14px] font-semibold text-ink">
                <Words>{t}</Words>
              </dt>
              <dd className="text-[14px] leading-snug text-ink-2">
                <Words>{m}</Words>
              </dd>
            </div>
          ))}
        </dl>
      ) : (
        <div className="mt-3">
          <button type="button" onClick={() => setFlipped((f) => !f)} aria-live="polite" className={cn("grid min-h-44 w-full place-items-center rounded-[18px] border px-6 py-8 text-center transition-colors", flipped ? "border-brand-300 bg-brand-50" : "border-line bg-bg-soft")}>
            <span>
              <span className={cn("block text-ink", flipped ? "text-[16px] leading-relaxed" : "text-[21px] font-bold")}>
                <Words>{flipped ? meaning : term}</Words>
              </span>
              <span className="mt-3 block text-[12.5px] text-ink-3">{flipped ? "Tap for the term" : "Tap for the meaning"}</span>
            </span>
          </button>
          <div className="mt-2.5 flex items-center justify-between">
            <button type="button" aria-label="Previous card" onClick={() => go(-1)} className="grid size-11 place-items-center rounded-full border border-line text-ink-2 hover:bg-bg-soft">
              <ChevronLeft className="size-5" aria-hidden />
            </button>
            <span className="text-[13px] tabular-nums text-ink-3">
              {at + 1} of {terms.length}
            </span>
            <button type="button" aria-label="Next card" onClick={() => go(1)} className="grid size-11 place-items-center rounded-full border border-line text-ink-2 hover:bg-bg-soft">
              <ChevronRight className="size-5" aria-hidden />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
