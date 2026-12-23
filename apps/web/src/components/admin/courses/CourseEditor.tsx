"use client";
import { useId, useState } from "react";
import { INTERESTS, LEVELS } from "@/domain/skills/courseCatalogue";
import { COURSE_TEXT, accessOf, withSetting, type CourseSetting } from "@/domain/skills/courseControl";
import { clock, lessonsOf, type Course, type CourseLevel } from "@/domain/skills/courses";
import type { PaidPlanId } from "@/domain/billing/plans";
import { Button } from "@/components/common/Button";
import { Fold } from "@/components/common/Fold";
import { Chip, Field, Input, Select, Switch, Textarea } from "@/components/common/Input";
import { Modal } from "@/components/common/Modal";
import { AccessFields, accessProblem, accessSetting, type AccessDraft } from "./AccessFields";

/** An ISO time as a date-and-time field shows it, in this device's time zone. */
const local = (iso: string) => {
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

/** Everything an admin sets for one course: who opens it and from when, then its details and its lessons, folded. */
export function CourseEditor({ course, setting, areas, plans, onClose, onSave }: { /** As published. */ course: Course; setting: CourseSetting | undefined; areas: string[]; plans: Record<PaidPlanId, string>; onClose: () => void; /** Null once saved, else what went wrong. */ onSave: (s: CourseSetting) => Promise<string | null> }) {
  const id = useId();
  const now = withSetting(course, setting);
  const [access, setAccess] = useState<AccessDraft>({ access: accessOf(course, setting), plan: setting?.plan ?? "max", people: setting?.people?.join("\n") ?? "" });
  const [opensAt, setOpensAt] = useState(setting?.opensAt ? local(setting.opensAt) : "");
  const words = (c: Course) => ({ title: c.title, summary: c.summary, area: c.area, level: c.level, interests: c.interests, skills: c.skills.join(", ") });
  const [text, setText] = useState(() => words(now));
  const [off, setOff] = useState<ReadonlySet<string>>(new Set(setting?.lessonsOff));
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const edit = (change: Partial<typeof text>) => {
    setProblem(null);
    setText((t) => ({ ...t, ...change }));
  };
  const total = lessonsOf(course).length;
  const original = JSON.stringify(text) === JSON.stringify(words(course)) && !off.size;

  const save = async () => {
    const wrong = accessProblem(access) ?? (!text.title.trim() || !text.summary.trim() || !text.area.trim() ? "Fill in the name, description and heading." : !text.interests.length ? "Choose at least one topic." : off.size >= total ? "Keep at least one lesson on, or hide the course." : null);
    if (wrong) return setProblem(wrong);
    setBusy(true);
    const failed = await onSave({
      ...accessSetting(access),
      ...(opensAt && access.access !== "hidden" ? { opensAt: new Date(opensAt).toISOString() } : {}),
      title: text.title,
      summary: text.summary,
      area: text.area,
      level: text.level,
      interests: text.interests,
      skills: text.skills.split(",").map((s) => s.trim()).filter(Boolean),
      lessonsOff: [...off],
    });
    setBusy(false);
    if (failed) return setProblem(failed);
    onClose();
  };

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={now.title}
      footer={
        <>
          {problem && (
            <p role="alert" className="mr-auto self-center text-[13px] text-danger-600">
              {problem}
            </p>
          )}
          <Button loading={busy} disabled={busy} onClick={() => void save()}>
            Save for everyone
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <AccessFields
          value={access}
          plans={plans}
          onChange={(d) => {
            setProblem(null);
            setAccess(d);
          }}
        />
        {access.access !== "hidden" && (
          <Field label="Opens on" htmlFor={`${id}-opens`} hint="Leave empty to open it now. Only admins see it before then.">
            <Input id={`${id}-opens`} type="datetime-local" value={opensAt} onChange={(e) => setOpensAt(e.target.value)} className="sm:w-64" />
          </Field>
        )}
        <Fold title="Name and details" hint="How it's listed and found">
          <div className="flex flex-col gap-4 pb-4">
            <Field label="Name" htmlFor={`${id}-title`} hint="A renamed course gets a plain cover, because its picture has the original name on it. Lesson pictures and certificates already given keep that name.">
              <Input id={`${id}-title`} maxLength={COURSE_TEXT.title} value={text.title} onChange={(e) => edit({ title: e.target.value })} />
            </Field>
            <Field label="Description" htmlFor={`${id}-summary`}>
              <Textarea id={`${id}-summary`} maxLength={COURSE_TEXT.summary} value={text.summary} onChange={(e) => edit({ summary: e.target.value })} className="min-h-20" />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Listed under" htmlFor={`${id}-area`} hint="Pick a heading, or type a new one.">
                <Input id={`${id}-area`} list={`${id}-areas`} maxLength={COURSE_TEXT.area} value={text.area} onChange={(e) => edit({ area: e.target.value })} />
                <datalist id={`${id}-areas`}>
                  {areas.map((a) => (
                    <option key={a} value={a} />
                  ))}
                </datalist>
              </Field>
              <Field label="Level" htmlFor={`${id}-level`}>
                <Select id={`${id}-level`} value={text.level} onChange={(e) => edit({ level: e.target.value as CourseLevel })}>
                  {LEVELS.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.label}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <div role="group" aria-labelledby={`${id}-topics`}>
              <p id={`${id}-topics`} className="mb-1.5 text-[13px] font-medium text-ink-2">
                Topics
              </p>
              <div className="flex flex-wrap gap-2">
                {INTERESTS.map((t) => {
                  const on = text.interests.includes(t.id);
                  return (
                    <Chip key={t.id} active={on} onClick={() => edit({ interests: on ? text.interests.filter((x) => x !== t.id) : [...text.interests, t.id] })}>
                      {t.label}
                    </Chip>
                  );
                })}
              </div>
            </div>
            <Field label="Skills it teaches" htmlFor={`${id}-skills`} hint="With commas between, written as job postings write them. Members whose jobs ask for one are offered the course.">
              <Textarea id={`${id}-skills`} value={text.skills} onChange={(e) => edit({ skills: e.target.value })} className="min-h-20" />
            </Field>
          </div>
        </Fold>
        <Fold title="Lessons" hint={off.size ? `${total - off.size} of ${total} on` : `All ${total} on`}>
          <div className="pb-4">
            <p className="text-[12px] text-ink-3">A lesson that&apos;s off isn&apos;t shown to anyone. The final assessment and exam can still ask about it.</p>
            {course.modules.map((m, i) => (
              <section key={m.title} aria-label={m.title}>
                <h3 className="mt-3 text-[13px] font-semibold text-ink-2">
                  {i + 1}. {m.title}
                </h3>
                <ul className="divide-y divide-line">
                  {m.lessons.map((l) => (
                    <li key={l.id} className="flex min-h-11 items-center justify-between gap-3 py-1 text-[13.5px] text-ink">
                      <span>
                        {l.id} {l.title} <span className="text-ink-3">{clock(l.seconds)}</span>
                      </span>
                      <Switch
                        checked={!off.has(l.id)}
                        label={`Show ${l.id} ${l.title}`}
                        onChange={(on) => {
                          setProblem(null);
                          setOff((o) => new Set(on ? [...o].filter((x) => x !== l.id) : [...o, l.id]));
                        }}
                      />
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </Fold>
        {!original && (
          <Button
            variant="ghost"
            size="sm"
            className="self-start"
            onClick={() => {
              edit(words(course));
              setOff(new Set());
            }}
          >
            Back to the original details and lessons
          </Button>
        )}
      </div>
    </Modal>
  );
}
