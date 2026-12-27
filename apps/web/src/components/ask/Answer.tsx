import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { answerParts } from "@/domain/wonder/question";
import type { ReplyLink } from "@/domain/wonder/reply";

/**
 * How Wonder answers anywhere (owner, 2026-12-27: "this should be the format for any answer or revert from wonder"): a
 * sentence, points, then the pages it points to, one row each. `bleed` takes the rows to the edges of the box it is in.
 */
export function Answer({ text, links = [], bleed = "-mx-4" }: { text: string; links?: ReplyLink[]; bleed?: string }) {
  return (
    <>
      <div className="flex flex-col gap-2.5">
        {answerParts(text).map((p, i) =>
          typeof p === "string" ? (
            <p key={i} className="break-words">
              {p}
            </p>
          ) : (
            <ul key={i} className="flex list-disc flex-col gap-1.5 pl-5 marker:text-ink-3">
              {p.map((x, k) => (
                <li key={k} className="break-words">
                  {x}
                </li>
              ))}
            </ul>
          ),
        )}
      </div>
      {links.length > 0 && (
        <ul className={`${bleed} mt-3 divide-y divide-line border-t border-line`}>
          {links.map((i) => (
            <li key={i.id}>
              <Link href={i.href} className="flex min-h-12 items-center gap-3 px-4 py-2.5 hover:bg-surface-2">
                <span className="min-w-0 flex-1">
                  <span className="block break-words text-[14px] font-medium text-ink">{i.label}</span>
                  {i.hint && <span className="block break-words text-[12px] text-ink-3">{i.hint}</span>}
                </span>
                <ArrowRight className="size-4 shrink-0 text-ink-4" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
