/**
 * Figures a portfolio page shows, worked out from what this visitor can already read on it, so a number never says more
 * than the page does (a section closed to them is never counted). Nothing is estimated: no dates, no years.
 */
import type { PortfolioContent } from "./portfolio";

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
/** "Apr 2022" or "2022" as a month count; null when there's no year in it. */
function monthOf(s: string, end: boolean): number | null {
  const y = /\b(19|20)\d{2}\b/.exec(s);
  if (!y) return null;
  const m = MONTHS.indexOf(s.trim().slice(0, 3).toLowerCase());
  return Number(y[0]) * 12 + (m >= 0 ? m : end ? 11 : 0);
}

/** Whole years worked, counting time in two jobs at once a single time. */
export function yearsWorked(whens: readonly (string | undefined)[], now: Date): number {
  const today = now.getFullYear() * 12 + now.getMonth();
  const spans = whens
    .flatMap((w): [number, number][] => {
      const [a, b] = (w ?? "").split("–").map((x) => x.trim());
      const from = monthOf(a ?? "", false);
      const to = b === "Present" ? today : b ? monthOf(b, true) : null;
      return from !== null && to !== null && to >= from ? [[from, Math.min(to, today)]] : [];
    })
    .sort((x, y) => x[0] - y[0]);
  let months = 0;
  let until = -1;
  for (const [a, b] of spans) {
    months += Math.max(0, b - Math.max(a, until) + (a > until ? 1 : 0));
    until = Math.max(until, b);
  }
  return Math.floor(months / 12);
}

export interface Fact {
  n: number;
  label: string;
}
export function factsOf(c: Pick<PortfolioContent, "sections">, now: Date): Fact[] {
  const items = (id: string) => c.sections.find((s) => s.id === id)?.items ?? [];
  const certificates = items("certifications").length + items("courses").filter((i) => i.verified).length;
  const all: [number, string, string][] = [
    [yearsWorked(items("experience").map((i) => i.when), now), "year of experience", "years of experience"],
    [items("work").length, "project", "projects"],
    [items("courses").length, "course finished", "courses finished"],
    [certificates, "certificate", "certificates"],
    [items("publications").length, "publication", "publications"],
  ];
  return all.filter(([n]) => n > 0).map(([n, one, many]) => ({ n, label: n === 1 ? one : many })).slice(0, 4);
}

/** The figure an achievement turns on ("32%", "₹4 crore", "12,000"), exactly as written, to set large above its sentence. */
export function figureOf(text: string): string | undefined {
  const all = text.match(/(?:[₹$€£]\s?)?\d[\d,]*(?:\.\d+)?(?:\s?(?:%|percent\b|crores?\b|lakhs?\b|million\b|billion\b|bn\b|cr\b)|[kKmMxX]\b)?\+?/g) ?? [];
  // A bare year or a lone small number isn't what the sentence is about.
  const good = all.map((x) => x.trim()).filter((x) => !/^(19|20)\d{2}$/.test(x) && (/[^\d.,]/.test(x) || Number(x.replace(/,/g, "")) >= 10));
  return good.find((x) => /%|percent|[₹$€£xX]/.test(x))?.replace(/\s?percent/, "%") ?? good[0];
}
