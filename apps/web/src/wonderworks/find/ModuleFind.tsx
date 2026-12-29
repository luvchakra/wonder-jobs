"use client";
import { OWN_KEY, postedOnWonderWorks } from "./own";
import { useRouter } from "next/navigation";
import { askHref, looksLikeQuestion } from "@/domain/wonder/question";
import { memo, useEffect, useEffectEvent, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useStore } from "zustand";
import { RefreshCw, Search } from "lucide-react";
import { EmptyState, ErrorState } from "@/components/common/States";
import { WonderSearching } from "@/components/brand/WonderSearching";
import { useBottomBar } from "@/wonderworks/chrome/MobileNav";
import { useDictation } from "@/lib/dictation";
import { useUIStore } from "@/store/ui";
import { moduleStore } from "@/wonderworks/store";
import type { ModuleId } from "@/wonderworks/manifest";
import { CourseHints } from "@/components/skillup/CourseHints";
import { cn } from "@/lib/cn";
import { useSecondLayout } from "@/lib/ui";
import { useModuleNav } from "@/wonderworks/chrome/useModuleNav";
import { CardRail, ChipRow, Section, SectionHeader, Sections } from "@/wonderworks/ui2/parts";
import { SkeletonCard, SkeletonRegion } from "@/wonderworks/ui2/Skeleton";
import { useVisitor } from "./visitor";
import { closestLine, closestToRefine, type Closest } from "./closest";
import { ChoiceChips, ClosestNote, DictationNotes, FIND_AREA, FIND_FORM, FIND_PILL_WIDE, FIND_REFINE, FIND_ROW, FIND_SUBMIT, FIND_TOP_BOX, PillButton, closeKeyboard, RefineCheck, RefinePanel, RefinePlaces, RefineSelect, RefineToggle, ResultsGrid, ResultsLine, SearchBox, SearchSubmit, SearchingBanner, ShowMore, SortSelect, historyFor, refineSectionClass } from "./parts";

/**
 * A WonderWorks module's Find (docs/WONDERWORKS_PLATFORM.md §4.1), with the jobs portal's structure and parts: the
 * search box (microphone, clear, recent searches), one row of Refine, the module's pill facets and the round Search
 * button, the Refine panel, the line that says how many and from where, the cards, and the same empty states. A module
 * plugs in only its own fields (`facets`), its search, its card and its sheet. Opening the page searches nothing.
 */

/** One Refine field a module adds. `pill`: also shown in the row under the search box (at most two). `corner`: the check box at Refine's top right. */
export type FacetSpec =
  | { key: string; label: string; kind: "chips"; options: { value: string; label: string }[]; any: string; pill?: (value: string | undefined) => string; className?: string }
  | { key: string; label: string; kind: "select"; options: { value: string; label: string }[]; any: string; className?: string }
  | { key: string; label: string; kind: "check"; title?: string; corner?: boolean };

/** What each facet is set to; unset is undefined, a check box is "1". */
export type FacetValues = Record<string, string | undefined>;

export type SourceState = "ok" | "empty" | "needs_setup" | "unavailable" | "skipped";
export interface FindRun<L> {
  searched: { query: string; places: string[] };
  results: L[];
  /** Nothing answered the search in full: `results` are the closest ones, and this is what was let go. */
  closest?: Closest;
  sources: { id: string; name: string; state: SourceState; count: number; message?: string }[];
}

export interface ModuleFindProps<L extends { id: string }> {
  /** Jobs only on its public Find; inside the app it has its own page. */
  module: ModuleId;
  /** Refine's "WonderWorks only" check (default on). */
  ownFilter?: boolean;
  /** Which results were posted on WonderWorks, where `origin`/`outside` don't say (Co-founders: its own source). */
  isOwn?: (l: L) => boolean;
  /** "internship" / "internships". */
  noun: { one: string; many: string };
  placeholder: string;
  /** What to search for when nothing was searched before (e.g. the student's course); undefined asks. */
  startWords?: string;
  facets: FacetSpec[];
  /** The orders the list can take; the first is where it starts. */
  sorts: Record<string, string>;
  /** `signal` aborts when the person presses Stop; a module may pass it to its fetch (its result is dropped either way). */
  search: (query: string, places: string[], signal?: AbortSignal) => Promise<FindRun<L>>;
  refine: (list: L[], values: FacetValues, sort: string) => { kept: L[]; hidden: number };
  Card: React.ComponentType<{ item: L; onOpen: (id: string) => void }>;
  Sheet?: React.ComponentType<{ item: L | null; onClose: () => void }>;
  /** Before the first search, and when the words are missing. */
  idle: { title: string; body: string };
  /** No longer shown: a search without words shows the module's latest listings (owner, 2026-11-01). */
  needWords?: string;
  dictateHint: string;
  /** Worldwide only: Refine offers no Location and every search is anywhere (e.g. Scholarships & Projects). */
  global?: boolean;
  /** What this module is about, in Skill Up's words ("Teaching"): the courses suggested when the search itself names none. */
  coursesAbout?: string;
  /**
   * What a model may read to pick the courses and community (`usePicks`): the words and the listings' titles; only the
   * words where listings are people (Co-founders); nothing where a search says something about someone's health (Therapists).
   */
  aiReads?: "search" | "words" | "nothing";
  /** Always shown between the search box and the results (e.g. Therapists' crisis helplines). */
  notice?: React.ReactNode;
  /** The skills a listing asks for, so a course can say how many of the results ask for what it teaches. Keep it stable. */
  skillsOf?: (l: L) => string[];
}

const PAGE = 24;
/** Seconds since the search started, ticking once a second while it runs (it unmounts when the search ends). */
function SearchClock() {
  const [s, setS] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setS((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, []);
  return <span className="tabular-nums">{s} s</span>;
}

/** What a run was for, in words: its query, or the latest listings when it had none. */
const forWhat = (query: string, start = false) => (query ? `${start ? "For" : "for"} “${query}”` : start ? "Latest listings" : "· latest");
const noop = () => () => undefined;
const STATE_LABEL: Record<SourceState, string> = { ok: "", empty: "none found", needs_setup: "Needs setup", unavailable: "Unavailable", skipped: "not asked" };
const NONE: string[] = [];
const NO_VALUES: FacetValues = {};
const set = (v: FacetValues) => Object.values(v).filter((x) => x !== undefined && x !== "").length;

export function ModuleFind<L extends { id: string }>({ module, noun, placeholder, startWords, facets, sorts, search, refine, Card, Sheet, idle, dictateHint, global = false, ownFilter = true, isOwn = postedOnWonderWorks, coursesAbout, skillsOf, aiReads = "search", notice }: ModuleFindProps<L>) {
  const store = moduleStore(module);
  // Someone without an account (./visitor.tsx): the same search, without what needs one.
  const visitor = useVisitor();
  const recent = store((s) => s.recentSearches);
  const forget = store((s) => s.forgetSearch);
  // Persisted values exist only in the browser: read them after mount, so the first render matches the server's.
  const mounted = useSyncExternalStore(noop, () => true, () => false);
  const [typed, setTyped] = useState<string | null>(null);
  // The last search, as stored: opening Find shows it again and searches nothing.
  const stored = useStore(store, (s) => s.lastRun);
  const run = mounted ? (stored as FindRun<L> | null) : null;
  // The second UI (domain/platform/ui.ts): before the first search, Find shows what this browser already holds — the
  // recent searches and the saved listings — as sections, and skeleton cards while a first search runs. Nothing is
  // fetched for it.
  const second = useSecondLayout();
  const savedAt = useStore(store, (s) => s.saved);
  const savedItems = useStore(store, (s) => s.items);
  const savedHref = useModuleNav().find((t) => t.label === "Saved")?.href;
  const savedList = useMemo(
    () =>
      mounted && second
        ? Object.entries(savedAt)
            .filter(([id]) => savedItems[id])
            .sort((a, b) => b[1].localeCompare(a[1]))
            .map(([id]) => savedItems[id] as L)
        : [],
    [mounted, second, savedAt, savedItems],
  );
  // The box shows the words the shown results were searched for: empty after a search without words (cleared with ×),
  // so a reload never brings back an older search. Before any search, the module's starting words (or the last ones).
  const draft = typed ?? (mounted ? (run ? run.searched.query : (recent[0] ?? startWords ?? "")) : "");
  const [boxFocused, setBoxFocused] = useState(false);
  const dictation = useDictation({ textAtStart: () => draft, onText: setTyped });
  // Refine's saved choices, places and sort live in the module's synced store, so a reload keeps them
  // (owner, 2026-11-07: "ensure all saved refine items are persisted in all modules"). Read after mount, like the run.
  const savedRefine = useStore(store, (s) => s.refine);
  const keptRefine = mounted ? savedRefine : null;
  const places = keptRefine?.places ?? NONE;
  const setPlaces = (p: string[]) => store.getState().setRefine({ places: p });
  // What Refine shows while open (saved with Save), and what the list uses.
  const values: FacetValues = keptRefine?.values ?? NO_VALUES;
  const setValues = (v: FacetValues) => store.getState().setRefine({ values: Object.fromEntries(Object.entries(v).filter((e): e is [string, string] => typeof e[1] === "string")) });
  const [editing, setEditing] = useState<FacetValues>({});
  const sort = keptRefine?.sort && keptRefine.sort in sorts ? keptRefine.sort : Object.keys(sorts)[0];
  const setSort = (v: string) => store.getState().setRefine({ sort: v });
  const [busy, setBusy] = useState<{ query: string; places: string[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [limit, setLimit] = useState(PAGE);
  const [open, setOpen] = useState<string | null>(null);
  const [showSources, setShowSources] = useState(false);

  // Refine is Find's own panel (the same one Jobs' Find opens): leaving Find closes it.
  const more = useUIStore((s) => s.refineOpen);
  const setMore = useUIStore((s) => s.setRefineOpen);
  useEffect(() => () => setMore(false), [setMore]);
  useBottomBar(more);
  const [section, setSection] = useState<string | null>(null);
  const openRefine = (at?: string) => {
    setEditing(values);
    setMore(true);
    setSection(at ?? null);
  };
  useEffect(() => {
    if (!more || !section) return;
    const el = document.getElementById(`wj-refine-${section}`);
    el?.scrollIntoView({ block: "center", behavior: "smooth" });
    el?.focus({ preventScroll: true });
    const t = setTimeout(() => setSection(null), 1600);
    return () => clearTimeout(t);
  }, [more, section]);

  // The search in progress, so Stop can end it: its result is dropped and the list stays as it was.
  const inFlight = useRef<AbortController | null>(null);
  useEffect(() => () => inFlight.current?.abort(), []);
  const stop = () => {
    inFlight.current?.abort();
    inFlight.current = null;
    setBusy(null);
  };
  const router = useRouter();
  const go = async (text = draft, anyway = false) => {
    // A question gets its answer, on Ask Wonder, not a search for its words (owner, 2026-12-25). Where words are never sent
    // to a model (Therapists), everything typed is a search.
    if (!anyway && !visitor && aiReads !== "nothing" && looksLikeQuestion(text)) {
      router.push(askHref(text, { from: module }));
      return;
    }
    // Every way a search starts (Enter, the arrow, a recent search, Search again) brings the keyboard down first.
    closeKeyboard();
    setBoxFocused(false);
    // No words: the module's latest listings (owner, 2026-11-01), not an error.
    const q = text.trim();
    inFlight.current?.abort();
    const ctrl = new AbortController();
    inFlight.current = ctrl;
    setError(null);
    setBusy({ query: q, places });
    try {
      const r = await search(q, places, ctrl.signal);
      if (ctrl.signal.aborted) return;
      if (q) store.getState().rememberSearch(q);
      store.getState().setLastRun(r);
      setLimit(PAGE);
      setShowSources(false);
    } catch (e) {
      if (!ctrl.signal.aborted) setError((e as Error).message);
    } finally {
      if (inFlight.current === ctrl) {
        inFlight.current = null;
        setBusy(null);
      }
    }
  };

  // Opened to search for something (Ask Wonder's "Search Internships for…"): searched once, then dropped from the address.
  const arrive = useEffectEvent((words: string) => {
    setTyped(words);
    void go(words, true);
  });
  useEffect(() => {
    const words = new URLSearchParams(window.location.search).get("search")?.trim();
    if (!words) return;
    const t = setTimeout(() => {
      window.history.replaceState(null, "", window.location.pathname);
      arrive(words);
    });
    return () => clearTimeout(t);
  }, []);

  // "WonderWorks only" (owner, 2026-11-03): only what was posted here, in every module where Find mixes in outside sources.
  // When Refine would hide every result, the closest ones are listed instead, under a line that says so (./closest.ts).
  const { kept, hidden, missed } = useMemo(() => {
    const keep = (list: L[], v: FacetValues) => {
      const r = refine(list, v, sort).kept;
      return v[OWN_KEY] === "1" ? r.filter(isOwn) : r;
    };
    const all = run?.results ?? [];
    const met = keep(all, values);
    if (met.length || !all.length) return { kept: met, hidden: all.length - met.length, missed: null };
    const near = closestToRefine(all, values, keep);
    return { kept: near.list, hidden: all.length - near.list.length, missed: near.missed };
  }, [refine, run, values, sort, isOwn]);
  const closest = !!run && kept.length > 0 && (!!missed || !!run.closest);
  const labelOf = (key: string) => (key === OWN_KEY ? "WonderWorks only" : (facets.find((f) => f.key === key)?.label ?? key));
  const visible = kept.slice(0, limit);
  const asked = useMemo(() => (skillsOf ? kept.map(skillsOf) : undefined), [kept, skillsOf]);
  const titles = useMemo(() => (aiReads === "search" ? kept.map((l) => (l as { title?: string }).title ?? "") : NONE), [kept, aiReads]);
  const hints = visitor ? null : <CourseHints query={run?.searched.query ?? ""} skills={asked} titles={titles} noun={noun.many} module={module} about={coursesAbout} settled={!busy} ai={aiReads !== "nothing"} />;
  const pills = facets.filter((f): f is Extract<FacetSpec, { kind: "chips" }> => f.kind === "chips" && !!f.pill).slice(0, 2);
  const corner = facets.find((f): f is Extract<FacetSpec, { kind: "check" }> => f.kind === "check" && !!f.corner);
  const shownValues = more ? editing : values;
  // One per Refine setting, as on Jobs' Find: each facet set, and places picked.
  const count = set(shownValues) + (places.length ? 1 : 0);
  const where = run?.searched.places.length ? ` in ${run.searched.places.join(", ")}` : " anywhere";
  const answered = run?.sources.filter((s) => s.state === "ok" || s.state === "empty").length ?? 0;
  const clear = () => {
    setEditing({});
    // One write: every choice, place and the sort back to the start.
    store.getState().setRefine({ values: {}, places: [], sort: undefined });
  };

  const field = (f: FacetSpec) => {
    const v = editing[f.key];
    const put = (x: string | undefined) => setEditing((e) => ({ ...e, [f.key]: x || undefined }));
    if (f.kind === "chips")
      return (
        <div key={f.key} id={`wj-refine-${f.key}`} role="group" aria-label={f.label} tabIndex={-1} className={cn(refineSectionClass(section === f.key), f.className)}>
          {f.label}
          <ChoiceChips options={[{ value: "", label: f.any, isDefault: true }, ...f.options]} value={v ?? ""} onPick={put} />
        </div>
      );
    if (f.kind === "select")
      return (
        <RefineSelect key={f.key} label={f.label} value={v ?? ""} onChange={put} options={[{ value: "", label: f.any }, ...f.options]} className={f.className} />
      );
    return f.corner ? null : <RefineCheck key={f.key} label={f.label} title={f.title} checked={v === "1"} onChange={(on) => put(on ? "1" : undefined)} className="min-h-7" />;
  };

  return (
    // Under the page's 20px top padding, the search box sits 8px from the top bar: the same gap as between it and the chips.
    <div className="-mt-3">
      <h1 className="wj-sr-only">Find {noun.many}</h1>
      {busy && (
        <SearchingBanner
          aside={
            <>
              <WonderSearching size={32} />
              {/* Stop: the search ends and the list stays as it was before it started (as on Jobs' Find). */}
              <button type="button" onClick={stop} className="inline-flex min-h-8 items-center rounded-full border border-brand-300 bg-surface px-2.5 text-[12px] font-medium text-brand-700 hover:bg-brand-100">
                Stop
              </button>
            </>
          }
        >
          <div className="min-w-0 flex-1 space-y-0.5 pt-1">
            <p className="text-[15px] font-semibold leading-5 text-ink">Searching {noun.many}…</p>
            <p className="break-words text-[13px] leading-[18px] text-ink-2">
              {busy.query ? `For “${busy.query}”` : `The latest ${noun.many}`}
              {busy.places.length ? ` in ${busy.places.join(", ")}` : " · anywhere"}
            </p>
            {/* What it's doing, in numbers it knows: how many sources it asks (the last search's count for this
                module), and how long it has taken so far. */}
            <p className="text-[12px] leading-4 text-ink-3">
              {run?.sources.length ? `Asking all ${run.sources.length} ${run.sources.length === 1 ? "source" : "sources"}` : "Asking every source"}
              {busy.query ? ", removing repeats" : ", newest first"} · <SearchClock />
            </p>
          </div>
        </SearchingBanner>
      )}
      <div className={cn(FIND_AREA, "mb-3 flex flex-col gap-2")}>
        <form
          className={FIND_FORM}
          onSubmit={(e) => {
            e.preventDefault();
            setBoxFocused(false);
            void go();
          }}
        >
          <SearchBox
            value={draft}
            onValue={setTyped}
            onClear={() => setTyped("")}
            placeholder={placeholder}
            label={`Search ${noun.many}`}
            dictation={dictation}
            dictateLabel="what you're looking for"
            focused={boxFocused}
            onFocused={setBoxFocused}
            history={historyFor(recent, draft)}
            onPick={(t) => {
              setTyped(t);
              void go(t);
            }}
            onForget={(t) => forget(t)}
            className={FIND_TOP_BOX}
          />
          {/* Refine, the module's own two facets and the search — one row, as on Jobs' Find; from 1024px Refine sits just before Search. */}
          <div className={FIND_ROW}>
            <RefineToggle open={more} count={count} onToggle={() => (more ? setMore(false) : openRefine())} className={FIND_REFINE} />
            {pills.map((p, i) => (
              <PillButton key={p.key} label={p.label} shown={p.pill!(shownValues[p.key])} open={more} onClick={() => openRefine(p.key)} className={i === 0 ? FIND_PILL_WIDE : "shrink-0"} />
            ))}
            <SearchSubmit label="Search" className={FIND_SUBMIT} />
          </div>
        </form>
        <DictationNotes dictation={dictation} hint={dictateHint} />
        {more && (
          <RefinePanel
            backLabel={`Back to ${noun.many}`}
            onBack={() => setMore(false)}
            // The same place in every module (owner, 2026-11-03): WonderWorks only right after the back arrow, then the module's own check, on one line.
            corner={
              <div className="flex min-w-0 flex-1 flex-nowrap items-center justify-start gap-x-3 overflow-x-auto whitespace-nowrap [&_input]:size-4 [&_label]:gap-1.5">
                {ownFilter && <RefineCheck label="WonderWorks only" title="Only listings posted on WonderWorks, not ones from outside sources" checked={editing[OWN_KEY] === "1"} onChange={(on) => setEditing((e) => ({ ...e, [OWN_KEY]: on ? "1" : undefined }))} />}
                {corner && <RefineCheck label={corner.label} title={corner.title} checked={editing[corner.key] === "1"} onChange={(on) => setEditing((e) => ({ ...e, [corner.key]: on ? "1" : undefined }))} />}
              </div>
            }
            onSave={() => {
              setValues(editing);
              setLimit(PAGE);
              setMore(false);
            }}
            links={
              (set(editing) > 0 || places.length > 0) && (
                <button type="button" onClick={clear} className="inline-flex min-h-8 items-center font-medium text-ink-3 hover:text-ink hover:underline">
                  Clear refinements
                </button>
              )
            }
          >
            {facets.map(field)}
            {!global && <RefinePlaces places={places} onChange={setPlaces} />}
          </RefinePanel>
        )}
      </div>

      {notice}
      {error ? (
        <ErrorState title="Couldn't search" body={error} />
      ) : !run ? (
        busy ? (
          second ? (
            <SkeletonRegion label={`Searching ${noun.many}`} className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: 6 }, (_, i) => (
                <SkeletonCard key={i} />
              ))}
            </SkeletonRegion>
          ) : null
        ) : second && mounted && (recent.length > 0 || savedList.length > 0) ? (
          // The parts carry their own 16px gutter, so the rail can run to the screen's edge.
          <Sections className="-mx-4 pt-2 md:-mx-6 lg:-mx-8">
            {recent.length > 0 && (
              <Section>
                <SectionHeader title="Recent searches" />
                <ChipRow
                  label="Recent searches"
                  chips={recent.slice(0, 8).map((t) => ({ id: t, label: t }))}
                  onPick={(t) => {
                    setTyped(t);
                    void go(t);
                  }}
                  className="py-0"
                />
              </Section>
            )}
            {savedList.length > 0 && (
              <Section>
                <SectionHeader title="Saved" subtitle={`${savedList.length.toLocaleString("en-IN")} saved ${savedList.length === 1 ? noun.one : noun.many}`} seeAllHref={savedHref} />
                <CardRail label={`Saved ${noun.many}`}>
                  {savedList.slice(0, 8).map((l) => (
                    <Card key={l.id} item={l} onOpen={setOpen} />
                  ))}
                </CardRail>
              </Section>
            )}
          </Sections>
        ) : (
          <EmptyState icon={<Search className="size-5" aria-hidden />} title={idle.title} body={idle.body} />
        )
      ) : kept.length === 0 ? (
        <EmptyState
          icon={<Search className="size-5" aria-hidden />}
          title={run.searched.query ? `Nothing found for “${run.searched.query}”` : `No ${noun.many} yet`}
          body={
            run.sources.some((s) => s.state === "needs_setup" || s.state === "unavailable")
                ? `None of the sources that answered list that${where}; some couldn't be asked (see the sources below). Try other words, or fewer of them.`
                : `No source lists that${where} right now. Try other words, or fewer of them.`
          }
        />
      ) : (
        <>
          <h2 className="wj-sr-only">Results</h2>
          {closest && (
            <ClosestNote
              {...closestLine({ noun: noun.many, query: run.searched.query, places: run.searched.places, closest: run.closest, missed: missed?.map((m) => ({ label: labelOf(m.key), count: m.count })) })}
              action={
                missed || run.closest !== "words"
                  ? {
                      label: "Change Refine",
                      onClick: () => {
                        openRefine();
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      },
                    }
                  : undefined
              }
            />
          )}
          <ResultsLine
            summary={closest ? `Showing the ${kept.length.toLocaleString("en-IN")} closest from ${answered} ${answered === 1 ? "source" : "sources"}` : `Showing ${kept.length.toLocaleString("en-IN")} ${kept.length === 1 ? noun.one : noun.many} ${forWhat(run.searched.query)}${where === " anywhere" ? "" : where} from ${answered} ${answered === 1 ? "source" : "sources"}${hidden ? ` · ${hidden} hidden by Refine` : ""}`}
            sort={Object.keys(sorts).length > 1 && <SortSelect value={sort} labels={sorts} onChange={setSort} />}
          />
          <ResultsGrid label={`${noun.one[0].toUpperCase()}${noun.one.slice(1)} results`} between={hints}>
            {visible.map((l) => (
              <Item key={l.id} item={l} Card={Card} onOpen={setOpen} />
            ))}
          </ResultsGrid>
          <ShowMore left={kept.length - visible.length} shown={visible.length} onClick={() => setLimit((n) => n + PAGE)} />
        </>
      )}

      {/* No results to sit among: the same row under what the page says. */}
      {mounted && !busy && !kept.length && hints && <ul className="mt-4">{hints}</ul>}

      {/* What the list is from — every source's count a tap away — under the results, out of the way. */}
      {run && !busy && (
        <div className="mb-4 mt-6 text-[13px]">
          <p className="flex items-center gap-1.5 text-ink-3">
            <button type="button" onClick={() => setShowSources((v) => !v)} aria-expanded={showSources} className="min-w-0 text-left underline-offset-2 hover:underline">
              Searched {answered} of {run.sources.length} {run.sources.length === 1 ? "source" : "sources"} {forWhat(run.searched.query)}{run.searched.places.length ? ` in ${run.searched.places.join(", ")}` : ""}
            </button>
            <button type="button" onClick={() => void go(run.searched.query)} aria-label="Search again" title="Search again" className="-my-1 shrink-0 rounded-full p-2 text-brand-600 hover:bg-brand-50">
              <RefreshCw className="size-3.5" aria-hidden />
            </button>
          </p>
          {showSources && (
            <ul aria-label="Sources" className="mt-2 space-y-1">
              {run.sources.map((s) => (
                <li key={s.id} className="flex justify-between gap-3">
                  <span className="text-ink-2">{s.name}</span>
                  <span className="text-ink-3">{s.state === "ok" ? s.count : s.state === "skipped" && s.message ? s.message : STATE_LABEL[s.state]}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {Sheet && <Sheet item={kept.find((l) => l.id === open) ?? null} onClose={() => setOpen(null)} />}
    </div>
  );
}

/** One card in the results, with its id-taking handler, so a card re-renders only when its own listing changes. */
const Item = memo(function Item<L extends { id: string }>({ item, Card, onOpen }: { item: L; Card: React.ComponentType<{ item: L; onOpen: (id: string) => void }>; onOpen: (id: string) => void }) {
  return (
    <li>
      <Card item={item} onOpen={onOpen} />
    </li>
  );
}) as <L extends { id: string }>(p: { item: L; Card: React.ComponentType<{ item: L; onOpen: (id: string) => void }>; onOpen: (id: string) => void }) => React.ReactElement;
