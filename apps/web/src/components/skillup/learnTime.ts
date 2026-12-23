"use client";
import { useEffect } from "react";

/**
 * Counts the time a lesson is really playing (or being read) and reports it in as few requests as possible: when the
 * lesson changes or is finished, when the page is hidden or left, and every five minutes in between. A lesson opened for
 * under three seconds isn't reported. A report that fails is dropped: it must never get in the way of learning.
 */
interface Pending {
  course: string;
  lesson: string;
  seconds: number;
  done: boolean;
  audio: boolean;
}
const SHORTEST = 3;
const REPORT_MS = 5 * 60_000;
/** The longest gap between two looks at the clock that still counts: a laptop that slept wasn't learning. */
const LONGEST_GAP = 600;
let pending: Pending | null = null;
/** The lesson already counted as opened. */
let counted = "";
let since = 0;
let soon: ReturnType<typeof setTimeout> | undefined;

export function reportLearning() {
  clearTimeout(soon);
  const p = pending;
  if (!p || (p.seconds < SHORTEST && !p.done)) return;
  pending = null;
  const key = `${p.course}/${p.lesson}`;
  const open = counted !== key;
  counted = key;
  void fetch("/api/skill-up/activity", {
    method: "POST",
    headers: { "content-type": "application/json" },
    keepalive: true,
    body: JSON.stringify({ course: p.course, lesson: p.lesson, seconds: Math.round(p.seconds), open, done: p.done, audio: p.audio, touch: matchMedia("(pointer: coarse)").matches }),
  }).catch(() => {});
}

function at(course: string, lesson: string, audio?: boolean): Pending {
  if (pending && (pending.course !== course || pending.lesson !== lesson || (audio !== undefined && pending.audio !== audio))) {
    reportLearning();
    pending = null;
  }
  if (!pending) since = Date.now();
  return (pending ??= { course, lesson, seconds: 0, done: false, audio: !!audio });
}

/** The lesson was watched or read to its end. Reported a moment later, with its last seconds. */
export function finishedLearning(course: string, lesson: string) {
  at(course, lesson).done = true;
  clearTimeout(soon);
  soon = setTimeout(reportLearning, 1000);
}

/** Starts counting time to this lesson, up to `most` seconds; what it returns stops it. */
export function countLearning(course: string, lesson: string, audio = false, most = Infinity): () => void {
  let last = Date.now();
  let spent = 0;
  const count = () => {
    const now = Date.now();
    const gap = Math.min((now - last) / 1000, LONGEST_GAP, most - spent);
    last = now;
    if (gap <= 0) return;
    spent += gap;
    at(course, lesson, audio).seconds += gap;
    if (now - since >= REPORT_MS) reportLearning();
  };
  // Hidden or left, the page may never be asked again.
  const leave = () => {
    count();
    reportLearning();
  };
  const hidden = () => document.hidden && leave();
  const timer = setInterval(count, 60_000);
  document.addEventListener("visibilitychange", hidden);
  window.addEventListener("pagehide", leave);
  return () => {
    count();
    clearInterval(timer);
    document.removeEventListener("visibilitychange", hidden);
    window.removeEventListener("pagehide", leave);
  };
}

/** While `running`, the time goes to this lesson. */
export function useLearnTime(course: string, lesson: string, running: boolean, audio = false, most = Infinity) {
  useEffect(() => (running ? countLearning(course, lesson, audio, most) : undefined), [course, lesson, running, audio, most]);
  // Paused and then hidden, or the course left: what was counted is sent.
  useEffect(() => {
    const hidden = () => document.hidden && reportLearning();
    document.addEventListener("visibilitychange", hidden);
    return () => {
      document.removeEventListener("visibilitychange", hidden);
      reportLearning();
    };
  }, []);
}
