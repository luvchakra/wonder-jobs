"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { OpenTo, PortfolioDraft, PortfolioSources } from "@/domain/portfolio/portfolio";
import type { PortfolioStatus } from "@/services/portfolio/client";
import { Input, Switch } from "@/components/common/Input";

const OPEN: { id: OpenTo; label: string; hint: string }[] = [
  { id: "public", label: "Anyone with the link", hint: "No account needed" },
  { id: "network", label: "WonderWorks network members", hint: "They sign in to open it" },
  { id: "connections", label: "My connections only", hint: "Nobody else can open it" },
];

/** Who may open the page, its address, and whether search engines may list it. */
export function SharingTab({ draft, sources, status, slugProblem, change, onUnpublish, busy }: { draft: PortfolioDraft; sources: PortfolioSources; status: PortfolioStatus | null; slugProblem: string; change: (patch: Partial<PortfolioDraft>) => void; onUnpublish: () => void; busy: boolean }) {
  const [host, setHost] = useState("");
  // eslint-disable-next-line react-hooks/set-state-in-effect -- the address is known only in the browser
  useEffect(() => setHost(window.location.host), []);
  const moved = status?.slug && draft.slug !== status.slug;
  return (
    <div className="flex flex-col gap-6">
      <fieldset>
        <legend className="text-[15px] font-semibold text-ink">Who can open it</legend>
        <div className="mt-1 flex flex-col divide-y divide-line">
          {OPEN.map((o) => (
            <label key={o.id} className="flex min-h-14 cursor-pointer items-center gap-3 py-2 text-[14px] text-ink">
              <input type="radio" name="pf-open" checked={draft.openTo === o.id} onChange={() => change({ openTo: o.id, ...(o.id === "public" ? {} : { indexable: false }) })} className="size-4 accent-brand-600" />
              <span>
                {o.label}
                <span className="block text-[12.5px] text-ink-3">{o.hint}</span>
              </span>
            </label>
          ))}
        </div>
        {!sources.onNetwork && (
          <p className="mt-1 text-[12.5px] text-ink-3">
            To have connections,{" "}
            <Link href="/app/network/profile" className="font-medium text-brand-600 hover:underline">
              join the network
            </Link>
            .
          </p>
        )}
      </fieldset>
      <div>
        <label htmlFor="pf-slug" className="text-[15px] font-semibold text-ink">
          Address
        </label>
        <div className="mt-2 flex items-center gap-1.5">
          <span className="shrink-0 text-[14px] text-ink-3">{host}/p/</span>
          <Input id="pf-slug" value={draft.slug} onChange={(e) => change({ slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]+/g, "-") })} maxLength={40} autoCapitalize="none" spellCheck={false} aria-invalid={!!slugProblem} aria-describedby="pf-slug-note" className="min-w-0 flex-1" />
        </div>
        <p id="pf-slug-note" className={slugProblem ? "mt-1.5 text-[12.5px] text-danger-600" : "mt-1.5 text-[12.5px] text-ink-3"}>
          {slugProblem || (moved ? "Once you publish, the old link stops working." : "")}
        </p>
      </div>
      {draft.openTo === "public" && (
        <div className="flex items-center justify-between gap-3 text-[14px] text-ink">
          <span>
            Let search engines list it
            <span className="block text-[12.5px] text-ink-3">So people can find it by your name</span>
          </span>
          <Switch checked={draft.indexable} onChange={(indexable) => change({ indexable })} label="Let search engines list it" />
        </div>
      )}
      {status?.slug && (
        <button type="button" onClick={onUnpublish} disabled={busy} className="min-h-10 self-start text-[14px] font-medium text-danger-600 hover:underline">
          Unpublish my page
        </button>
      )}
    </div>
  );
}
