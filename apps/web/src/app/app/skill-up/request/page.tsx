"use client";
import { Suspense, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { courseFacts, INTERESTS, LEVELS, levelLabel } from "@/domain/skills/courseCatalogue";
import { COVERS_MAX, FORMATS, GOALS, readRequest, similarCourses, statusLabel, TOPIC_MAX, type MyRequest, type RequestProblem, type SimilarCourse } from "@/domain/skills/courseRequests";
import type { CourseLevel } from "@/domain/skills/courses";
import { Button } from "@/components/common/Button";
import { Field, Input, Select, Textarea } from "@/components/common/Input";
import { PageLoading } from "@/components/common/States";
import { toast } from "@/components/feedback/Toast";
import { CourseCover } from "@/components/skillup/CourseCard";
import { courseHref, useCourses } from "@/components/skillup/Courses";
import { PageHeader } from "@/wonderworks/chrome/PageHeader";
import { relativeTime } from "@/lib/format";

/**
 * Request a course (owner, 2026-12-26: "give enough fields so that user can fill up that form and submit … if there is
 * any matching course already, then give suggestions for that course"): the form, the courses that already cover what is
 * being typed, and what the member asked for before.
 */
export default function RequestCoursePage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <RequestCourse />
    </Suspense>
  );
}

const EMPTY = { covers: "", field: "", level: "", goal: "", format: "" };

function RequestCourse() {
  const start = useSearchParams().get("topic")?.slice(0, TOPIC_MAX) ?? "";
  const courses = useCourses();
  const [form, setForm] = useState({ topic: start, ...EMPTY });
  const [problem, setProblem] = useState<RequestProblem | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [mine, setMine] = useState<MyRequest[] | "unavailable" | null>(null);
  const [founding, setFounding] = useState(false);
  // One id per request: pressing Send again after a failure is the same one. Changed words make it a new one.
  const id = useRef<string | null>(null);

  useEffect(() => {
    let alive = true;
    fetch("/api/skill-up/requests", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error())))
      .then((d: { items: MyRequest[]; founding?: boolean }) => {
        if (!alive) return;
        setMine(d.items);
        setFounding(!!d.founding);
      })
      .catch(() => alive && setMine("unavailable"));
    return () => {
      alive = false;
    };
  }, []);

  const typed = useDeferredValue(form);
  const similar = useMemo(() => (courses && typed.topic.trim().length > 1 ? similarCourses(courses, { topic: typed.topic, covers: typed.covers, level: (typed.level || undefined) as CourseLevel | undefined }) : []), [courses, typed.topic, typed.covers, typed.level]);
  const exists = similar.some((s) => s.same);

  const set = (name: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    id.current = null;
    setForm({ ...form, [name]: e.target.value });
    setError(null);
    if (problem?.field === name) setProblem(null);
  };

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    const read = readRequest(form);
    if ("problem" in read) {
      setProblem(read.problem);
      document.getElementById(`request-${read.problem.field}`)?.focus();
      return;
    }
    setProblem(null);
    setError(null);
    setBusy(true);
    id.current ??= crypto.randomUUID();
    try {
      const r = await fetch("/api/skill-up/requests", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: id.current, ...read.input }) });
      const d = (await r.json().catch(() => null)) as { items?: MyRequest[]; error?: string } | null;
      if (!r.ok || !d?.items) return setError(d?.error ?? "Couldn't send it. Try again.");
      id.current = null;
      setMine(d.items);
      setForm({ topic: "", ...EMPTY });
      toast.success("Request sent", "Its progress shows on this page.");
    } catch {
      setError("Couldn't send it. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  const choice = (name: "field" | "level" | "goal" | "format", label: string, none: string, options: readonly { id: string; label: string }[]) => (
    <Field label={label} htmlFor={`request-${name}`}>
      <Select id={`request-${name}`} value={form[name]} onChange={set(name)}>
        <option value="">{none}</option>
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.label}
          </option>
        ))}
      </Select>
    </Field>
  );

  return (
    <div className="mx-auto max-w-2xl lg:mx-0">
      <PageHeader back={{ href: "/app/skill-up", label: "Skill Up" }} title="Request a course" description="Tell us what you'd like to learn that Skill Up doesn't have yet." />
      <form onSubmit={send} noValidate className="flex flex-col gap-4">
        <Field label="What would you like to learn?" htmlFor="request-topic" required error={problem?.field === "topic" ? problem.message : undefined}>
          <Input id="request-topic" value={form.topic} onChange={set("topic")} maxLength={TOPIC_MAX} placeholder="For example, Tableau dashboards" autoComplete="off" aria-invalid={problem?.field === "topic"} />
        </Field>
        <Similar found={similar} exists={exists} />
        <Field label="What should it cover?" htmlFor="request-covers" required error={problem?.field === "covers" ? problem.message : undefined}>
          <Textarea id="request-covers" rows={4} value={form.covers} onChange={set("covers")} maxLength={COVERS_MAX} placeholder="Topics, tools or skills you want to come away with" aria-invalid={problem?.field === "covers"} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          {choice("field", "Subject", "Not sure", INTERESTS)}
          {choice("level", "Level", "Any level", LEVELS)}
          {choice("goal", "What it's for", "Prefer not to say", GOALS)}
          {choice("format", "How you like to learn", "Any way", FORMATS)}
        </div>
        {error && (
          <p role="alert" className="text-[13px] text-danger-600">
            {error}
          </p>
        )}
        <p className="text-[12px] text-ink-3">Sent to the WonderWorks team with your name and email.{founding && " You're a Founding member, so your requests are at the top of their list."}</p>
        <Button type="submit" variant={exists ? "outline" : "primary"} loading={busy} className="w-full sm:w-auto sm:self-start">
          {exists ? "Send the request anyway" : "Send request"}
        </Button>
      </form>

      {mine === "unavailable" ? (
        <p className="mt-8 text-[13px] text-ink-3">Your earlier requests are unavailable right now.</p>
      ) : (
        !!mine?.length && (
          <section aria-labelledby="my-requests" className="mt-8">
            <h2 id="my-requests" className="mb-2 px-1 text-[13px] font-semibold text-ink-3">
              Your requests
            </h2>
            <ul className="divide-y divide-line overflow-hidden rounded-[16px] border border-line bg-surface">
              {mine.map((r) => {
                const answer = r.course ? courses?.find((c) => c.slug === r.course) : undefined;
                return (
                  <li key={r.id} className="px-4 py-3">
                    <p className="break-words text-[14px] font-semibold text-ink">{r.topic}</p>
                    <p className="text-[12px] text-ink-3">
                      {statusLabel(r.status)} · asked {relativeTime(r.at)}
                    </p>
                    {answer && (
                      <Link href={courseHref(answer)} className="inline-flex min-h-10 items-center text-[13px] font-semibold text-brand-600 hover:underline">
                        Open {answer.title}
                      </Link>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        )
      )}
    </div>
  );
}

/** The courses that already cover it, right under what they typed. Always in the page, so a screen reader hears them appear. */
function Similar({ found, exists }: { found: SimilarCourse[]; exists: boolean }) {
  return (
    <div role="status" className={found.length ? "rounded-[16px] border border-brand-200 bg-brand-50/60 p-3" : "-mt-4"}>
      {found.length > 0 && (
        <>
          <p className="px-1 text-[14px] font-semibold text-ink">{exists ? "Skill Up already has this" : "These may cover it"}</p>
          <p className="px-1 text-[13px] text-ink-2">{exists ? "Open a course below. There's no need to send a request." : "Have a look before you send your request."}</p>
          <ul className="mt-2 flex flex-col gap-2">
            {found.map(({ course }) => (
              <li key={course.slug}>
                {/* A new tab, so what they have typed isn't lost. */}
                <Link href={courseHref(course)} target="_blank" className="flex min-h-16 items-center gap-3 rounded-[12px] border border-line bg-surface p-2 pr-3 hover:border-brand-400">
                  <span className="w-24 shrink-0 overflow-hidden rounded-[8px]">
                    <CourseCover course={course} small />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-2 text-[14px] font-semibold text-ink">{course.title}</span>
                    <span className="block text-[12px] text-ink-3">
                      {levelLabel(course.level)} · {courseFacts(course)}
                    </span>
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-ink-4" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
