"use client";
import { useMemo, useState } from "react";
import { Check } from "lucide-react";
import { ACCENTS, ACCENT_IDS, CATEGORIES, TEMPLATES, templateById, type CategoryId, type FontId, type PortfolioTemplate } from "@/domain/portfolio/templates";
import { buildPortfolio, orderOf, type PortfolioDraft, type PortfolioSources } from "@/domain/portfolio/portfolio";
import { cn } from "@/lib/cn";
import { Select } from "@/components/common/Input";
import { Tabs } from "@/components/common/Tabs";
import { FONT_STACK } from "./fonts";
import { Scaled } from "./Scaled";

/** The draft in another template: its own colour, lettering and order, everything else as chosen. */
const inTemplate = (d: PortfolioDraft, t: PortfolioTemplate): PortfolioDraft => ({ ...d, template: t.id, accent: "", font: "", order: orderOf(t.id) });

function Choice({ t, draft, sources, photoSrc, imageBase, onPick }: { t: PortfolioTemplate; draft: PortfolioDraft; sources: PortfolioSources; photoSrc?: string; imageBase: string; onPick: () => void }) {
  const on = draft.template === t.id;
  const content = useMemo(() => buildPortfolio(on ? draft : inTemplate(draft, t), sources), [on, draft, t, sources]);
  return (
    <button type="button" role="radio" aria-checked={on} aria-label={`${t.name}: ${t.hint}`} onClick={onPick} className="group w-[220px] shrink-0 snap-start text-left sm:w-auto">
      <span className={cn("relative block overflow-hidden rounded-[12px] border-2 transition-colors", on ? "border-brand-500" : "border-line group-hover:border-line-strong")}>
        <Scaled content={content} photoSrc={photoSrc} imageBase={imageBase} at={900} className="aspect-[4/5]" />
        {on && (
          <span className="absolute right-2 top-2 grid size-6 place-items-center rounded-full bg-brand-500 text-white">
            <Check className="size-4" aria-hidden />
          </span>
        )}
      </span>
      <span className="mt-2 block text-[14px] font-semibold text-ink">{t.name}</span>
      <span className="block text-[12.5px] leading-snug text-ink-3">{t.hint}</span>
    </button>
  );
}

/** Templates by who they're for, each shown with the member's own page in it, then its colour and lettering. */
export function DesignTab({ draft, sources, photoSrc, imageBase, change }: { draft: PortfolioDraft; sources: PortfolioSources; photoSrc?: string; imageBase: string; change: (patch: Partial<PortfolioDraft>) => void }) {
  const chosen = templateById(draft.template);
  const [cat, setCat] = useState<CategoryId>(chosen.category);
  const mode = chosen.palette.mode;
  const accent = draft.accent || chosen.accent;
  return (
    <div className="flex flex-col gap-6">
      <div>
        <Tabs value={cat} onChange={setCat} label="Kind of template" className="sm:flex-wrap sm:overflow-visible" items={CATEGORIES.map((c) => ({ value: c.id, label: c.label }))} />
        <div role="radiogroup" aria-label="Template" className="mt-4 flex snap-x gap-3 overflow-x-auto pb-2 wj-scrollbar-none sm:grid sm:grid-cols-[repeat(auto-fit,minmax(130px,1fr))] sm:items-start sm:overflow-visible">
          {TEMPLATES.filter((t) => t.category === cat).map((t) => (
            <Choice key={t.id} t={t} draft={draft} sources={sources} photoSrc={photoSrc} imageBase={imageBase} onPick={() => draft.template !== t.id && change(inTemplate(draft, t))} />
          ))}
        </div>
      </div>
      <div className="flex flex-wrap items-end gap-x-8 gap-y-4">
        <div>
          <p id="pf-colour" className="text-[13px] font-medium text-ink-2">
            Colour
          </p>
          <div role="radiogroup" aria-labelledby="pf-colour" className="mt-2 flex flex-wrap gap-1">
            {ACCENT_IDS.map((id) => (
              <button key={id} type="button" role="radio" aria-checked={accent === id} aria-label={ACCENTS[id].label} title={ACCENTS[id].label} onClick={() => change({ accent: id === chosen.accent ? "" : id })} className="grid size-10 place-items-center rounded-full">
                <span className={cn("grid size-7 place-items-center rounded-full ring-1 ring-line", accent === id && "ring-2 ring-ink ring-offset-2 ring-offset-surface")} style={{ background: ACCENTS[id][mode] }} />
              </button>
            ))}
          </div>
        </div>
        <label className="block text-[13px] font-medium text-ink-2">
          <span className="mb-2 block">Lettering</span>
          <Select value={draft.font || chosen.font} onChange={(e) => change({ font: e.target.value === chosen.font ? "" : (e.target.value as FontId) })} className="h-10 w-44">
            {(Object.keys(FONT_STACK) as FontId[]).map((f) => (
              <option key={f} value={f}>
                {FONT_STACK[f].label}
              </option>
            ))}
          </Select>
        </label>
      </div>
    </div>
  );
}
