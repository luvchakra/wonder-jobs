"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Award, ChevronLeft, ChevronRight, Clock, Flag, LayoutGrid, Loader2, RotateCcw, X } from "lucide-react";
import { answered, minutesFor, passMark, testName, testOn, type Response, type StudyView, type TestId, type TestMark, type TestPaper } from "@/domain/skills/study";
import { lessonsOf, type Course } from "@/domain/skills/courses";
import { Button } from "@/components/common/Button";
import { Modal } from "@/components/common/Modal";
import { useCareerStore } from "@/store/career";
import { cn } from "@/lib/cn";
import { instruction, QuestionInput, QuestionReview, Words } from "./Question";
import { studyPost } from "./useStudy";

const timeText = (s: number) => {
  const h = Math.floor(s / 3600);
  return `${h ? `${h}:` : ""}${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};
const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

/** The whole screen, over the app's own menus: nothing else to press by mistake while a test runs. */
function Room({ children, label }: { children: React.ReactNode; label: string }) {
  return (
    <div role="region" aria-label={label} className="fixed inset-0 z-[80] flex flex-col overflow-hidden bg-bg-soft text-ink">
      {children}
    </div>
  );
}

/** A quiz, the assessment or the exam: its rules, the paper, then the result. */
export function TestRoom({ course, study, test }: { course: Course; study: StudyView; test: TestId }) {
  const router = useRouter();
  const [paper, setPaper] = useState<TestPaper>();
  const [mark, setMark] = useState<TestMark>();
  const back = `/app/skill-up/courses/${course.slug}?learn=1`;
  const name = testName(test, course.modules);
  if (mark) return <Result course={course} mark={mark} name={name} back={back} exam={study.exam} />;
  if (paper) return <Paper course={course.slug} title={`${course.title} · ${name}`} paper={paper} onMarked={setMark} onLeave={() => router.push(back)} />;
  return <Intro course={course} study={study} test={test} name={name} back={back} onStart={setPaper} />;
}

/* ---- Before it starts ---- */

function Intro({ course, study, test, name, back, onStart }: { course: Course; study: StudyView; test: TestId; name: string; back: string; onStart: (p: TestPaper) => void }) {
  const { rules, exam } = study;
  const profile = useCareerStore((s) => s.dna.name);
  const [holder, setHolder] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const isExam = test === "exam";
  const running = study.running.includes(test);
  const questions = isExam ? rules.examQuestions : test === "assessment" ? study.assessmentQuestions : (study.quizzes.find((q) => `quiz-${q.module}` === test)?.questions ?? 0);
  const minutes = minutesFor(test, rules);
  const closed = !testOn(test, course.slug, rules) || !questions ? "This test isn't open right now." : isExam && study.results.exam?.passed ? "You've passed this exam." : isExam && !running && !exam.open ? "Pass the final assessment to open the exam." : isExam && !running && !exam.triesLeft ? `You've used ${rules.examTries === 1 ? "your try" : `your ${rules.examTries} tries`}. The exam opens again ${exam.nextAt ? when(exam.nextAt) : "later"}.` : "";
  const start = async () => {
    setBusy(true);
    setError("");
    const r = await studyPost<TestPaper>({ course: course.slug, do: "start", test, name: holder ?? profile });
    setBusy(false);
    if (r.ok) onStart(r.data);
    else setError(r.error);
  };
  const facts: [string, string][] = [
    ["Questions", String(questions)],
    ["Time", minutes ? `${minutes} minutes` : "No limit"],
    ["To pass", `${passMark(test, rules)}%`],
    ["Tries", isExam ? `${exam.triesLeft} of ${rules.examTries} left` : "As many as you like"],
  ];
  const points = [
    minutes ? "The time starts when you press Start and doesn't stop, even if you close the page. When it ends, your answers are handed in for you." : "Take as long as you need.",
    "Your answers are saved as you go, so you can leave and carry on, on any device.",
    rules.allowBack ? "Move between questions in any order, and mark any to come back to." : "Once you go to the next question you can't go back.",
    isExam && rules.examPenalty ? `A wrong answer takes off ${rules.examPenalty}% of a mark. An empty one takes off nothing.` : "A wrong answer costs nothing, so answer every question.",
    isExam ? (rules.showExamAnswers ? "You'll see every answer once you hand it in." : "You'll see your score for each lesson, not the answers. Each try asks different questions.") : rules.showAnswers ? "You'll see every answer, with the reason, once you hand it in." : "You'll see your score for each lesson.",
  ];
  return (
    <Room label={name}>
      <div className="flex min-h-14 items-center gap-2 border-b border-line bg-surface px-2 pt-[env(safe-area-inset-top)] sm:px-4">
        <Link href={back} aria-label="Back to the course" className="grid size-11 place-items-center rounded-full text-ink-2 hover:bg-bg-soft">
          <ChevronLeft className="size-5" aria-hidden />
        </Link>
        <span className="truncate text-[14px] font-medium text-ink-2">{course.title}</span>
      </div>
      <main className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-2xl px-4 py-6 sm:py-10">
          <h1 className="text-[26px] font-bold text-ink">{name}</h1>
          <dl className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {facts.map(([k, v]) => (
              <div key={k} className="rounded-[14px] border border-line bg-surface px-4 py-3">
                <dt className="text-[12px] text-ink-3">{k}</dt>
                <dd className="mt-0.5 text-[16px] font-semibold text-ink">{v}</dd>
              </div>
            ))}
          </dl>
          <h2 className="mt-7 text-[16px] font-semibold text-ink">Before you start</h2>
          <ul className="mt-2.5 flex list-disc flex-col gap-2 pl-5 text-[14.5px] leading-relaxed text-ink-2">
            {points.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
          {isExam && !closed && !running && (
            <label className="mt-6 block">
              <span className="text-[14px] font-semibold text-ink">Name on your certificate</span>
              <span className="block text-[13px] text-ink-3">It can&apos;t be changed once you pass.</span>
              <input type="text" value={holder ?? profile} onChange={(e) => setHolder(e.target.value)} maxLength={80} autoComplete="name" className="mt-2 h-12 w-full rounded-[12px] border border-line bg-surface px-4 text-[16px] text-ink outline-none focus:border-brand-500" />
            </label>
          )}
          {closed ? <p className="mt-7 rounded-[14px] bg-warning-100 px-4 py-3 text-[14px] text-ink">{closed}</p> : null}
          {error && (
            <p role="alert" className="mt-5 rounded-[14px] bg-danger-100 px-4 py-3 text-[14px] text-ink">
              {error}
            </p>
          )}
          <div className="mt-7 flex flex-wrap gap-2.5">
            {closed ? (
              <Button size="lg" href={isExam && !exam.open && !study.results.exam?.passed ? `${back}/test/assessment` : back}>
                {isExam && !exam.open && !study.results.exam?.passed ? "Go to the final assessment" : "Back to the course"}
              </Button>
            ) : (
              <Button size="lg" loading={busy} disabled={busy} onClick={start}>
                {running ? "Carry on" : "Start"}
              </Button>
            )}
          </div>
        </div>
      </main>
    </Room>
  );
}

/* ---- The paper ---- */

type SaveState = "saved" | "saving" | "failed";

function Paper({ course, title, paper, onMarked, onLeave }: { course: string; title: string; paper: TestPaper; onMarked: (m: TestMark) => void; onLeave: () => void }) {
  const { questions } = paper;
  const [answers, setAnswers] = useState<Record<string, Response>>(paper.answers);
  const [marked, setMarked] = useState<string[]>(paper.marked);
  // Carrying on opens at the first question without an answer.
  const [at, setAt] = useState(() => Math.max(0, Object.keys(paper.answers).length ? questions.findIndex((q) => !answered(paper.answers[q.id])) : 0));
  const [seen, setSeen] = useState<Set<number>>(() => new Set(questions.flatMap((q, i) => (answered(paper.answers[q.id]) || paper.marked.includes(q.id) ? [i] : []))));
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [asking, setAsking] = useState(false);
  const [palette, setPalette] = useState(false);
  const [handing, setHanding] = useState(false);
  const [error, setError] = useState("");
  const q = questions[at];
  const top = useRef<HTMLDivElement>(null);

  /* The time left, by the server's clock. */
  const [ends] = useState(() => (paper.endsAt ? Date.now() + (Date.parse(paper.endsAt) - Date.parse(paper.now)) : null));
  const [left, setLeft] = useState(() => (paper.endsAt ? Math.max(0, Math.round((Date.parse(paper.endsAt) - Date.parse(paper.now)) / 1000)) : null));

  const latest = useRef({ answers, marked });
  useEffect(() => {
    latest.current = { answers, marked };
  }, [answers, marked]);
  const done = useRef(false);

  const submit = useCallback(async () => {
    if (done.current) return;
    done.current = true;
    setHanding(true);
    setError("");
    const r = await studyPost<TestMark>({ course, do: "submit", attempt: paper.attempt, answers: latest.current.answers });
    setHanding(false);
    if (r.ok) return onMarked(r.data);
    done.current = false;
    setAsking(false);
    setError(r.error);
  }, [course, paper.attempt, onMarked]);

  useEffect(() => {
    if (ends === null) return;
    const tick = () => {
      const s = Math.max(0, Math.ceil((ends - Date.now()) / 1000));
      setLeft(s);
      if (s === 0) void submit();
    };
    const t = setInterval(tick, 500);
    return () => clearInterval(t);
  }, [ends, submit]);

  /* Saving: a moment after each change, again after a failure, and at once when the page is left. */
  const dirty = useRef(false);
  const saving = useRef(false);
  const save = useCallback(
    async (keepalive = false) => {
      if (!dirty.current || saving.current || done.current) return;
      dirty.current = false;
      saving.current = true;
      setSaveState("saving");
      const r = await studyPost({ course, do: "save", attempt: paper.attempt, ...latest.current }, keepalive);
      saving.current = false;
      if (!r.ok && r.status !== 409) dirty.current = true;
      setSaveState(dirty.current ? (r.ok ? "saving" : "failed") : "saved");
    },
    [course, paper.attempt],
  );
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    dirty.current = true;
    const t = setTimeout(() => void save(), 700);
    return () => clearTimeout(t);
  }, [answers, marked, save]);
  useEffect(() => {
    const t = setInterval(() => void save(), 5000);
    const hide = () => document.visibilityState === "hidden" && void save(true);
    document.addEventListener("visibilitychange", hide);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", hide);
    };
  }, [save]);

  const go = (i: number) => {
    setSeen((s) => new Set(s).add(at));
    setAt(i);
    setPalette(false);
    top.current?.scrollTo({ top: 0 });
  };
  const set = (v: Response | undefined) =>
    setAnswers((a) => {
      const next = { ...a };
      if (v === undefined) delete next[q.id];
      else next[q.id] = v;
      return next;
    });
  const flag = () => setMarked((m) => (m.includes(q.id) ? m.filter((x) => x !== q.id) : [...m, q.id]));
  const count = questions.filter((x) => answered(answers[x.id])).length;
  const flagged = questions.filter((x) => marked.includes(x.id)).length;
  const last = at === questions.length - 1;
  const urgent = left !== null && left <= 60;

  const Palette = (
    <div>
      <ol className="grid grid-cols-6 gap-2 lg:grid-cols-5" aria-label="Questions">
        {questions.map((x, i) => {
          const has = answered(answers[x.id]);
          const mk = marked.includes(x.id);
          const state = `${has ? "answered" : seen.has(i) ? "not answered" : "not seen"}${mk ? ", marked for review" : ""}`;
          return (
            <li key={x.id}>
              <button
                type="button"
                aria-label={`Question ${i + 1}, ${state}`}
                aria-current={i === at ? "step" : undefined}
                disabled={!paper.allowBack && i !== at}
                onClick={() => go(i)}
                className={cn(
                  "relative grid h-11 w-full place-items-center rounded-[10px] border text-[14px] font-semibold tabular-nums disabled:cursor-default",
                  has ? "border-success-600 bg-success-600 text-white" : seen.has(i) && i !== at ? "border-danger-600 bg-danger-100 text-danger-600" : "border-line-strong bg-surface text-ink-2",
                  i === at && "ring-2 ring-brand-600 ring-offset-2 ring-offset-surface",
                )}
              >
                {i + 1}
                {mk && <Flag className="absolute -right-1 -top-1 size-4 rounded-full bg-warning-600 p-0.5 text-white" fill="currentColor" aria-hidden />}
              </button>
            </li>
          );
        })}
      </ol>
      <ul className="mt-4 grid grid-cols-2 gap-2 text-[12.5px] text-ink-2">
        <li className="flex items-center gap-2">
          <span className="size-3.5 rounded-[4px] bg-success-600" aria-hidden /> {count} answered
        </li>
        <li className="flex items-center gap-2">
          <span className="size-3.5 rounded-[4px] border border-danger-600 bg-danger-100" aria-hidden /> {questions.filter((x, i) => seen.has(i) && !answered(answers[x.id])).length} not answered
        </li>
        <li className="flex items-center gap-2">
          <span className="size-3.5 rounded-[4px] border border-line-strong bg-surface" aria-hidden /> {questions.filter((x, i) => !seen.has(i) && !answered(answers[x.id])).length} not seen
        </li>
        <li className="flex items-center gap-2">
          <Flag className="size-3.5 text-warning-600" fill="currentColor" aria-hidden /> {flagged} marked
        </li>
      </ul>
    </div>
  );

  return (
    <Room label={title}>
      <header className="border-b border-line bg-surface pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-2 px-2 sm:px-4">
          <button
            type="button"
            aria-label="Leave the test; your answers stay saved"
            onClick={() => {
              void save(true);
              onLeave();
            }}
            className="grid size-11 shrink-0 place-items-center rounded-full text-ink-2 hover:bg-bg-soft"
          >
            <X className="size-5" aria-hidden />
          </button>
          <span className="min-w-0 flex-1 truncate text-[14px] font-semibold text-ink max-sm:sr-only">{title}</span>
          <span className="flex-1 text-[12.5px] text-ink-3 sm:flex-none" aria-live="polite">
            {saveState === "saved" ? "Saved" : saveState === "saving" ? "Saving…" : "Not saved yet. Trying again…"}
          </span>
          {left !== null && (
            <span role="timer" aria-label={`Time left ${timeText(left)}`} className={cn("flex h-10 items-center gap-1.5 rounded-full px-3.5 text-[15px] font-semibold tabular-nums", urgent ? "bg-danger-100 text-danger-600" : "bg-bg-soft text-ink")}>
              <Clock className="size-4" aria-hidden /> {timeText(left)}
            </span>
          )}
          <Button size="sm" onClick={() => setAsking(true)}>
            Submit
          </Button>
        </div>
        <span className="sr-only" aria-live="assertive">
          {left !== null && left <= 300 && left > 295 ? "Five minutes left" : left !== null && left <= 60 && left > 55 ? "One minute left" : ""}
        </span>
        <div className="h-1 bg-line" aria-hidden>
          <div className="h-full bg-brand-600 transition-[width]" style={{ width: `${(count / questions.length) * 100}%` }} />
        </div>
      </header>
      <div className="mx-auto flex min-h-0 w-full max-w-6xl flex-1">
        <div ref={top} className="min-w-0 flex-1 overflow-y-auto px-4 py-5 sm:py-7">
          <main className="mx-auto max-w-2xl">
            {error && (
              <p role="alert" className="mb-4 rounded-[14px] bg-danger-100 px-4 py-3 text-[14px] text-ink">
                {error}
              </p>
            )}
            <div className="flex items-center justify-between gap-3">
              <p className="text-[13px] font-semibold text-ink-3">
                Question {at + 1} of {questions.length}
              </p>
              <button type="button" aria-pressed={marked.includes(q.id)} onClick={flag} className={cn("flex min-h-10 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-medium", marked.includes(q.id) ? "border-warning-600 bg-warning-100 text-ink" : "border-line bg-surface text-ink-2")}>
                <Flag className="size-4 text-warning-600" fill={marked.includes(q.id) ? "currentColor" : "none"} aria-hidden />
                {marked.includes(q.id) ? "Marked" : "Mark for review"}
              </button>
            </div>
            <fieldset key={q.id} className="mt-3 min-w-0">
              <legend className="text-[18px] font-semibold leading-snug text-ink sm:text-[20px]">
                <Words>{q.q}</Words>
              </legend>
              <p className="mb-4 mt-1.5 text-[13.5px] text-ink-3">{instruction(q)}</p>
              <QuestionInput q={q} value={answers[q.id]} onChange={set} />
            </fieldset>
            <button type="button" disabled={!answered(answers[q.id])} onClick={() => set(undefined)} className="mt-3 min-h-10 text-[13.5px] font-medium text-brand-700 hover:underline disabled:text-ink-4 disabled:no-underline">
              Clear answer
            </button>
          </main>
        </div>
        <aside className="hidden w-[300px] shrink-0 overflow-y-auto border-l border-line bg-surface p-5 lg:block">{Palette}</aside>
      </div>
      <footer className="border-t border-line bg-surface pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-2 px-3 sm:px-4">
          {paper.allowBack && (
            <Button variant="outline" disabled={at === 0} onClick={() => go(at - 1)} icon={<ChevronLeft className="size-4" aria-hidden />}>
              Previous
            </Button>
          )}
          <button type="button" onClick={() => setPalette(true)} className="mx-auto flex min-h-11 items-center gap-1.5 rounded-full px-3 text-[13.5px] font-medium text-ink-2 hover:bg-bg-soft lg:invisible">
            <LayoutGrid className="size-4" aria-hidden /> {count}/{questions.length}
            <span className="sr-only"> answered. See every question</span>
          </button>
          {last ? (
            <Button onClick={() => setAsking(true)}>Finish</Button>
          ) : (
            <Button onClick={() => go(at + 1)}>
              Next <ChevronRight className="size-4" aria-hidden />
            </Button>
          )}
        </div>
      </footer>
      <Modal open={palette} onClose={() => setPalette(false)} title="Questions">
        {Palette}
      </Modal>
      <Modal
        open={asking}
        onClose={() => !handing && setAsking(false)}
        title="Hand in your answers?"
        size="sm"
        footer={
          <div className="flex w-full gap-2 [&>*]:flex-1">
            <Button variant="outline" disabled={handing} onClick={() => setAsking(false)}>
              Keep working
            </Button>
            <Button loading={handing} disabled={handing} onClick={() => void submit()}>
              Hand in
            </Button>
          </div>
        }
      >
        <dl className="divide-y divide-line text-[15px]">
          {[
            ["Answered", count],
            ["Not answered", questions.length - count],
            ["Marked for review", flagged],
          ].map(([k, v]) => (
            <div key={k} className="flex justify-between py-2.5">
              <dt className="text-ink-2">{k}</dt>
              <dd className="font-semibold tabular-nums text-ink">{v}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-[13.5px] text-ink-3">{left !== null ? `You have ${timeText(left)} left. ` : ""}You can&apos;t change your answers after this.</p>
      </Modal>
      {handing && !asking && (
        <div role="status" className="absolute inset-0 grid place-items-center bg-surface/80 text-[15px] font-medium">
          <span className="flex items-center gap-2">
            <Loader2 className="size-5 animate-spin" aria-hidden /> Marking your answers…
          </span>
        </div>
      )}
    </Room>
  );
}

/* ---- The result ---- */

function Result({ course, mark, name, back, exam }: { course: Course; mark: TestMark; name: string; back: string; exam: StudyView["exam"] }) {
  const [only, setOnly] = useState<"all" | "wrong">("all");
  const lessons = useMemo(() => new Map(lessonsOf(course).map((l) => [l.id, l.title])), [course]);
  const shown = mark.review.map((q, i) => ({ q, n: i + 1 })).filter(({ q }) => only === "all" || q.mark !== 1);
  const r = 52;
  const round = 2 * Math.PI * r;
  const isExam = mark.test === "exam";
  return (
    <Room label={`${name}: result`}>
      <main className="flex-1 overflow-y-auto pt-[env(safe-area-inset-top)]">
        <div className="mx-auto max-w-2xl px-4 py-7 sm:py-10">
          <section className="rounded-[20px] border border-line bg-surface p-5 text-center sm:p-7">
            <svg viewBox="0 0 120 120" className="mx-auto size-32" role="img" aria-label={`${mark.percent}%`}>
              <circle cx="60" cy="60" r={r} fill="none" strokeWidth="10" className="stroke-line" />
              <circle cx="60" cy="60" r={r} fill="none" strokeWidth="10" strokeLinecap="round" strokeDasharray={`${(mark.percent / 100) * round} ${round}`} transform="rotate(-90 60 60)" className={mark.passed ? "stroke-success-600" : "stroke-warning-600"} />
              <text x="60" y="69" textAnchor="middle" className="fill-ink text-[27px] font-bold">
                {mark.percent}%
              </text>
            </svg>
            <h1 tabIndex={-1} className="mt-3 text-[24px] font-bold text-ink">
              {mark.passed ? "Passed" : "Not passed yet"}
            </h1>
            <p className="mt-1 text-[14.5px] text-ink-3">
              {name} · {mark.pass}% to pass
            </p>
            <dl className="mt-5 grid grid-cols-3 gap-2">
              {[
                ["Right", mark.right],
                ["Wrong", mark.wrong],
                ["Not answered", mark.empty],
              ].map(([k, v]) => (
                <div key={k} className="rounded-[12px] bg-bg-soft py-2.5">
                  <dd className="text-[19px] font-bold tabular-nums text-ink">{v}</dd>
                  <dt className="text-[12px] text-ink-3">{k}</dt>
                </div>
              ))}
            </dl>
            <div className="mt-5 flex flex-wrap justify-center gap-2.5">
              {mark.certificate && (
                <Button size="lg" href={`/certificate/${mark.certificate.code}`} external icon={<Award className="size-5" aria-hidden />}>
                  See your certificate
                </Button>
              )}
              {!(isExam && mark.passed) && (!isExam || exam.triesLeft > 1) && (
                <Button size="lg" variant={mark.passed ? "outline" : "primary"} icon={<RotateCcw className="size-4" aria-hidden />} onClick={() => window.location.reload()}>
                  Try again
                </Button>
              )}
              {mark.test === "assessment" && mark.passed && (
                <Button size="lg" href={`${back}/test/exam`}>
                  Go to the exam
                </Button>
              )}
              <Button size="lg" variant="outline" href={back}>
                Back to the course
              </Button>
            </div>
          </section>
          <section aria-labelledby="by-lesson" className="mt-6 rounded-[20px] border border-line bg-surface p-5">
            <h2 id="by-lesson" className="text-[17px] font-semibold text-ink">
              By lesson
            </h2>
            <ul className="mt-3 flex flex-col gap-3">
              {mark.lessons.map((l) => (
                <li key={l.lesson}>
                  <div className="flex justify-between gap-3 text-[14px]">
                    <span className="min-w-0 text-ink-2">
                      {l.lesson} {lessons.get(l.lesson)}
                    </span>
                    <span className="shrink-0 tabular-nums text-ink-3">
                      {l.right} of {l.total}
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-line" aria-hidden>
                    <div className={cn("h-full rounded-full", l.right / l.total >= 0.7 ? "bg-success-600" : "bg-warning-600")} style={{ width: `${(l.right / l.total) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          </section>
          {mark.review.length > 0 && (
            <section aria-labelledby="answers" className="mt-7">
              <div className="mb-3 flex items-center justify-between gap-3">
                <h2 id="answers" className="text-[17px] font-semibold text-ink">
                  Answers
                </h2>
                {mark.right < mark.total && (
                  <button type="button" aria-pressed={only === "wrong"} onClick={() => setOnly((o) => (o === "all" ? "wrong" : "all"))} className={cn("min-h-10 rounded-full border px-4 text-[13.5px] font-medium", only === "wrong" ? "border-brand-600 bg-brand-600 text-white" : "border-line bg-surface text-ink-2")}>
                    Only what I missed
                  </button>
                )}
              </div>
              <div className="flex flex-col gap-3">
                {shown.map(({ q, n }) => (
                  <QuestionReview key={q.id} q={q} n={n} />
                ))}
              </div>
            </section>
          )}
        </div>
      </main>
    </Room>
  );
}
