"use client";
import { useRef, useState } from "react";
import { clock } from "@/domain/skills/courses";
import { cn } from "@/lib/cn";

/** How far the lesson is, how much has loaded, and a small picture of the moment under the pointer. */
export function SeekBar({ src, time, duration, buffered, onSeek, onScrub }: { /** The video to show moments of; none with the sound alone. */ src?: string; time: number; duration: number; buffered: number; onSeek: (t: number) => void; /** The moment picture is showing. */ onScrub: (on: boolean) => void }) {
  const bar = useRef<HTMLDivElement>(null);
  const preview = useRef<HTMLVideoElement>(null);
  const wanted = useRef(0);
  /** The moment under the pointer; null when it's away. */
  const [at, setAt] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const share = (t: number) => (duration ? Math.min(100, Math.max(0, (t / duration) * 100)) : 0);
  const moment = (x: number) => {
    const r = bar.current!.getBoundingClientRect();
    return Math.min(1, Math.max(0, (x - r.left) / r.width)) * duration;
  };
  // One seek at a time: the picture catches up with the pointer when the last seek lands.
  const picture = () => {
    const v = preview.current;
    if (v && !v.seeking && v.readyState > 0 && Math.abs(v.currentTime - wanted.current) > 0.2) v.currentTime = wanted.current;
  };
  const point = (x: number) => {
    const t = moment(x);
    wanted.current = t;
    setAt(t);
    onScrub(true);
    picture();
    return t;
  };
  const stop = () => {
    setDragging(false);
    setAt(null);
    onScrub(false);
  };
  const shown = dragging && at !== null ? at : time;
  return (
    <div
      ref={bar}
      role="slider"
      tabIndex={0}
      aria-label="Seek"
      aria-valuemin={0}
      aria-valuemax={Math.floor(duration)}
      aria-valuenow={Math.floor(shown)}
      aria-valuetext={`${clock(Math.floor(shown))} of ${clock(Math.floor(duration))}`}
      className="group/seek pointer-events-auto relative flex h-6 w-full cursor-pointer touch-none items-center"
      onPointerDown={(e) => {
        if (!duration || e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        setDragging(true);
        point(e.clientX);
      }}
      onPointerMove={(e) => duration > 0 && (dragging || e.pointerType === "mouse") && point(e.clientX)}
      onPointerUp={(e) => {
        if (!dragging) return;
        onSeek(moment(e.clientX));
        stop();
      }}
      onPointerCancel={stop}
      onPointerLeave={() => !dragging && stop()}
    >
      <span className={cn("relative block w-full rounded-full bg-white/30 transition-[height]", dragging ? "h-1.5" : "h-1 group-hover/seek:h-1.5")}>
        <span className="absolute inset-y-0 left-0 rounded-full bg-white/40" style={{ width: `${share(buffered)}%` }} />
        <span className="absolute inset-y-0 left-0 rounded-full bg-brand-500" style={{ width: `${share(shown)}%` }} />
        <span className={cn("absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-brand-500 ring-2 ring-white transition-transform", dragging && "scale-125")} style={{ left: `${share(shown)}%` }} />
      </span>
      {at !== null && (
        <span className="pointer-events-none absolute bottom-full mb-2 flex w-40 -translate-x-1/2 flex-col items-center gap-1" style={{ left: `clamp(5rem, ${share(at)}%, calc(100% - 5rem))` }}>
          {src && <video ref={preview} src={src} muted playsInline preload="auto" aria-hidden tabIndex={-1} onLoadedData={picture} onSeeked={picture} className="aspect-video w-full rounded-[8px] bg-black object-contain ring-2 ring-white/80" />}
          <span className="rounded-full bg-black/70 px-2 py-0.5 text-[12px] font-semibold tabular-nums text-white">{clock(Math.floor(at))}</span>
        </span>
      )}
    </div>
  );
}
