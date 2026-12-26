"use client";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent } from "react";
import type { PortfolioContent } from "@/domain/portfolio/portfolio";
import type { Ways } from "@/domain/portfolio/ways";
import { cn } from "@/lib/cn";
import { followInside } from "./follow";
import { PortfolioView, type PortfolioLinks } from "./PortfolioView";

const DRAFT = "draft-";

/**
 * The real page, drawn `at` this many pixels wide and shrunk to fit: a picture of it, not something to press or read out.
 * `scroll` names one that is read instead: it scrolls to its end and its links work (`followInside`). It is shrunk with `zoom`, which shrinks the space it takes and what
 * sticks to its top along with it, as a transform wouldn't.
 */
export function Scaled({ content, photoSrc, imageBase, at, scroll, ways, links, className }: { scroll?: string; ways?: Ways; links?: PortfolioLinks; content: PortfolioContent; photoSrc?: string; imageBase: string; at: number; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [{ scale, tall }, setFit] = useState({ scale: 0, tall: 0 });
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setFit({ scale: e.contentRect.width / at, tall: e.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, [at]);
  // Kept while only the size changes, so dragging the space wider doesn't draw the page again at every step.
  const page = useMemo(() => <PortfolioView content={content} photoSrc={photoSrc} imageBase={imageBase} ways={ways} links={links} ids={scroll ? DRAFT : undefined} />, [content, photoSrc, imageBase, ways, links, scroll]);
  return (
    <div ref={box} {...(scroll ? { role: "region", "aria-label": scroll, tabIndex: 0, onClickCapture: (e: MouseEvent) => followInside(e, box.current, DRAFT) } : { "aria-hidden": true, inert: true })} className={cn(scroll ? "overflow-y-auto overflow-x-hidden overscroll-contain" : "overflow-hidden", className)}>
      {scale > 0 && (
        <div style={scroll ? ({ width: at, zoom: scale, "--view": `${tall / scale}px` } as CSSProperties) : { width: at, transform: `scale(${scale})`, transformOrigin: "0 0" }}>
          {page}
        </div>
      )}
    </div>
  );
}
