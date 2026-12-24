"use client";
import { useEffect, useRef, useState } from "react";
import { placeOf, readArrow, type Kind, type Vec } from "@/domain/skills/bloch";
import { cn } from "@/lib/cn";
import { createBall, type Ball } from "./ball";

export const KIND: Record<Kind, string> = { definite: "text-ink-3", superposition: "text-warning-600", entangled: "text-brand-700" };

const SPIN = 0.2;
const KEYS: Record<string, [across: number, down: number]> = { ArrowLeft: [SPIN, 0], ArrowRight: [-SPIN, 0], ArrowUp: [0, SPIN], ArrowDown: [0, -SPIN] };

/** One qubit: its ball in 3D, to drag or turn with the arrow keys, and what its arrow says. `turned` changes to bring the front back. */
export function QubitBall({ q, arrow, turning, turned, crowded }: { /** Three across: on a phone the words are shorter, or need two lines. */ crowded: boolean; q: number; arrow: Vec; turning?: { axis: Vec; trail: readonly Vec[] }; turned: number }) {
  const host = useRef<HTMLDivElement>(null);
  const ball = useRef<Ball | null>(null);
  const [flat, setFlat] = useState(false);
  useEffect(() => {
    try {
      ball.current = createBall(host.current!);
    } catch {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- only the browser can say whether it draws in 3D
      setFlat(true);
    }
    return () => {
      ball.current?.dispose();
      ball.current = null;
    };
  }, []);
  useEffect(() => ball.current?.show(arrow, turning));
  useEffect(() => ball.current?.front(), [turned]);
  const read = readArrow(arrow);
  const place = placeOf(arrow);
  return (
    <li className="min-w-0 flex-1 rounded-[14px] bg-bg-soft p-1.5 sm:p-2">
      <p className="flex items-baseline justify-between gap-1 px-1 text-[14px] text-ink-2 max-sm:text-[12px]">
        <span className="font-semibold text-ink">q{q}</span>
        <span className="truncate">{place}</span>
      </p>
      <div
        ref={host}
        role="group"
        tabIndex={flat ? undefined : 0}
        aria-label={`Ball for q${q}${place ? `, arrow at ${place}` : ""}. The arrow keys turn it.`}
        onKeyDown={(e) => {
          const by = KEYS[e.key];
          if (!by) return;
          e.preventDefault();
          ball.current?.spin(...by);
        }}
        className="relative aspect-square max-h-[min(24vh,260px)] w-full group-data-full/full:max-h-[42vh] cursor-grab overflow-hidden rounded-[10px] active:cursor-grabbing"
      >
        {flat && <p className="grid h-full place-items-center px-2 text-center text-[12px] text-ink-3">This browser can&apos;t draw in 3D. The odds below still work.</p>}
      </div>
      <p className="flex flex-wrap justify-between gap-x-2 px-1 text-[12px] tabular-nums text-ink-2">
        <span>
          <span className={cn(crowded && "max-sm:sr-only")}>Chance of </span>1: {read.one}%
        </span>
        <span>Length {read.length.toFixed(2)}</span>
      </p>
      <p className={cn("px-1 text-[12px] font-semibold leading-snug", crowded && "max-sm:min-h-[2lh]", KIND[read.kind])}>{read.says}</p>
    </li>
  );
}
