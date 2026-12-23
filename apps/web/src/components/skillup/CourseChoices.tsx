"use client";
import { useState } from "react";
import { Check } from "lucide-react";
import { EXPERIENCE, type CoursePrefs } from "@/domain/skills/courseCatalogue";
import type { InterestId } from "@/domain/skills/courses";
import { Modal } from "@/components/common/Modal";
import { Button } from "@/components/common/Button";
import { cn } from "@/lib/cn";

/** Work experience and interests, asked once in a sheet; starts from what the member's Career Profile says. */
export function CourseChoices({ value, topics, onSave, onClose }: { value: CoursePrefs; topics: { id: InterestId; label: string }[]; onSave: (p: CoursePrefs) => void; onClose: () => void }) {
  const [experience, setExperience] = useState(value.experience);
  const [interests, setInterests] = useState(value.interests);
  const chip = (on: boolean) => cn("flex min-h-11 items-center gap-1.5 rounded-full border px-4 text-[14px] font-medium transition-colors", on ? "border-brand-500 bg-brand-50 text-brand-700" : "border-line bg-surface text-ink-2 hover:border-brand-200");
  return (
    <Modal
      open
      onClose={onClose}
      title="Choose courses for you"
      footer={
        <Button
          className="w-full"
          onClick={() => {
            onSave({ experience, interests });
            onClose();
          }}
        >
          Show my courses
        </Button>
      }
    >
      <div className="flex flex-col gap-6 pb-2">
        <fieldset>
          <legend className="mb-2 text-[14px] font-semibold text-ink">Your work experience</legend>
          <div className="grid grid-cols-3 gap-2">
            {EXPERIENCE.map((e) => (
              <button key={e.id} type="button" aria-pressed={experience === e.id} onClick={() => setExperience(experience === e.id ? undefined : e.id)} className={cn("flex min-h-16 flex-col items-center justify-center rounded-[14px] border px-1 text-center transition-colors", experience === e.id ? "border-brand-500 bg-brand-50 text-brand-700" : "border-line bg-surface text-ink-2 hover:border-brand-200")}>
                <span className="text-[14px] font-semibold">{e.label}</span>
                <span className="text-[12px] opacity-80">{e.hint}</span>
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="mb-2 text-[14px] font-semibold text-ink">What interests you</legend>
          <div className="flex flex-wrap gap-2">
            {topics.map((t) => {
              const on = interests.includes(t.id);
              return (
                <button key={t.id} type="button" aria-pressed={on} onClick={() => setInterests(on ? interests.filter((x) => x !== t.id) : [...interests, t.id])} className={chip(on)}>
                  {on && <Check className="size-4" aria-hidden />}
                  {t.label}
                </button>
              );
            })}
          </div>
        </fieldset>
      </div>
    </Modal>
  );
}
