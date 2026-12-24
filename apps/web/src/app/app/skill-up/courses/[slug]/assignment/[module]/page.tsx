"use client";
import { use, useState } from "react";
import { GraduationCap } from "lucide-react";
import type { StudyView } from "@/domain/skills/study";
import { Button } from "@/components/common/Button";
import { EmptyState, ErrorState, PageLoading } from "@/components/common/States";
import { Words } from "@/components/skillup/study/Question";
import { studyPost, useStudy } from "@/components/skillup/study/useStudy";
import { PageHeader } from "@/wonderworks/chrome/PageHeader";

type Assignment = StudyView["assignments"][number];

/** One module's assignment: the task, the learner's own answer, then the model answer to compare it with. */
export default function AssignmentPage({ params }: { params: Promise<{ slug: string; module: string }> }) {
  const { slug, module } = use(params);
  const { study } = useStudy(slug);
  if (study === undefined) return <PageLoading label="Opening the assignment…" />;
  const back = { label: "Back to the course", href: `/app/skill-up/courses/${slug}?learn=1` };
  if (typeof study === "string") return <ErrorState page title="Couldn't open the assignment" body={study} actions={[{ label: "Try again", onClick: () => window.location.reload() }, { ...back, variant: "outline" }]} />;
  const a = study?.assignments.find((x) => String(x.module) === module);
  if (!a) return <EmptyState page icon={<GraduationCap className="size-5" aria-hidden />} title="This assignment isn't available" body="It may not be open yet." action={back} />;
  return <Task key={a.module} slug={slug} a={a} />;
}

function Task({ slug, a }: { slug: string; a: Assignment }) {
  // What's typed and not handed in yet stays on this device.
  const draftKey = `wj.assignment.${slug}.${a.module}`;
  const [text, setText] = useState(() => {
    try {
      return localStorage.getItem(draftKey) ?? a.saved?.text ?? "";
    } catch {
      return a.saved?.text ?? "";
    }
  });
  const [model, setModel] = useState(a.model);
  const [ticks, setTicks] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const write = (v: string) => {
    setText(v);
    try {
      localStorage.setItem(draftKey, v);
    } catch {
      /* no storage here: the answer is still kept once it's saved */
    }
  };
  const save = async () => {
    setBusy(true);
    setError("");
    const r = await studyPost<{ model: string[] }>({ course: slug, do: "assignment", module: a.module, text });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setModel(r.data.model);
    try {
      localStorage.removeItem(draftKey);
    } catch {
      /* nothing kept to remove */
    }
  };
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader back={{ href: `/app/skill-up/courses/${slug}?learn=1`, label: "Course" }} title={a.title} description={`Module ${a.module} assignment · about ${a.minutes} minutes`} />
      <section className="rounded-[18px] border border-line bg-surface p-4 md:p-5">
        <p className="text-[15px] leading-relaxed text-ink">
          <Words>{a.brief}</Words>
        </p>
        <h2 className="mt-5 text-[16px] font-semibold text-ink">What to do</h2>
        <ol className="mt-2 flex list-decimal flex-col gap-2 pl-5 text-[14.5px] leading-relaxed text-ink-2">
          {a.steps.map((s) => (
            <li key={s}>
              <Words>{s}</Words>
            </li>
          ))}
        </ol>
      </section>
      <label className="mt-5 block">
        <span className="text-[16px] font-semibold text-ink">Your answer</span>
        <span className="mt-0.5 block text-[13px] text-ink-3">Use made-up names and figures, never real people&apos;s details.</span>
        <textarea value={text} onChange={(e) => write(e.target.value)} maxLength={6000} rows={10} className="mt-2 w-full rounded-[14px] border border-line bg-surface p-4 text-[16px] leading-relaxed text-ink outline-none focus:border-brand-500" />
      </label>
      {error && (
        <p role="alert" className="mt-2 text-[14px] text-danger-600">
          {error}
        </p>
      )}
      <Button className="mt-3" size="lg" loading={busy} disabled={busy || text.trim().length < 20} onClick={() => void save()}>
        {model ? "Save changes" : "Save and see the model answer"}
      </Button>
      {model && (
        <>
          <section className="mt-6 rounded-[18px] border border-line bg-surface p-4 md:p-5">
            <h2 className="text-[16px] font-semibold text-ink">Check your answer</h2>
            <ul className="mt-2">
              {a.checks.map((c, i) => (
                <li key={c}>
                  <label className="flex min-h-11 cursor-pointer items-center gap-3 py-1 text-[14.5px] text-ink-2">
                    <input
                      type="checkbox"
                      checked={ticks.has(i)}
                      onChange={() =>
                        setTicks((t) => {
                          const next = new Set(t);
                          if (!next.delete(i)) next.add(i);
                          return next;
                        })
                      }
                      className="size-5 shrink-0 accent-brand-600"
                    />
                    <span>
                      <Words>{c}</Words>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </section>
          <section className="mt-5 rounded-[18px] border border-success-600/40 bg-success-100/50 p-4 md:p-5">
            <h2 className="text-[16px] font-semibold text-ink">Model answer</h2>
            <div className="mt-2 flex flex-col gap-2.5 text-[14.5px] leading-relaxed text-ink-2">
              {model.map((m) => (
                <p key={m}>
                  <Words>{m}</Words>
                </p>
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
