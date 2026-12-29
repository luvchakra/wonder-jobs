"use client";
import { useEffect, useState } from "react";
import { Award, ChevronRight } from "lucide-react";
import type { Certificate } from "@/domain/skills/study";
import { useFindText } from "@/wonderworks/find/text";
import { cn } from "@/lib/cn";

/** The certificates this member has earned, on the Skill Up page; nothing at all until there is one. */
export function MyCertificates() {
  const [list, setList] = useState<Certificate[]>([]);
  const text = useFindText();
  useEffect(() => {
    let off = false;
    fetch("/api/skill-up/certificates")
      .then((r) => (r.ok ? (r.json() as Promise<{ certificates: Certificate[] }>) : null))
      .then((d) => !off && d && setList(d.certificates))
      .catch(() => undefined);
    return () => {
      off = true;
    };
  }, []);
  if (!list.length) return null;
  return (
    <section aria-labelledby="certificates" className="mt-5 md:mt-8">
      <h2 id="certificates" className={cn("mb-2 md:mb-3", text.title)}>
        Your certificates
      </h2>
      <ul className="grid gap-2 md:gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {list.map((c) => (
          <li key={c.code}>
            <a href={`/certificate/${c.code}`} target="_blank" rel="noopener" className="flex min-h-14 items-center gap-3 rounded-[16px] border border-line bg-surface px-3 py-2 md:min-h-16 md:px-4 md:py-3 hover:bg-bg-soft">
              <span className="grid size-10 shrink-0 place-items-center rounded-[12px] bg-brand-100 text-brand-700">
                <Award className="size-5" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className={cn("block", text.title)}>{c.course}</span>
                <span className={cn("block", text.facts)}>
                  {new Date(c.at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })} · {c.percent}%
                </span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-ink-4" aria-hidden />
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
