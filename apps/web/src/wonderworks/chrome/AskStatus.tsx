"use client";
import { useEffect, useState } from "react";
import type { Command } from "@/lib/useAskWonder";

/** What Ask Wonder found, read out by a screen reader once typing pauses: how many answers, and the one Enter opens. */
export function askStatusText(q: string, results: Pick<Command, "label">[]): string {
  if (!q.trim() || !results.length) return "";
  return `${results.length} ${results.length === 1 ? "result" : "results"}. Press Enter for: ${results[0].label}`;
}

export function AskStatus({ q, results }: { q: string; results: Pick<Command, "label">[] }) {
  const text = askStatusText(q, results);
  const [said, setSaid] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setSaid(text), 700);
    return () => clearTimeout(t);
  }, [text]);
  return (
    <p role="status" className="sr-only">
      {said}
    </p>
  );
}
