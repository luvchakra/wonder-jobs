"use client";
import { useEffect, useRef, useState } from "react";

/** Lessons' sound held as local files, so a locked phone needs no network to carry on. Only a few at a time. */
const KEEP = 3;

/** A moment of silence: an iPhone lets an audio player start by itself only after a tap has started it once. */
export function silence(): string {
  const samples = 800;
  const b = new DataView(new ArrayBuffer(44 + samples * 2));
  const text = (at: number, s: string) => [...s].forEach((c, i) => b.setUint8(at + i, c.charCodeAt(0)));
  text(0, "RIFF");
  b.setUint32(4, 36 + samples * 2, true);
  text(8, "WAVEfmt ");
  b.setUint32(16, 16, true);
  b.setUint16(20, 1, true);
  b.setUint16(22, 1, true);
  b.setUint32(24, 8000, true);
  b.setUint32(28, 16000, true);
  b.setUint16(32, 2, true);
  b.setUint16(34, 16, true);
  text(36, "data");
  b.setUint32(40, samples * 2, true);
  return URL.createObjectURL(new Blob([b.buffer], { type: "audio/wav" }));
}

/**
 * The sound of this lesson, and of the next one ahead of time, so the next can start while the phone is locked.
 * `null` while it's on its way; "failed" when it can't be had. Once a lesson's sound is here it stays for that lesson.
 */
export function useLessonAudio(course: string, lesson: string, next: string | undefined, want: boolean): string | "failed" | null {
  const [files, setFiles] = useState<Record<string, string>>({});
  const made = useRef(new Set<string>());
  useEffect(() => {
    const urls = made.current;
    return () => urls.forEach((u) => URL.revokeObjectURL(u));
  }, []);
  // One let go of gives its memory back.
  useEffect(() => {
    const kept = Object.values(files);
    for (const u of made.current)
      if (!kept.includes(u)) {
        URL.revokeObjectURL(u);
        made.current.delete(u);
      }
  }, [files]);
  // One player goes from course to course, and each has a lesson 1.1.
  const own = `${course}/${lesson}`;
  const here = files[own] ?? null;
  // The next lesson's waits for this one's.
  const ask = !want ? undefined : !here ? lesson : next && !files[`${course}/${next}`] ? next : undefined;
  useEffect(() => {
    if (!ask) return;
    const off = new AbortController();
    const asked = `${course}/${ask}`;
    const put = (value: string) =>
      setFiles((f) => {
        const all = Object.entries({ ...f, [asked]: value });
        const old = all.filter(([id]) => id !== own && id !== asked).slice(0, Math.max(0, all.length - KEEP));
        return Object.fromEntries(all.filter((x) => !old.includes(x)));
      });
    fetch(`/api/skill-up/courses/audio?course=${encodeURIComponent(course)}&lesson=${encodeURIComponent(ask)}`, { signal: off.signal })
      .then(async (r) => {
        if (!r.ok) throw new Error(String(r.status));
        const url = URL.createObjectURL(await r.blob());
        put(url);
        // Counted once it's in use, so the tidying above never lets go of a new one.
        queueMicrotask(() => made.current.add(url));
      })
      // The next lesson's is asked for again when it's that lesson's turn.
      .catch(() => !off.signal.aborted && ask === lesson && put("failed"));
    return () => off.abort();
  }, [course, lesson, own, ask]);
  return here;
}
