"use client";
import { useEffect, useRef, useState } from "react";
import type { PortfolioContent } from "@/domain/portfolio/portfolio";
import { cn } from "@/lib/cn";
import { PortfolioView } from "./PortfolioView";

/** The real page, drawn `at` this many pixels wide and shrunk to fit: a picture of it, not something to press or read out. */
export function Scaled({ content, photoSrc, imageBase, at, className }: { content: PortfolioContent; photoSrc?: string; imageBase: string; at: number; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setScale(e.contentRect.width / at));
    ro.observe(el);
    return () => ro.disconnect();
  }, [at]);
  return (
    <div ref={box} aria-hidden inert className={cn("overflow-hidden", className)}>
      {scale > 0 && (
        <div style={{ width: at, transform: `scale(${scale})`, transformOrigin: "0 0" }}>
          <PortfolioView content={content} photoSrc={photoSrc} imageBase={imageBase} />
        </div>
      )}
    </div>
  );
}
