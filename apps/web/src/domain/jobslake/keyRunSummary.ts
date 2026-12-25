/** How a finished Play run on Admin → Keys reads: a failed one never looks like one that simply found nothing. */
export interface KeyRunSummaryInput {
  status: "running" | "done" | "stopped" | "failed";
  items: { status: string; retrieved?: number; message?: string; asked?: string }[];
}

export function runSummary(run: KeyRunSummaryInput, when: string): string {
  const total = run.items.length;
  const failed = run.items.filter((i) => i.status === "failed");
  const why = failed[0]?.message ?? "no reason given";
  if (total > 0 && failed.length === total) return `Failed ${when}: ${total > 1 ? `none of ${total} sources could be read (${why})` : why}`;
  const answered = run.items.filter((i) => i.status === "ok" || i.status === "empty").length;
  const found = run.items.reduce((n, i) => n + (i.retrieved ?? 0), 0);
  const asked = run.items.find((i) => i.asked)?.asked;
  const label = run.status === "stopped" ? "Stopped" : "Last run";
  const listings = found ? `${found} listing${found === 1 ? "" : "s"}` : answered ? "answered, but no listings" : "no listings";
  return `${label} ${when}: ${listings} from ${answered} of ${total} source${total === 1 ? "" : "s"}${asked ? ` · sample search “${asked}”` : ""}${failed.length ? ` · ${failed.length} failed (${why})` : ""}`;
}
