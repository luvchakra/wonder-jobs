"use client";
import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FileUp, MapPin, Pencil, RefreshCw, Sparkles, X } from "lucide-react";
import type { ReadinessBlocker, RelevanceNote } from "@/domain/jobs/readiness";
import { STAGES } from "@/domain/workflow/stages";
import type { JobSearch } from "@/lib/useJobSearch";
import { emptyListCopy } from "@/domain/jobs/readiness";
import { foundNothing } from "@/lib/useJobSearch";
import { useCareerStore } from "@/store/career";
import { useJobsStore } from "@/store/jobs";
import { useUIStore } from "@/store/ui";
import { useResumeFilesStore } from "@/store/resumeFiles";
import { useWorkflowStore } from "@/store/workflow";
import { Button } from "@/components/common/Button";
import { WonderSearching } from "@/components/brand/WonderSearching";
import { Chip, Input } from "@/components/common/Input";
import { toast } from "@/components/feedback/Toast";
import { relativeTime } from "@/lib/format";
import { changeHref, wantedLine } from "@/modules/jobs/searchAs";
import { DEFAULT_PROFILE_NAME, profileNameOf } from "@/domain/career/profileName";
import type { CareerRole } from "@/domain/career/roles";
import { cn } from "@/lib/cn";
import { track } from "@/lib/analytics";
import { SearchingBanner } from "@/wonderworks/find/parts";

/* ------------------------------------------------------------------ blocker */

/**
 * The one thing between the candidate and relevant jobs, done right here — no trip to another page
 * unless the step genuinely lives there (reading a CV into the profile).
 */
export function ReadinessBlockerCard({ blocker }: { blocker: ReadinessBlocker }) {
  return (
    <section aria-labelledby="readiness-title" className="wj-card p-5 md:p-6">
      {blocker.kind === "profile" && <ProfileStep blocker={blocker} />}
      {blocker.kind === "role" && <RoleStep suggested={blocker.suggested} />}
      {blocker.kind === "sources" && <SourcesStep blocker={blocker} />}
    </section>
  );
}

function ProfileStep({ blocker }: { blocker: Extract<ReadinessBlocker, { kind: "profile" }> }) {
  const router = useRouter();
  const upload = useResumeFilesStore((s) => s.upload);
  const base = useCareerStore((s) => s.baseResume);
  const setBase = useCareerStore((s) => s.setBaseResume);
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const onPick = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try {
      const meta = await upload(file);
      if (!base) setBase({ kind: "upload", id: meta.id });
      track("jobs_readiness_action", { step: "cv_uploaded" });
      router.push(`/app/career-dna?fill=${encodeURIComponent(meta.id)}`);
    } catch (e) {
      toast.error("Upload didn't work", e instanceof Error ? e.message : undefined);
      setBusy(false);
    }
  };
  return (
    <>
      <p className="wj-eyebrow mb-1">One step to your jobs</p>
      <h2 id="readiness-title" className="text-[20px] font-semibold text-ink">
        {blocker.hasResume ? "Fill your profile from your CV" : "Add your CV"}
      </h2>
      <p className="mt-1 text-[14px] text-ink-3">Wonder matches every job to your experience. It reads your roles, skills and level from your CV — you check what it found before anything is saved.</p>
      <div className="mt-4 flex flex-wrap gap-2">
        {blocker.hasResume && blocker.resumeFileId ? (
          <Button href={`/app/career-dna?fill=${encodeURIComponent(blocker.resumeFileId)}`} icon={<Sparkles className="size-4" aria-hidden />}>
            Read my CV
          </Button>
        ) : (
          <>
            <input ref={input} type="file" accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" className="sr-only" aria-label="Choose your CV" onChange={(e) => onPick(e.target.files?.[0])} />
            <Button loading={busy} onClick={() => input.current?.click()} icon={<FileUp className="size-4" aria-hidden />}>
              Upload CV (PDF or Word)
            </Button>
          </>
        )}
      </div>
      <div className="mt-5 border-t border-line pt-4">
        <RoleStep compact />
      </div>
    </>
  );
}

function RoleStep({ suggested, compact }: { suggested?: string; compact?: boolean }) {
  const updateDNA = useCareerStore((s) => s.updateDNA);
  const [value, setValue] = useState(suggested ?? "");
  const save = () => {
    const v = value.trim();
    if (!v) return;
    updateDNA({ careerGoal: v });
    track("jobs_readiness_action", { step: "role_set" });
  };
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      {compact ? (
        <label htmlFor="readiness-role" className="text-[13px] font-medium text-ink-2">
          No CV handy? Tell Wonder the role you want
        </label>
      ) : (
        <>
          <p className="wj-eyebrow mb-1">One step to your jobs</p>
          <h2 id="readiness-title" className="text-[20px] font-semibold text-ink">
            What role are you looking for?
          </h2>
          <p className="mt-1 text-[14px] text-ink-3">{suggested ? `Your latest role is filled in — change it if you're after something else.` : "Name the role and its field, e.g. “identity and access management director” or “data analyst”."}</p>
        </>
      )}
      <div className="mt-2 flex gap-2">
        <Input id="readiness-role" value={value} onChange={(e) => setValue(e.target.value)} placeholder="e.g. data analyst" className="min-w-0 flex-1" aria-label="The role you want" />
        <Button type="submit" disabled={!value.trim()}>
          Show jobs
        </Button>
      </div>
    </form>
  );
}

function SourcesStep({ blocker }: { blocker: Extract<ReadinessBlocker, { kind: "sources" }> }) {
  const sources = useJobsStore((s) => s.sources);
  const setEnabled = useJobsStore((s) => s.setSourceEnabled);
  const off = sources.filter((s) => s.integrated && !s.enabled && s.available !== false);
  return (
    <>
      <p className="wj-eyebrow mb-1">One step to your jobs</p>
      <h2 id="readiness-title" className="text-[20px] font-semibold text-ink">
        No job source is switched on
      </h2>
      <p className="mt-1 text-[14px] text-ink-3">
        {blocker.off.length ? `Off: ${blocker.off.join(", ")}.` : ""} {blocker.needsSetup.length ? `Not available on WonderWorks yet: ${blocker.needsSetup.join(", ")}.` : ""}
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        {off.length > 0 && <Button onClick={() => off.forEach((s) => setEnabled(s.id, true))}>Turn them on</Button>}
        <Button variant="outline" href="/app/settings">
          Job sources
        </Button>
      </div>
    </>
  );
}

/* -------------------------------------------------------------------- notes */

/** The first thing weakening relevance, with one fix. Dismissed notes stay hidden for this visit. */
export function RelevanceNoteBar({ notes }: { notes: RelevanceNote[] }) {
  const [hidden, setHidden] = useState<string[]>([]);
  // Places are Refine's now: once it has some (or the work mode is Remote), "where do you want to work?" is answered.
  const placesSet = useJobsStore((s) => !!s.filters.locations?.some((p) => !/^remote$/i.test(p)) || s.filters.workModes.includes("remote"));
  const note = notes.find((n) => !hidden.includes(noteKey(n)) && !(n.kind === "no_location" && placesSet));
  if (!note) return null;
  return (
    <div role="status" className="mb-4 flex items-start gap-3 rounded-[14px] border border-warning-600/25 bg-warning-100/40 p-3">
      <Sparkles className="mt-0.5 size-4 shrink-0 text-warning-600" aria-hidden />
      <div className="min-w-0 flex-1 text-[13px] text-ink-2">
        <NoteBody note={note} />
      </div>
      <button type="button" onClick={() => setHidden((h) => [...h, noteKey(note)])} aria-label="Hide this for now" className="rounded-[8px] p-1 text-ink-3 hover:bg-surface">
        <X className="size-4" aria-hidden />
      </button>
    </div>
  );
}

const noteKey = (n: RelevanceNote) => `${n.kind}:${"workflowId" in n ? n.workflowId : "roleId" in n ? n.roleId : ""}`;

function NoteBody({ note }: { note: RelevanceNote }) {
  const workflows = useWorkflowStore((s) => s.workflows);
  const upsertWorkflow = useWorkflowStore((s) => s.upsertWorkflow);
  const roles = useCareerStore((s) => s.roles ?? []);
  const updateRole = useCareerStore((s) => s.updateRole);
  const dna = useCareerStore((s) => s.dna);
  const updateDNA = useCareerStore((s) => s.updateDNA);
  const [roleField, setRoleField] = useState("");

  if (note.kind === "stale_schedule") {
    const fix = () => {
      const wf = workflows[note.workflowId];
      if (!wf) return;
      upsertWorkflow({ ...wf, config: { ...wf.config, searchCriteria: { ...wf.config.searchCriteria, query: note.suggested } }, updatedAt: new Date().toISOString() });
      track("jobs_readiness_action", { step: "schedule_query_fixed" });
      toast.success("Scheduled search updated", `It now looks for “${note.suggested}”.`);
    };
    return (
      <>
        <p>
          Your scheduled search “{note.name}” looks for <strong>“{note.query}”</strong>, which isn&apos;t your field — so it keeps finding jobs that don&apos;t fit.
        </p>
        <Button size="sm" className="mt-2" onClick={fix}>
          Search for “{note.suggested}” instead
        </Button>
      </>
    );
  }
  if (note.kind === "generic_skills") {
    return (
      <>
        <p>
          Your skills ({note.skills.join(", ")}) are ones most roles share, so matching can&apos;t tell your field apart. Add the specific ones — tools, platforms, your discipline.
        </p>
        <Button size="sm" className="mt-2" href={note.resumeFileId ? `/app/career-dna?fill=${encodeURIComponent(note.resumeFileId)}` : "/app/career-dna"}>
          {note.resumeFileId ? "Read them from my CV" : "Add my skills"}
        </Button>
      </>
    );
  }
  if (note.kind === "role_without_field") {
    const role = roles.find((r) => r.id === note.roleId);
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!role || !roleField.trim()) return;
          updateRole(role.id, { title: role.title, query: `${role.title} ${roleField}`.trim(), goal: role.goal, baseResume: role.baseResume });
          track("jobs_readiness_action", { step: "role_field_set" });
        }}
      >
        <p>
          Your “{note.title}” role says the level but not the field, so it would match every {note.title.toLowerCase()} job. What field?
        </p>
        <div className="mt-2 flex gap-2">
          <Input value={roleField} onChange={(e) => setRoleField(e.target.value)} placeholder="e.g. identity and access management" className="h-9 min-w-0 flex-1" aria-label={`Field for your ${note.title} role`} />
          <Button size="sm" type="submit" disabled={!roleField.trim()}>
            Save
          </Button>
        </div>
      </form>
    );
  }
  // no_location — answered in Refine (Location, or Work mode for Remote), where the search reads it.
  const choose = (place: string) => {
    useJobsStore.getState().setFilters(place === "Remote" ? { workModes: ["remote"] } : { locations: [place] });
    track("jobs_readiness_action", { step: "location_set" });
  };
  return (
    <>
      <p>Where do you want to work? Nearby jobs then rank first.</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {note.suggested && (
          <Button size="sm" variant="outline" icon={<MapPin className="size-3.5" aria-hidden />} onClick={() => choose(note.suggested!)}>
            {note.suggested}
          </Button>
        )}
        <Button size="sm" variant="outline" onClick={() => choose("Remote")}>
          Remote
        </Button>
        <Button size="sm" variant="ghost" onClick={() => useUIStore.getState().setRefineOpen(true)}>
          Somewhere else
        </Button>
      </div>
    </>
  );
}

/* ------------------------------------------------------------------- status */

/** One line: what Wonder is doing now, or what the list is from — with the per-source detail a tap away. */
/**
 * The role Wonder searches for, said up front with one tap to change it: the pencil (Change profile) opens the Career Profile
 * at "Role you want" (Back to Find there searches again when it changed).
 */
export function WantedRole({ className, as }: { className?: string; /** The role searched as ("Search as"), shown in the profile's place. */ as?: CareerRole }) {
  const goal = useCareerStore((s) => s.dna.careerGoal);
  const role = wantedLine(goal, as);
  // One pill: the role and a pencil to change it (the label is for screen readers). As tall as Part Time's search box,
  // so switching modes doesn't move what's below.
  return (
    <div className={cn("mb-2 flex h-10 items-center gap-2 rounded-full border border-line bg-surface pl-4 pr-1 shadow-xs sm:gap-3", className)}>
      <div className="min-w-0 flex-1">
        <p className="wj-sr-only">{as ? `Searching as ${as.title}` : "Looking for"}</p>
        <p className={cn("truncate text-[15px] leading-5 first-letter:uppercase", role ? "text-ink" : "text-ink-3")} title={role || undefined}>
          {role || "No role yet"}
        </p>
      </div>
      {/* A pencil, not the word (owner, 2026-11-28: "instead of change, show pencil icon"): the whole 40px circle is the tap target. */}
      <Link href={changeHref(as?.id)} aria-label="Change profile" title="Change profile" className="-my-px inline-flex size-10 shrink-0 items-center justify-center self-center rounded-full text-brand-600 hover:bg-brand-50">
        <Pencil className="size-4" aria-hidden />
      </Link>
    </div>
  );
}

/** “126 found so far in 9 sources” — the running search's own counts. */
/** The postings the sources sent so far, duplicates across sites included: what was checked, not how many jobs there are. */
export const foundSoFar = (found: number, sources: number) => `${found.toLocaleString("en-IN")} ${found === 1 ? "posting" : "postings"} checked in ${sources} ${sources === 1 ? "source" : "sources"}`;

/** Which "Search as" a search ran as: the role's name, My profile for the Career Profile, nothing for typed words. */
export const searchedAs = (c: { role?: { title: string }; origin?: "profile" | "words" }, profileName = DEFAULT_PROFILE_NAME): string | null => c.role?.title ?? (c.origin === "profile" ? profileName : null);

export function SearchStatusLine({ search, monitoring = false }: { search: JobSearch; monitoring?: boolean }) {
  // "Search again" repeats what was searched — the candidate's own words or role stay theirs.
  const { active, last, widened } = search;
  const sources = useJobsStore((s) => s.sources);
  const profileName = useCareerStore((s) => profileNameOf(s.dna));
  if (active) {
    const stage = active.currentStage ? STAGES[active.currentStage] : undefined;
    const counts = active.stages.find((s) => s.key === "search")?.counts;
    const found = counts?.discovered;
    // The sources that have answered so far, as the search counts them; until it says, the ones it asks.
    const answered = counts?.sources ?? (active.config.sourceIds.length || sources.filter((s) => s.enabled).length);
    const where = active.config.searchCriteria.locations;
    // A search in progress is the most important thing on the page until it ends: a tinted banner with
    // the moving mark, what's happening, a live count and a progress sweep — not a line of grey text.
    // The mark with Stop under it on the left; what it's for fills the rest of the card, in full, wrapping if it must.
    return (
      <SearchingBanner
        aside={
          <>
            <WonderSearching size={32} />
            {/* Stop: the search ends and the list goes back to what it was before it started. */}
            <button type="button" onClick={() => void search.stop()} className="inline-flex min-h-8 items-center rounded-full border border-brand-300 bg-surface px-2.5 text-[12px] font-medium text-brand-700 hover:bg-brand-100">
              Stop
            </button>
          </>
        }
      >
          {/* The words themselves open the search's details (no separate button). */}
          <Link href={`/app/runs/${active.id}?from=find`} aria-label={`Details of this search: ${stage?.activeLabel ?? "Searching"}`} className="min-w-0 flex-1 space-y-0.5 pt-1">
            <p className="text-[15px] font-semibold leading-5 text-ink">{stage?.activeLabel ?? "Searching"}…</p>
            {found ? (
              <p className="text-[13px] leading-[18px] text-brand-700">{foundSoFar(found, answered)}</p>
            ) : null}
            <p className="break-words text-[13px] leading-[18px] text-ink-2">
              {active.config.searchCriteria.query.trim() ? `For “${active.config.searchCriteria.query}”` : latestLabel(active.config)}{where.length ? ` in ${where.join(", ")}` : ""}
              {searchedAs(active.config, profileName) && <span className="font-medium text-brand-700"> · as {searchedAs(active.config, profileName)}</span>}
            </p>
          </Link>
      </SearchingBanner>
    );
  }
  if (!last) return null;
  const c = last.config.searchCriteria;
  const n = last.config.sourceIds.length || sources.filter((s) => s.enabled).length;
  const failed = last.status === "FAILED" && !foundNothing(last);
  return (
    <div className="mb-4 text-[13px]">
      {widened && <p className="mb-1 text-ink-2">{widened}</p>}
      <p className={cn("flex items-center gap-1.5", failed ? "text-danger-600" : "text-ink-3")} role={failed ? "alert" : undefined}>
        {/* The line itself opens the search's details; one icon searches again. */}
        <Link href={`/app/runs/${last.id}?from=find`} aria-label={`Details — ${failed ? "the last search didn't finish" : `searched ${n} sources ${c.query.trim() ? `for ${c.query}` : `for the ${latestLabel(last.config).toLowerCase()}`}`}`} className="min-w-0 underline-offset-2 hover:underline">
          {failed ? `The last search didn't finish: ${last.error?.message ?? "a source failed"}` : `Searched ${n} source${n === 1 ? "" : "s"}${c.query.trim() ? ` for “${c.query}”` : ` · ${latestLabel(last.config).toLowerCase()}`}${c.locations.length ? ` in ${c.locations.join(", ")}` : ""} · ${relativeTime(last.completedAt ?? last.createdAt)}${monitoring ? " · checks again on schedule" : ""}`}
        </Link>
        <button type="button" onClick={() => void search.searchNow(last.config.origin === "words" || last.config.role ? { query: c.query, locations: c.locations, workModes: c.workModes, careerGoal: last.config.careerGoal, origin: "words", role: last.config.role } : undefined)} aria-label={failed ? "Try again" : "Search again"} title={failed ? "Try again" : "Search again"} className="-my-1 shrink-0 rounded-full p-2 text-brand-600 hover:bg-brand-50">
          <RefreshCw className="size-3.5" aria-hidden />
        </button>
      </p>
    </div>
  );
}

/** What a search without words brings: Part Time's empty box (a words search) its latest part-time jobs; Full Time's its latest jobs. */
export const latestLabel = (config: { origin?: "profile" | "words"; role?: unknown }): string => (config.origin === "words" && !config.role ? "Latest part-time jobs" : "Latest jobs");

/** The empty list while a search runs: the mark dressing up, centred, and what's being searched. */
export function SearchingPanel({ search }: { search: JobSearch }) {
  if (!search.active) return null;
  const c = search.active.config.searchCriteria;
  return (
    <div role="status" className="flex flex-col items-center justify-center gap-3 rounded-[20px] border border-dashed border-line-strong px-6 py-12 text-center">
      <WonderSearching size={88} />
      <p className="text-base font-semibold text-ink">{c.query.trim() ? `Searching for “${c.query}”` : `Finding the ${latestLabel(search.active.config).toLowerCase()}`}{c.locations.length ? ` in ${c.locations.join(", ")}` : ""}</p>
      <p className="text-[13px] text-ink-3">Finding roles worth dressing up for…</p>
    </div>
  );
}

/** What the list shows before there's anything in it: searching, or why nothing was found. */
export function JobsEmpty({ search }: { search: JobSearch }) {
  const { active, last } = search;
  if (active || (!last && !search.readiness.blocker)) {
    if (active) return <SearchingPanel search={search} />;
    return (
      <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3" aria-label="Loading jobs">
        {Array.from({ length: 6 }, (_, i) => (
          <li key={i} className="wj-card h-36 animate-pulse bg-bg-soft" />
        ))}
      </ul>
    );
  }
  if (last && foundNothing(last)) {
    const c = last.config.searchCriteria;
    return (
      <div className="rounded-[20px] border border-dashed border-line-strong px-6 py-10 text-center">
        <p className="text-[15px] font-semibold text-ink">No postings match “{c.query}” right now</p>
        <p className="mx-auto mt-1 max-w-md text-[13px] text-ink-3">Wonder searched {last.config.sourceIds.length || "every"} source{last.config.sourceIds.length === 1 ? "" : "s"}{c.locations.length ? ` in ${c.locations.join(", ")}` : " everywhere"}. Try naming your role more broadly in your Career Profile — the field rather than one title.</p>
        <Button className="mt-4" variant="outline" href="/app/career-dna">
          Edit my role
        </Button>
      </div>
    );
  }
  const copy = emptyListCopy(last);
  return (
    <div className="rounded-[20px] border border-dashed border-line-strong px-6 py-10 text-center">
      <p className="text-[15px] font-semibold text-ink">{copy.title}</p>
      <Button className="mt-4" onClick={() => void search.searchNow()}>
        {copy.action}
      </Button>
    </div>
  );
}

/** Search as the whole profile or as one of the candidate's roles — one tap, it searches. */
/**
 * "Search as": My profile or one of the candidate's roles. With `allowNone` (Part Time, owner 2026-10-22)
 * tapping the chip that's on turns it off; Full Time always has one picked. `current` false = none picked.
 */
export function RoleChips({ roles, current, onPick, busy, allowNone = false }: { roles: { id: string; title: string }[]; current: string | null | false; onPick: (roleId: string | null | false) => void; busy: boolean; allowNone?: boolean }) {
  const profileName = useCareerStore((s) => profileNameOf(s.dna));
  const pick = (id: string | null) => {
    if (current === id && !allowNone) return;
    onPick(current === id ? false : id);
  };
  return (
    <div className="mb-4 flex items-center gap-2 overflow-x-auto pb-0.5 [scrollbar-width:none]" role="group" aria-label="Search as">
      <span className="shrink-0 text-[12px] font-medium text-ink-3">Search as</span>
      <Chip active={current === null} isDefault onClick={() => pick(null)} className="h-8 shrink-0 px-3 text-[12px]" disabled={busy}>
        {profileName}
      </Chip>
      {roles.map((r) => (
        <Chip key={r.id} active={current === r.id} onClick={() => pick(r.id)} className="h-8 shrink-0 px-3 text-[12px]" disabled={busy}>
          {r.title}
        </Chip>
      ))}
    </div>
  );
}
