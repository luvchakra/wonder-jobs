"use client";
import { useRef, useState } from "react";
import { ArrowDown, ArrowUp, ChevronDown, ImagePlus, Plus, Trash2 } from "lucide-react";
import { AUDIENCES, MAX_CUSTOM, MAX_NOTE, SECTIONS, isOn, safeUrl, type Audience, type CustomEntry, type PortfolioDraft, type PortfolioSources, type SectionId, type SourceItem } from "@/domain/portfolio/portfolio";
import { NET_STATUSES } from "@/domain/network/network";
import { newId } from "@/lib/ids";
import { cn } from "@/lib/cn";
import { portfolioApi } from "@/services/portfolio/client";
import { Button, IconButton } from "@/components/common/Button";
import { Field, Input, Select, Switch, Textarea } from "@/components/common/Input";
import { toast } from "@/components/feedback/Toast";

type Change = (patch: Partial<PortfolioDraft>) => void;
type OwnList = "offers" | "achievements" | "work" | "links";
const OWN: Partial<Record<SectionId, { list: OwnList; add: string; title: string; detail?: string; url?: string; picture?: boolean }>> = {
  offers: { list: "offers", add: "Add something you do", title: "What you do, in a few words", detail: "How, with an example from your work" },
  highlights: { list: "achievements", add: "Add an achievement", title: "What you achieved", detail: "More about it (optional)", url: "Link (optional)" },
  work: { list: "work", add: "Add a piece of work", title: "Name", detail: "What it is, and your part in it", url: "Link (optional)", picture: true },
  links: { list: "links", add: "Add a link", title: "Name (GitHub, Behance…)", url: "Address" },
};

function Row({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex min-h-12 items-center justify-between gap-3 text-[14px] text-ink">
      {label}
      <Switch checked={checked} onChange={onChange} label={label} />
    </div>
  );
}

/** One entry the member may show: ticked or not, with where a suggestion came from. */
function Pick({ i, on, toggle }: { i: SourceItem; on: boolean; toggle: () => void }) {
  const small = [i.sub, i.when, i.why].filter(Boolean).join(" · ");
  return (
    <label className="flex min-h-11 cursor-pointer items-start gap-3 py-2 text-[14px] text-ink">
      <input type="checkbox" checked={on} onChange={toggle} className="mt-0.5 size-4 shrink-0 accent-brand-600" />
      <span className="min-w-0">
        <span className="block break-words leading-snug">{i.title}</span>
        {small && <span className="block break-words text-[12.5px] text-ink-3">{small}</span>}
      </span>
    </label>
  );
}

function Own({ e, spec, set, remove }: { e: CustomEntry; spec: NonNullable<(typeof OWN)[SectionId]>; set: (patch: Partial<CustomEntry>) => void; remove: () => void }) {
  const file = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const badUrl = e.url && !safeUrl(e.url);
  const upload = async (f: File | undefined) => {
    if (!f) return;
    setBusy(true);
    try {
      set({ image: await portfolioApi.addPicture(f) });
    } catch (x) {
      toast.error("Couldn't add the picture", (x as Error).message);
    } finally {
      setBusy(false);
      if (file.current) file.current.value = "";
    }
  };
  return (
    <div className="flex flex-col gap-2 rounded-[12px] bg-surface-2 p-3">
      <div className="flex items-center gap-2">
        <Input value={e.title} onChange={(x) => set({ title: x.target.value })} placeholder={spec.title} aria-label={spec.title} maxLength={120} className="min-w-0 flex-1" />
        <IconButton label={`Remove ${e.title || "this"}`} onClick={remove}>
          <Trash2 className="size-4" aria-hidden />
        </IconButton>
      </div>
      {spec.detail && <Textarea value={e.detail} onChange={(x) => set({ detail: x.target.value })} placeholder={spec.detail} aria-label={spec.detail} maxLength={600} rows={2} />}
      {spec.url && <Input value={e.url} onChange={(x) => set({ url: x.target.value })} placeholder={spec.url} aria-label={spec.url} aria-invalid={!!badUrl} inputMode="url" maxLength={500} />}
      {badUrl && <p className="text-[12.5px] text-danger-600">That isn&apos;t a web address, so it won&apos;t show.</p>}
      {spec.picture && (
        <div className="flex items-center gap-3">
          {e.image && (
            // eslint-disable-next-line @next/next/no-img-element -- the member's own picture, from our API
            <img src={`${portfolioApi.pictures}/${e.image}`} alt="" className="h-14 w-20 rounded-[8px] object-cover" />
          )}
          <Button size="sm" variant="ghost" loading={busy} icon={<ImagePlus className="size-4" aria-hidden />} onClick={() => file.current?.click()}>
            {e.image ? "Change picture" : "Add a picture"}
          </Button>
          {e.image && (
            <button type="button" onClick={() => set({ image: "" })} className="min-h-10 text-[13px] font-medium text-ink-3 hover:text-ink">
              Remove
            </button>
          )}
          <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(x) => void upload(x.target.files?.[0])} />
        </div>
      )}
    </div>
  );
}

function AddInterest({ add }: { add: (t: string) => void }) {
  const [t, setT] = useState("");
  return (
    <form
      className="mt-2 flex gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (t.trim()) add(t.trim());
        setT("");
      }}
    >
      <Input value={t} onChange={(e) => setT(e.target.value)} placeholder="Add an interest" aria-label="Add an interest" maxLength={50} className="min-w-0 flex-1" />
      <Button type="submit" variant="outline" disabled={!t.trim()}>
        Add
      </Button>
    </form>
  );
}

function SectionRow({ id, at, count, draft, sources, change, open, onOpen }: { id: SectionId; at: number; count: number; draft: PortfolioDraft; sources: PortfolioSources; change: Change; open: boolean; onOpen: () => void }) {
  const meta = SECTIONS.find((s) => s.id === id)!;
  const from = sources.items[id] ?? [];
  const own = OWN[id];
  const name = draft.titles[id] || meta.label;
  const mine = own ? draft[own.list] : [];
  const showing = id === "about" ? (draft.about || sources.about ? 1 : 0) : from.filter((i) => isOn(draft, i)).length + (own ? mine.filter((e) => (id === "links" ? safeUrl(e.url) : e.title)).length : id === "interests" ? draft.interests.length : 0);
  const total = id === "about" ? showing : from.length + (own ? mine.length : id === "interests" ? draft.interests.length : 0);
  const move = (by: -1 | 1) => {
    const order = [...draft.order];
    [order[at], order[at + by]] = [order[at + by], order[at]];
    change({ order });
  };
  const toggle = (i: SourceItem) => {
    const list = i.auto ? "off" : "on";
    change({ [list]: draft[list].includes(i.key) ? draft[list].filter((k) => k !== i.key) : [...draft[list], i.key] });
  };
  const setOwn = (list: OwnList, next: CustomEntry[]) => change({ [list]: next });
  const hidden = draft.audience[id] === "hidden";
  return (
    <li className="py-1">
      <div className="flex items-center gap-2">
        <button type="button" aria-expanded={open} onClick={onOpen} className="flex min-h-14 min-w-0 flex-1 items-center gap-2 text-left">
          <ChevronDown className={cn("size-4 shrink-0 text-ink-4 transition-transform", !open && "-rotate-90")} aria-hidden />
          <span className="min-w-0">
            <span className={cn("block truncate text-[15px] font-medium", hidden || !showing ? "text-ink-3" : "text-ink")}>{name}</span>
            <span className="block text-[12.5px] text-ink-3">{id === "about" ? (showing ? "Written" : "Empty, not shown") : showing ? `${showing} of ${total} shown` : total ? "None chosen" : "Empty, so it doesn't show"}</span>
          </span>
        </button>
        <Select value={draft.audience[id]} onChange={(e) => change({ audience: { ...draft.audience, [id]: e.target.value as Audience } })} aria-label={`Who sees ${name}`} className="h-10 w-auto min-w-0 max-w-[46%]">
          {AUDIENCES.map((a) => (
            <option key={a.id} value={a.id}>
              {a.label}
            </option>
          ))}
        </Select>
      </div>
      {open && (
        <div className="flex flex-col gap-3 pb-4 pl-6">
          <p className="text-[12.5px] text-ink-3">{meta.from}.</p>
          {id === "about" && <Textarea value={draft.about} onChange={(e) => change({ about: e.target.value })} placeholder={sources.about || "A few lines about you"} aria-label="About" maxLength={2000} rows={6} />}
          {from.length > 0 && (
            <div className="flex flex-col">
              {from.map((i) => (
                <div key={i.key}>
                  <Pick i={i} on={isOn(draft, i)} toggle={() => toggle(i)} />
                  {(id === "experience" || id === "work") && isOn(draft, i) && (
                    <Textarea value={draft.notes[i.key] ?? ""} onChange={(e) => change({ notes: { ...draft.notes, [i.key]: e.target.value } })} placeholder={i.text || "Tell it in a sentence or two (optional)"} aria-label={`The story of ${i.title}`} maxLength={MAX_NOTE} rows={3} className="mb-3" />
                  )}
                </div>
              ))}
            </div>
          )}
          {id === "interests" && (
            <div>
              {draft.interests.length > 0 && (
                <ul className="flex flex-wrap gap-1.5">
                  {draft.interests.map((t) => (
                    <li key={t}>
                      <button type="button" onClick={() => change({ interests: draft.interests.filter((x) => x !== t) })} aria-label={`Remove ${t}`} className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-line px-3 text-[13px] text-ink hover:border-line-strong">
                        {t} <span aria-hidden>×</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {draft.interests.length < 20 && <AddInterest add={(t) => !draft.interests.includes(t) && change({ interests: [...draft.interests, t] })} />}
            </div>
          )}
          {own && (
            <>
              {mine.map((e) => (
                <Own key={e.id} e={e} spec={own} set={(patch) => setOwn(own.list, mine.map((x) => (x.id === e.id ? { ...x, ...patch } : x)))} remove={() => setOwn(own.list, mine.filter((x) => x.id !== e.id))} />
              ))}
              {mine.length < MAX_CUSTOM && (
                <Button variant="outline" size="sm" className="self-start" icon={<Plus className="size-4" aria-hidden />} onClick={() => setOwn(own.list, [...mine, { id: newId("e"), title: "", detail: "", url: "", image: "" }])}>
                  {own.add}
                </Button>
              )}
            </>
          )}
          <div className="flex items-end gap-2">
            <Field label="Section title" className="min-w-0 flex-1" htmlFor={`pf-t-${id}`}>
              <Input id={`pf-t-${id}`} value={draft.titles[id] ?? ""} onChange={(e) => change({ titles: { ...draft.titles, [id]: e.target.value } })} placeholder={meta.label} maxLength={40} />
            </Field>
            <IconButton label={`Move ${name} up`} variant="outline" size="lg" disabled={at === 0} onClick={() => move(-1)}>
              <ArrowUp className="size-4" aria-hidden />
            </IconButton>
            <IconButton label={`Move ${name} down`} variant="outline" size="lg" disabled={at === count - 1} onClick={() => move(1)}>
              <ArrowDown className="size-4" aria-hidden />
            </IconButton>
          </div>
        </div>
      )}
    </li>
  );
}

/** What's on the page: the top of it, then every section with who sees it; a section opens to choose its entries. */
export function ContentTab({ draft, sources, change }: { draft: PortfolioDraft; sources: PortfolioSources; change: Change }) {
  const [open, setOpen] = useState<SectionId | "top" | null>(null);
  return (
    <ul className="divide-y divide-line">
      <li className="py-1">
        <button type="button" aria-expanded={open === "top"} onClick={() => setOpen(open === "top" ? null : "top")} className="flex min-h-14 w-full items-center gap-2 text-left">
          <ChevronDown className={cn("size-4 shrink-0 text-ink-4 transition-transform", open !== "top" && "-rotate-90")} aria-hidden />
          <span className="min-w-0">
            <span className="block text-[15px] font-medium text-ink">First and last words</span>
            <span className="block truncate text-[12.5px] text-ink-3">{["Name", "headline", draft.tagline && "opening line", draft.photo && sources.hasPhoto && "photo", draft.location && sources.location && "place"].filter(Boolean).join(", ")}. Everyone who opens the page sees it</span>
          </span>
        </button>
        {open === "top" && (
          <div className="flex flex-col gap-2 pb-4 pl-6">
            <Field label="Opening line" htmlFor="pf-tagline">
              <Input id="pf-tagline" value={draft.tagline} onChange={(e) => change({ tagline: e.target.value })} placeholder="The first thing a visitor reads" maxLength={200} />
            </Field>
            <Field label="Closing line" htmlFor="pf-closing">
              <Input id="pf-closing" value={draft.closing} onChange={(e) => change({ closing: e.target.value })} placeholder="Get in touch" maxLength={200} />
            </Field>
            <Field label="Headline" htmlFor="pf-headline">
              <Input id="pf-headline" value={draft.headline} onChange={(e) => change({ headline: e.target.value })} placeholder={sources.headline || "What you do, in one line"} maxLength={160} />
            </Field>
            {sources.hasPhoto && <Row label="Photo" checked={draft.photo} onChange={(photo) => change({ photo })} />}
            {sources.location && <Row label={`Place (${sources.location})`} checked={draft.location} onChange={(location) => change({ location })} />}
            {sources.onNetwork && <Row label="Connect button to my network profile" checked={draft.connect} onChange={(connect) => change({ connect })} />}
            {NET_STATUSES.map((s) => (
              <Row key={s.id} label={s.label} checked={draft.statuses.includes(s.id)} onChange={(v) => change({ statuses: v ? [...draft.statuses, s.id] : draft.statuses.filter((x) => x !== s.id) })} />
            ))}
          </div>
        )}
      </li>
      {draft.order.map((id, at) => (
        <SectionRow key={id} id={id} at={at} count={draft.order.length} draft={draft} sources={sources} change={change} open={open === id} onOpen={() => setOpen(open === id ? null : id)} />
      ))}
    </ul>
  );
}
