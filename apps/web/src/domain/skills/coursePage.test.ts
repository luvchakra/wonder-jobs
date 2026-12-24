import { describe, expect, it } from "vitest";
import { COURSES } from "@/server/skillup/courses";
import { lengthOf, relatedCourses, requirementsOf, whoFor } from "./coursePage";
import { seriesOf } from "./courseSeries";

const of = (slug: string) => COURSES.find((c) => c.slug === slug)!;

describe("a course's page", () => {
  it("names the series in order, and none for a course that stands alone", () => {
    expect(seriesOf(of("iam-season-2"), COURSES).map((c) => c.slug)).toEqual(["iam-season-1", "iam-season-2", "iam-season-3"]);
    // Its first season has no "Season 1" in its title.
    expect(seriesOf(of("identity-for-ai-agents-season-2"), COURSES).map((c) => c.slug)).toEqual(["identity-for-ai-agents", "identity-for-ai-agents-season-2"]);
    expect(seriesOf(of("platform-engineering"), COURSES)).toEqual([]);
  });
  it("asks for the season before, else for what the level means", () => {
    expect(requirementsOf(of("iam-season-3"), COURSES)[0].course?.slug).toBe("iam-season-2");
    expect(requirementsOf(of("iam-season-1"), COURSES)[0]).toEqual({ text: expect.stringContaining("starts from the basics") });
    // A season that isn't listed for this member isn't pointed at.
    expect(requirementsOf(of("iam-season-2"), [of("iam-season-2")])[0].course).toBeUndefined();
  });
  it("relates only courses that share an interest, never itself or its series", () => {
    for (const c of COURSES) {
      const related = relatedCourses(c, COURSES);
      const series = seriesOf(c, COURSES).map((x) => x.slug);
      expect(related.every((x) => x.slug !== c.slug && !series.includes(x.slug) && x.interests.some((i) => c.interests.includes(i)))).toBe(true);
    }
  });
  it("says who it's for and how long it is", () => {
    expect(whoFor({ level: "beginner", interests: ["identity", "cybersecurity"] })).toBe("People starting out in Identity and access and Cybersecurity.");
    expect([lengthOf(20), lengthOf(1330), lengthOf(3600), lengthOf(3840)]).toEqual(["1 min", "22 min", "1 hr", "1 hr 4 min"]);
  });
});
