"use client";
import { useState } from "react";
import { cleanRules, QUESTION_TYPES, RULE_RANGE, RULES_DEFAULT, type TestRules } from "@/domain/skills/study";
import { Button } from "@/components/common/Button";
import { Switch } from "@/components/common/Input";
import { LoadError, Loading, Note, PageTitle, Panel, adminFetch, useAdmin } from "@/components/jobslake/ui";

type Data = { rules: TestRules; courses: { slug: string; title: string }[] };
type NumberKey = keyof typeof RULE_RANGE;
type SwitchKey = { [K in keyof TestRules]: TestRules[K] extends boolean ? K : never }[keyof TestRules];

/** Admin → Settings → Skill Up tests (owner, 2026-12-23: "if there's anything that should be configurable, put it in the platform admin section so I can control it from there"). */
export default function SkillUpTestsPage() {
  const { data, error, reload } = useAdmin<Data>("skill-up");
  return (
    <>
      <PageTitle title="Skill Up tests" subtitle="The rules for every course's quizzes, final assessment and certification exam. A test someone has already started keeps the time and pass mark it began with." />
      {error && <LoadError error={error} onRetry={reload} />}
      {!data && !error && <Loading />}
      {data && <Editor key={JSON.stringify(data.rules)} data={data} onSaved={reload} />}
    </>
  );
}

function Editor({ data, onSaved }: { data: Data; onSaved: () => void }) {
  const [rules, setRules] = useState(data.rules);
  const [typed, setTyped] = useState<Partial<Record<NumberKey, string>>>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "danger" | "success"; text: string }>();
  const set = <K extends keyof TestRules>(k: K, v: TestRules[K]) => {
    setMessage(undefined);
    setRules((r) => ({ ...r, [k]: v }));
  };
  const wrong = (Object.keys(typed) as NumberKey[]).find((k) => {
    const n = Number(typed[k]);
    return typed[k]?.trim() === "" || !Number.isInteger(n) || n < RULE_RANGE[k][0] || n > RULE_RANGE[k][1];
  });
  const changed = JSON.stringify(cleanRules(rules)) !== JSON.stringify(data.rules);
  const save = async () => {
    setBusy(true);
    const r = await adminFetch<{ rules: TestRules }>("skill-up", { method: "PUT", body: JSON.stringify({ rules }) });
    setBusy(false);
    if (!r.ok) return setMessage({ tone: "danger", text: r.error.message });
    setMessage({ tone: "success", text: "Saved for everyone." });
    onSaved();
  };

  const number = (k: NumberKey, label: string, hint: string, unit = "") => (
    <li className="flex min-h-14 items-center justify-between gap-3 py-2">
      <label htmlFor={k} className="min-w-0 text-[13px]">
        <span className="font-medium text-ink">{label}</span>
        <span className="block text-[12px] text-ink-3">{hint}</span>
      </label>
      <span className="flex shrink-0 items-center gap-1.5 text-[13px] text-ink-3">
        <input
          id={k}
          type="number"
          inputMode="numeric"
          min={RULE_RANGE[k][0]}
          max={RULE_RANGE[k][1]}
          value={typed[k] ?? rules[k]}
          aria-invalid={wrong === k || undefined}
          onChange={(e) => {
            setTyped((t) => ({ ...t, [k]: e.target.value }));
            if (e.target.value.trim() !== "" && Number.isFinite(Number(e.target.value))) set(k, Number(e.target.value));
          }}
          className="h-11 w-20 rounded-[10px] border border-line bg-surface px-3 text-right text-[16px] tabular-nums text-ink outline-none focus:border-brand-500 aria-invalid:border-danger-600 md:text-[14px]"
        />
        <span className="w-14">{unit}</span>
      </span>
    </li>
  );
  const toggle = (k: SwitchKey, label: string, hint: string) => (
    <li className="flex min-h-14 items-center justify-between gap-3 py-2 text-[13px]">
      <span className="min-w-0">
        <span className="font-medium text-ink">{label}</span>
        <span className="block text-[12px] text-ink-3">{hint}</span>
      </span>
      <Switch checked={rules[k]} onChange={(v) => set(k, v)} label={label} />
    </li>
  );
  const list = "divide-y divide-line";

  return (
    <div className="flex max-w-5xl flex-col gap-4 pb-24">
      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <Panel title="What members see">
          <ul className={list}>
            {toggle("quizzes", "Module quizzes", "One after each module.")}
            {toggle("assignments", "Assignments", "One per module, with a model answer to compare.")}
            {toggle("assessment", "Final assessment", "All the course's lessons together.")}
            {toggle("exam", "Certification exam", "Leads to the certificate.")}
            {toggle("certificates", "Certificates", "Given for a passed exam. Ones already given stay.")}
          </ul>
        </Panel>
        <Panel title="Certification exam">
          <ul className={list}>
            {number("examQuestions", "Questions", "Drawn from a bank of 48, spread over the lessons.")}
            {number("examMinutes", "Time", "Answers are handed in when it ends.", "minutes")}
            {number("examPass", "To pass", "Of all the marks.", "%")}
            {number("examTries", "Tries", "That didn't pass, before a wait.")}
            {number("examWaitHours", "Wait", "Until a used try comes back.", "hours")}
            {number("examPenalty", "Taken off for a wrong answer", "Of one mark. 0 takes off nothing.", "%")}
            {toggle("examNeedsAssessment", "Assessment first", "The exam opens when the final assessment is passed.")}
            {toggle("showExamAnswers", "Show the answers after", "Off keeps the questions worth asking again.")}
          </ul>
        </Panel>
        <Panel title="Quizzes and final assessment">
          <ul className={list}>
            {number("quizPass", "To pass a quiz", "Of all the marks.", "%")}
            {number("quizMinutes", "Quiz time", "0 is no limit.", "minutes")}
            {number("assessmentPass", "To pass the assessment", "Of all the marks.", "%")}
            {number("assessmentMinutes", "Assessment time", "0 is no limit.", "minutes")}
            {toggle("showAnswers", "Show the answers after", "Each with the reason it's right.")}
          </ul>
        </Panel>
        <Panel title="How every test works">
          <ul className={list}>
            {toggle("shuffleQuestions", "Mix the questions", "A different order each time.")}
            {toggle("shuffleOptions", "Mix the options", "A different order each time.")}
            {toggle("allowBack", "Go back to questions", "Off: Next can't be undone.")}
            {toggle("partMarks", "Part marks", "For a partly right multiple choice, matching or ordering answer.")}
          </ul>
        </Panel>
        <Panel title="Question types in the exam">
          <ul className="grid sm:grid-cols-2">
            {QUESTION_TYPES.map((t) => {
              const on = rules.examTypes.includes(t.id);
              return (
                <li key={t.id}>
                  <label className="flex min-h-11 cursor-pointer items-center gap-3 text-[13px] text-ink">
                    <input type="checkbox" checked={on} disabled={on && rules.examTypes.length === 1} onChange={() => set("examTypes", on ? rules.examTypes.filter((x) => x !== t.id) : [...rules.examTypes, t.id])} className="size-5 accent-brand-600" />
                    {t.label}
                  </label>
                </li>
              );
            })}
          </ul>
        </Panel>
        <Panel title="Exams open, by course">
          <ul className="max-h-80 overflow-y-auto pr-1">
            {data.courses.map((c) => {
              const open = !rules.examClosed.includes(c.slug);
              return (
                <li key={c.slug} className="flex min-h-11 items-center justify-between gap-3 text-[13px] text-ink">
                  {c.title}
                  <Switch checked={open} onChange={(v) => set("examClosed", v ? rules.examClosed.filter((s) => s !== c.slug) : [...rules.examClosed, c.slug])} label={`Exam open: ${c.title}`} />
                </li>
              );
            })}
          </ul>
        </Panel>
      </div>
      <div className="sticky bottom-0 -mx-1 flex flex-wrap items-center gap-2.5 border-t border-line bg-bg-soft px-1 py-3">
        <Button loading={busy} disabled={busy || !changed || !!wrong} onClick={() => void save()}>
          Save for everyone
        </Button>
        <Button
          variant="outline"
          disabled={busy || JSON.stringify(rules) === JSON.stringify(RULES_DEFAULT)}
          onClick={() => {
            setTyped({});
            setMessage(undefined);
            setRules(RULES_DEFAULT);
          }}
        >
          Back to the usual rules
        </Button>
        {wrong && <Note tone="danger">{`Use a whole number from ${RULE_RANGE[wrong][0]} to ${RULE_RANGE[wrong][1]}.`}</Note>}
        {message && !wrong && <Note tone={message.tone}>{message.text}</Note>}
      </div>
    </div>
  );
}
