"use client";
import { useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { cn } from "@/lib/cn";

/** Neither side gets narrower than this, in pixels, nor than MIN percent of the row. */
const SIDE = 320;
const GAP = 24;
const MIN = 25;
const EVEN = 50;
const STEP = 4;

/** The left side's share of a row this wide, kept where both sides can still be used. */
export function shareWithin(percent: number, width: number): number {
  const least = width > GAP ? Math.min(EVEN, Math.max(MIN, (SIDE / (width - GAP)) * 100)) : MIN;
  return Math.round(Math.min(100 - least, Math.max(least, percent)) * 10) / 10;
}

function kept(name: string): number {
  try {
    const n = Number(window.localStorage.getItem(name));
    return n >= MIN && n <= 100 - MIN ? n : EVEN;
  } catch {
    return EVEN;
  }
}

/**
 * Two sides with a divider between them that is dragged, or moved with the arrow keys, to give either one more room.
 * A double click makes them even again. The width is remembered on this device under `name`. Below a laptop's width
 * the sides stack and there is no divider. Drawn only in the browser: it reads what was remembered as it starts.
 */
export function SplitPane({ name, label, left, right, className }: { name: string; /** What moving the divider does, read out. */ label: string; left: ReactNode; right: ReactNode; className?: string }) {
  const row = useRef<HTMLDivElement>(null);
  const [share, setShare] = useState(() => kept(name));
  const [dragging, setDragging] = useState(false);
  const now = useRef(share);
  const move = (percent: number) => {
    now.current = shareWithin(percent, row.current?.clientWidth ?? 0);
    setShare(now.current);
  };
  const keep = () => {
    try {
      window.localStorage.setItem(name, String(now.current));
    } catch {
      // Private browsing: it lasts for this visit.
    }
  };
  const drag = (e: PointerEvent) => {
    const box = row.current?.getBoundingClientRect();
    if (dragging && box) move(((e.clientX - box.left - GAP / 2) / (box.width - GAP)) * 100);
  };
  const drop = () => {
    if (!dragging) return;
    setDragging(false);
    keep();
  };
  const onKey = (e: KeyboardEvent) => {
    const to = { ArrowLeft: share - STEP, ArrowRight: share + STEP, Home: 0, End: 100 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    move(to);
    keep();
  };
  return (
    <div
      ref={row}
      style={{ "--left": `${share}fr`, "--right": `${100 - share}fr` } as CSSProperties}
      className={cn("lg:grid lg:grid-cols-[minmax(320px,var(--left))_24px_minmax(320px,var(--right))] lg:items-start", dragging && "select-none", className)}
    >
      <div className="min-w-0">{left}</div>
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label={label}
        aria-valuemin={MIN}
        aria-valuemax={100 - MIN}
        aria-valuenow={Math.round(share)}
        aria-valuetext={`Left side ${Math.round(share)}%, right side ${Math.round(100 - share)}%`}
        tabIndex={0}
        title="Drag to resize. Double-click to make both sides even."
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          setDragging(true);
        }}
        onPointerMove={drag}
        onPointerUp={drop}
        onPointerCancel={drop}
        onLostPointerCapture={drop}
        onDoubleClick={() => {
          move(EVEN);
          keep();
        }}
        onKeyDown={onKey}
        className="group relative hidden cursor-col-resize touch-none self-stretch rounded-full focus-visible:outline-2 focus-visible:outline-brand-500 lg:block"
      >
        <span aria-hidden className={cn("absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 rounded-full transition-colors group-hover:bg-brand-500", dragging ? "bg-brand-500" : "bg-line")} />
        <span aria-hidden className={cn("sticky top-[45dvh] mx-auto grid h-12 w-4 place-items-center rounded-full border bg-surface shadow-sm transition-colors group-hover:border-brand-500", dragging ? "border-brand-500" : "border-line-strong")}>
          <span className="h-5 w-1 border-x border-ink-3" />
        </span>
      </div>
      <div className="min-w-0 self-stretch">{right}</div>
    </div>
  );
}
