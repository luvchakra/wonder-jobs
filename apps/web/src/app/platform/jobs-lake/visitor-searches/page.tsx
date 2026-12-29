"use client";
import { NOT_KEPT, VISITOR_SEARCH_DAYS } from "@/domain/growth/visitorFind";
import { moduleById } from "@/modules/registry";
import { LoadError, Loading, PageTitle, Panel, ResponsiveTable, Stat, num, useAdmin } from "@/components/jobslake/ui";

interface Count {
  searches: number;
  nothing: number;
}
interface Data {
  days: number;
  total: number;
  today: number;
  modules: (Count & { key: string })[];
  words: (Count & { module: string; words: string; places: string })[];
}
const label = (id: string) => moduleById(id)?.label ?? id;
const wordsOf = (w: { words: string }) => (w.words === NOT_KEPT ? "Not kept" : w.words || "Latest listings");
const placeOf = (w: { places: string }) => (w.places === NOT_KEPT ? "Not kept" : w.places || "Anywhere");
const COUNTS = [
  { header: "Searches", cell: (c: Count) => num(c.searches) },
  { header: "Found nothing", cell: (c: Count) => num(c.nothing) },
];

function Row({ title, note, c }: { title: string; note?: string; c: Count }) {
  return (
    <div className="py-2 text-[13px]">
      <p className="break-words font-medium text-ink">{title}</p>
      {note && <p className="text-ink-3">{note}</p>}
      <p className="text-ink-2">
        {num(c.searches)} {c.searches === 1 ? "search" : "searches"}
        {c.nothing > 0 && ` · ${num(c.nothing)} found nothing`}
      </p>
    </div>
  );
}

/** Admin → Overview → Visitor searches (owner, 2026-12-29: "keep track of such searches"): what people look for without an account. Never who. */
export default function VisitorSearchesPage() {
  const { data, error, reload } = useAdmin<Data>("visitor-searches");
  if (error) return <LoadError error={error} onRetry={reload} />;
  if (!data) return <Loading />;
  return (
    <>
      <PageTitle title="Visitor searches" subtitle={`Searches made without an account in the last ${data.days} days. We count words, never who searched; they're deleted after ${VISITOR_SEARCH_DAYS} days.`} />
      <div className="mb-4 grid max-w-xl grid-cols-2 gap-3">
        <Stat label="Searches" value={num(data.total)} />
        <Stat label="Today" value={num(data.today)} />
      </div>
      {data.total === 0 ? (
        <p className="text-[13px] text-ink-3">Nobody has searched without an account yet.</p>
      ) : (
        <div className="flex max-w-4xl flex-col gap-4">
          <Panel title="By module">
            <ResponsiveTable
              rows={data.modules}
              rowKey={(m) => m.key}
              empty="None yet."
              columns={[{ header: "Module", cell: (m) => label(m.key) }, ...COUNTS]}
              card={(m) => <Row title={label(m.key)} c={m} />}
            />
          </Panel>
          <Panel title="Most searched">
            <ResponsiveTable
              rows={data.words}
              rowKey={(w) => `${w.module}|${w.words}|${w.places}`}
              empty="None yet."
              columns={[{ header: "Words", cell: (w) => wordsOf(w) }, { header: "Place", cell: (w) => placeOf(w) }, { header: "Module", cell: (w) => label(w.module) }, ...COUNTS]}
              card={(w) => <Row title={wordsOf(w)} note={`${label(w.module)} · ${placeOf(w)}`} c={w} />}
            />
          </Panel>
        </div>
      )}
    </>
  );
}
