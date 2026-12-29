"use client";
import { useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { RECENT_COURSE_SEARCHES, useCareerStore } from "@/store/career";
import { RecentSearches, closeKeyboard, historyFor } from "@/wonderworks/find/parts";
import { useFindText } from "@/wonderworks/find/text";
import { cn } from "@/lib/cn";

const NONE: string[] = [];

/**
 * Skill Up's search box. The courses narrow as the words are typed; Enter (the keyboard's Search key) closes the
 * keyboard and keeps them among the member's last searches, which open under the box as Find's do (owner, 2026-12-29:
 * "When user clicks in the search box and it is empty … Show the last 5"). Opening a course a search found keeps its
 * words too (the page does that), so half-typed ones never fill the list.
 */
export function CourseSearch({ value, onValue }: { value: string; onValue: (text: string) => void }) {
  const [open, setOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const recent = useCareerStore((s) => s.recentCourseSearches) ?? NONE;
  const remember = useCareerStore((s) => s.rememberCourseSearch);
  const forget = useCareerStore((s) => s.forgetCourseSearch);
  const text = useFindText();
  const items = historyFor(recent.slice(0, RECENT_COURSE_SEARCHES), value);
  const shown = open && items.length > 0;
  const enter = (words: string) => {
    remember(words);
    setOpen(false);
    closeKeyboard();
  };
  return (
    <form
      role="search"
      className="relative min-w-0 flex-1"
      onSubmit={(e) => {
        e.preventDefault();
        enter(value);
      }}
      // Tab goes from the box into the list, which closes once the focus has left both.
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(e) => {
        if (e.key !== "Escape" || !shown) return;
        // The first Escape only closes the list; the browser would empty the box as well.
        e.preventDefault();
        input.current?.focus();
        setOpen(false);
      }}
    >
      <label className="relative flex h-11 items-center rounded-full border border-line bg-surface shadow-xs focus-within:border-brand-400 md:h-12">
        <Search className="pointer-events-none absolute left-3.5 size-4 text-ink-4" aria-hidden />
        <span className="sr-only">Search courses and lessons</span>
        <input
          ref={input}
          type="search"
          enterKeyHint="search"
          autoComplete="off"
          value={value}
          onChange={(e) => {
            onValue(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          aria-describedby={shown ? "recent-course-searches" : undefined}
          placeholder="Search courses, lessons or skills"
          className={cn("h-full w-full min-w-0 rounded-full bg-transparent pl-10 pr-12 outline-none [&::-webkit-search-cancel-button]:hidden", text.box)}
        />
        {value && (
          <button type="button" aria-label="Clear the search" onClick={() => onValue("")} className="absolute right-1 grid size-10 place-items-center rounded-full text-ink-3 hover:text-ink">
            <X className="size-4" aria-hidden />
          </button>
        )}
      </label>
      {shown && (
        <>
          <span id="recent-course-searches" className="sr-only">
            Your recent searches are listed after this box.
          </span>
          <RecentSearches
            items={items}
            onPick={(t) => {
              onValue(t);
              enter(t);
            }}
            onForget={(t) => {
              forget(t);
              input.current?.focus();
            }}
          />
        </>
      )}
    </form>
  );
}
