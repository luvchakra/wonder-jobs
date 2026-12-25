"use client";
import { useState } from "react";
import { Flag, Star } from "lucide-react";
import { REVIEW_MAX, type CourseReviews as Reviews, type StoredReview } from "@/domain/skills/reviews";
import type { Course } from "@/domain/skills/courses";
import { Avatar } from "@/components/common/Avatar";
import { Button } from "@/components/common/Button";
import { Field, Textarea } from "@/components/common/Input";
import { Modal } from "@/components/common/Modal";
import { toast } from "@/components/feedback/Toast";
import { ReportSheet } from "@/components/network/FeedCard";
import { cn } from "@/lib/cn";
import { relativeTime } from "@/lib/format";
import { reviewPost } from "./useReviews";

/** Stars out of five; a part star is filled that far. */
export function Stars({ value, className = "size-4" }: { value: number; className?: string }) {
  return (
    <span role="img" aria-label={`${value} out of 5 stars`} className="inline-flex gap-0.5">
      {[0, 1, 2, 3, 4].map((i) => (
        <span key={i} aria-hidden className={cn("relative block", className)}>
          <Star className="absolute inset-0 size-full text-[#b4690e]" strokeWidth={1.6} />
          <span className="absolute inset-0 overflow-hidden" style={{ width: `${Math.min(1, Math.max(0, value - i)) * 100}%` }}>
            <Star className={cn("max-w-none text-[#b4690e]", className)} fill="currentColor" strokeWidth={1.6} />
          </span>
        </span>
      ))}
    </span>
  );
}

const people = (n: number) => `${n.toLocaleString("en-IN")} ${n === 1 ? "rating" : "ratings"}`;
const FIRST = 4;

/** What members who took the course say about it, and this member's own rating. Nothing until there is a rating, or this member may give one. */
export function CourseReviews({ course, reviews: r, reload }: { course: Course; reviews: Reviews; reload: () => Promise<void> }) {
  const [writing, setWriting] = useState(false);
  const [all, setAll] = useState(false);
  const [reporting, setReporting] = useState<StoredReview>();
  const shown = all ? r.reviews : r.reviews.slice(0, FIRST);
  if (!r.count && !r.mine && !r.mayReview) return null;
  return (
    <section id="reviews" aria-labelledby="reviews-title" className="scroll-mt-[calc(5rem+var(--tabs,0px))]">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 id="reviews-title" className="flex items-center gap-2 text-[20px] font-semibold tracking-tight text-ink">
          {r.average ? (
            <>
              <Star className="size-5 text-[#b4690e]" fill="currentColor" aria-hidden />
              {r.average.toFixed(1)} course rating · {people(r.count)}
            </>
          ) : (
            "Ratings and reviews"
          )}
        </h2>
        {r.mayReview && (
          <Button variant="outline" size="sm" onClick={() => setWriting(true)}>
            {r.mine ? "Change my review" : "Rate this course"}
          </Button>
        )}
      </div>
      {!r.count && <p className="mt-2 text-[14px] text-ink-3">No ratings yet.</p>}
      {r.count > 0 && (
        <ul aria-label="Ratings by stars" className="mt-3 flex max-w-md flex-col gap-1">
          {r.spread.map((n, i) => (
            <li key={i} className="flex items-center gap-3 text-[13px] text-ink-3">
              <span aria-hidden className="h-2 flex-1 overflow-hidden rounded-full bg-line">
                <span className="block h-full rounded-full bg-[#b4690e]" style={{ width: `${(n / r.count) * 100}%` }} />
              </span>
              <Stars value={5 - i} className="size-3.5" />
              <span className="w-10 text-right tabular-nums">{Math.round((n / r.count) * 100)}%</span>
            </li>
          ))}
        </ul>
      )}
      {(r.mine || shown.length > 0) && (
        <ul className="mt-4 grid gap-x-8 sm:grid-cols-2">
          {r.mine && <ReviewRow review={r.mine} mine />}
          {shown.map((x) => (
            <ReviewRow key={x.id} review={x} onReport={() => setReporting(x)} />
          ))}
        </ul>
      )}
      {r.reviews.length > FIRST && !all && (
        <Button variant="outline" className="mt-3" onClick={() => setAll(true)}>
          Show all reviews
        </Button>
      )}
      {writing && <ReviewSheet course={course} reviews={r} onClose={() => setWriting(false)} onSaved={reload} />}
      {reporting && (
        <ReportSheet
          title="Report this review"
          who={reporting.name}
          send={(reason) => reviewPost({ do: "report", course: course.slug, id: reporting.id, reason })}
          onClose={() => setReporting(undefined)}
          onDone={() => {
            setReporting(undefined);
            void reload();
          }}
        />
      )}
    </section>
  );
}

function ReviewRow({ review: r, mine, onReport }: { review: StoredReview; mine?: boolean; onReport?: () => void }) {
  const [open, setOpen] = useState(false);
  const long = r.text.length > 220;
  return (
    <li className="border-t border-line py-4">
      <div className="flex items-center gap-3">
        <Avatar name={r.name} size={40} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[14px] font-semibold text-ink">{mine ? "Your review" : r.name}</p>
          <p className="flex items-center gap-2 text-[12px] text-ink-3">
            <Stars value={r.stars} className="size-3.5" /> {relativeTime(r.at)}
          </p>
        </div>
        {onReport && (
          <button type="button" onClick={onReport} aria-label={`Report ${r.name}'s review`} title="Report" className="grid size-11 shrink-0 place-items-center rounded-full text-ink-4 hover:bg-bg-soft hover:text-ink">
            <Flag className="size-4" aria-hidden />
          </button>
        )}
      </div>
      {r.text && <p className={cn("mt-2 whitespace-pre-line break-words text-[14px] leading-relaxed text-ink-2", long && !open && "line-clamp-4")}>{r.text}</p>}
      {long && (
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="min-h-11 text-[13px] font-semibold text-brand-600 hover:underline">
          {open ? "Show less" : "Show more"}
        </button>
      )}
    </li>
  );
}

const SAID = ["", "Poor", "Fair", "Good", "Very good", "Excellent"];

function ReviewSheet({ course, reviews, onClose, onSaved }: { course: Course; reviews: Reviews; onClose: () => void; onSaved: () => Promise<void> }) {
  const [stars, setStars] = useState(reviews.mine?.stars ?? 0);
  const [text, setText] = useState(reviews.mine?.text ?? "");
  const [busy, setBusy] = useState<"save" | "remove">();
  const send = async (what: "save" | "remove") => {
    setBusy(what);
    try {
      // What goes and who sees it are both on this sheet, so the press is the confirmation.
      await reviewPost(what === "save" ? { do: "save", course: course.slug, stars, text, confirmed: true } : { do: "remove", course: course.slug });
      await onSaved();
      toast.success(what === "save" ? "Review posted" : "Review removed");
      onClose();
    } catch (e) {
      toast.error(what === "save" ? "Couldn't post it" : "Couldn't remove it", (e as Error).message);
      setBusy(undefined);
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      title="Rate this course"
      description={`Members who open the course see it as ${reviews.name}.`}
      size="sm"
      footer={
        <div className="flex w-full justify-end gap-2">
          {reviews.mine && (
            <Button variant="ghost" className="mr-auto" loading={busy === "remove"} disabled={!!busy} onClick={() => void send("remove")}>
              Remove
            </Button>
          )}
          <Button loading={busy === "save"} disabled={!stars || !!busy} onClick={() => void send("save")}>
            Post
          </Button>
        </div>
      }
    >
      <fieldset className="mb-4">
        <legend className="sr-only">Stars</legend>
        <div className="flex items-center gap-1">
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className="grid size-11 cursor-pointer place-items-center rounded-full has-focus-visible:outline-2 has-focus-visible:outline-brand-500">
              <input type="radio" name="stars" value={n} checked={stars === n} onChange={() => setStars(n)} className="sr-only" />
              <span className="sr-only">{`${n} ${n === 1 ? "star" : "stars"}, ${SAID[n]}`}</span>
              <Star className="size-8 text-[#b4690e]" fill={n <= stars ? "currentColor" : "none"} strokeWidth={1.5} aria-hidden />
            </label>
          ))}
          <span aria-hidden className="ml-2 text-[14px] font-medium text-ink-2">
            {SAID[stars]}
          </span>
        </div>
      </fieldset>
      <Field label="Your review (optional)" htmlFor="course-review">
        <Textarea id="course-review" rows={5} maxLength={REVIEW_MAX} value={text} onChange={(e) => setText(e.target.value)} />
      </Field>
    </Modal>
  );
}
