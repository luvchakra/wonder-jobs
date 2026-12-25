import type { PortfolioSection, SectionId } from "./portfolio";

/** Sections short enough to share a row, and up to how many entries: on a wide page they stand side by side, so none leaves half of it empty. */
const SHORT: Partial<Record<SectionId, number>> = { education: 3, certifications: 4, communities: 4, publications: 2, listings: 1, courses: 1, posts: 1, skills: 14, interests: 14 };
/** How each short section shares its row: "2 first" is the first of two. Runs go in twos, with a three where one would be left over. */
export function sharedRows(sections: readonly Pick<PortfolioSection, "id" | "items" | "text">[]): Map<SectionId, string> {
  const rows = new Map<SectionId, string>();
  const short = (n: number) => n < sections.length && !sections[n].text && sections[n].items.length <= (SHORT[sections[n].id] ?? 0);
  for (let i = 0; i < sections.length; ) {
    let run = 0;
    while (short(i + run)) run++;
    if (run < 2) {
      i++;
      continue;
    }
    const size = run % 2 ? 3 : 2;
    for (let n = 0; n < size; n++) rows.set(sections[i + n].id, `${size} ${n === 0 ? "first" : n === size - 1 ? "last" : "middle"}`);
    i += size;
  }
  return rows;
}
