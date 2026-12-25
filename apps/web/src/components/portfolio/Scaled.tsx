"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import type { PortfolioContent } from "@/domain/portfolio/portfolio";
import { cn } from "@/lib/cn";
import { PortfolioView } from "./PortfolioView";

/**
 * The real page, drawn `at` this many pixels wide and shrunk to fit: a picture of it, not something to press or read out.
 * `scroll` names one that can be scrolled to its end. It is shrunk with `zoom`, which shrinks the space it takes and what
 * sticks to its top along with it, as a transform wouldn't.
 */
export function Scaled({ content, photoSrc, imageBase, at, scroll, className }: { scroll?: string; content: PortfolioContent; photoSrc?: string; imageBase: string; at: number; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setScale(e.contentRect.width / at));
    ro.observe(el);
    return () => ro.disconnect();
  }, [at]);
  // Kept while only the size changes, so dragging the space wider doesn't draw the page again at every step.
  const page = useMemo(() => <PortfolioView content={content} photoSrc={photoSrc} imageBase={imageBase} />, [content, photoSrc, imageBase]);
  return (
    <div ref={box} {...(scroll ? { role: "region", "aria-label": scroll, tabIndex: 0 } : { "aria-hidden": true, inert: true })} className={cn(scroll ? "overflow-y-auto overflow-x-hidden overscroll-contain" : "overflow-hidden", className)}>
      {scale > 0 && (
        <div aria-hidden inert style={scroll ? { width: at, zoom: scale } : { width: at, transform: `scale(${scale})`, transformOrigin: "0 0" }}>
          {page}
        </div>
      )}
    </div>
  );
}
