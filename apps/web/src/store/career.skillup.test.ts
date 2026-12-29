import { beforeEach, describe, expect, it } from "vitest";
import { useCareerStore } from "./career";

describe("My Saved Skills", () => {
  beforeEach(() => useCareerStore.setState({ skillUpSaved: [], skillUpHidden: [] }));

  it("saves a skill once, however it's written, starting Not started", () => {
    const s = useCareerStore.getState();
    s.saveSkillUp("Kafka", "skill");
    s.saveSkillUp(" kafka ", "skill");
    expect(useCareerStore.getState().skillUpSaved).toEqual([expect.objectContaining({ name: "Kafka", kind: "skill", level: 0 })]);
  });

  it("tracks the candidate's own progress and forgets an item they stop tracking", () => {
    const s = useCareerStore.getState();
    s.saveSkillUp("PMP", "certification");
    s.setSkillUpLevel("pmp", 3);
    expect(useCareerStore.getState().skillUpSaved[0].level).toBe(3);
    s.unsaveSkillUp("PMP");
    expect(useCareerStore.getState().skillUpSaved).toEqual([]);
  });

  it("keeps the list to fifty", () => {
    const s = useCareerStore.getState();
    for (let i = 0; i < 55; i++) s.saveSkillUp(`Skill ${i}`, "skill");
    expect(useCareerStore.getState().skillUpSaved).toHaveLength(50);
  });

  it("removes and restores suggestions", () => {
    const s = useCareerStore.getState();
    s.hideSkillUp("Risk");
    s.hideSkillUp("risk");
    expect(useCareerStore.getState().skillUpHidden).toEqual(["risk"]);
    s.restoreSkillUp();
    expect(useCareerStore.getState().skillUpHidden).toEqual([]);
  });
});

describe("Skill Up's last searches", () => {
  beforeEach(() => useCareerStore.setState({ recentCourseSearches: [] }));
  const kept = () => useCareerStore.getState().recentCourseSearches;

  it("keeps the last five, newest first, each once whatever its case", () => {
    const { rememberCourseSearch } = useCareerStore.getState();
    for (const q of ["iam", "excel", "python", "ai governance", "quantum", "cloud", " Python "]) rememberCourseSearch(q);
    expect(kept()).toEqual(["Python", "cloud", "quantum", "ai governance", "excel"]);
  });

  it("changes nothing for no words or the same search again, and forgets one", () => {
    const { rememberCourseSearch, forgetCourseSearch } = useCareerStore.getState();
    rememberCourseSearch("iam");
    rememberCourseSearch("excel");
    const was = kept();
    rememberCourseSearch("  ");
    rememberCourseSearch("excel");
    expect(kept()).toBe(was);
    forgetCourseSearch("iam");
    expect(kept()).toEqual(["excel"]);
  });

  it("starts empty for an account saved before it existed", () => {
    useCareerStore.setState({ recentCourseSearches: undefined as unknown as string[] });
    useCareerStore.getState().rememberCourseSearch("iam");
    expect(kept()).toEqual(["iam"]);
  });
});

describe("my learning path", () => {
  beforeEach(() => useCareerStore.setState({ learningPath: [], courseLastLessons: {}, coursesPaused: [], courseLessonsWatched: [] }));

  it("adds, removes and reorders courses, each once", () => {
    const s = useCareerStore.getState();
    s.toggleLearningPath("a");
    s.toggleLearningPath("b");
    s.setLearningPath(["b", "a", "b"]);
    expect(useCareerStore.getState().learningPath).toEqual(["b", "a"]);
    s.toggleLearningPath("b");
    expect(useCareerStore.getState().learningPath).toEqual(["a"]);
  });

  it("pauses a course until it's resumed, opened or taken off the path", () => {
    const s = useCareerStore.getState();
    const paused = () => useCareerStore.getState().coursesPaused;
    s.toggleLearningPath("a");
    s.pauseCourse("a", true);
    s.pauseCourse("a", true);
    expect(paused()).toEqual(["a"]);
    s.openedLesson("a", "1.1");
    expect(paused()).toEqual([]);
    s.pauseCourse("a", true);
    s.toggleLearningPath("a");
    expect(paused()).toEqual([]);
  });

  it("starts one course over, and puts it back, without touching another", () => {
    useCareerStore.setState({ courseLessonsWatched: ["a/1.1", "ab/1.1"], courseLastLessons: { a: { lesson: "1.2", at: "2026-12-22" } } });
    const s = useCareerStore.getState();
    s.setCourseLessons("a", []);
    expect(useCareerStore.getState()).toMatchObject({ courseLessonsWatched: ["ab/1.1"], courseLastLessons: {} });
    s.setCourseLessons("a", ["a/1.1"], { lesson: "1.2", at: "2026-12-22" });
    expect(useCareerStore.getState()).toMatchObject({ courseLessonsWatched: ["ab/1.1", "a/1.1"], courseLastLessons: { a: { lesson: "1.2" } } });
  });

  it("remembers the second a course's last video was left at, until another lesson is opened or it's watched to its end", () => {
    const s = useCareerStore.getState();
    const a = () => useCareerStore.getState().courseLastLessons.a;
    s.leftLesson("a", "1.1", 40);
    expect(a()).toBeUndefined();
    s.openedLesson("a", "1.1");
    s.leftLesson("a", "1.1", 252.9);
    expect(a()).toMatchObject({ lesson: "1.1", seconds: 252 });
    s.openedLesson("a", "1.1");
    expect(a().seconds).toBe(252);
    // A page still on another lesson doesn't move it.
    s.leftLesson("a", "1.2", 10);
    expect(a()).toMatchObject({ lesson: "1.1", seconds: 252 });
    s.leftLesson("a", "1.1", 0);
    expect(a()).not.toHaveProperty("seconds");
    s.leftLesson("a", "1.1", 30);
    s.openedLesson("a", "1.2");
    expect(a()).toEqual({ lesson: "1.2", at: expect.any(String) });
  });

  it("remembers the last lesson of each course, for the hundred opened latest", () => {
    const s = useCareerStore.getState();
    s.openedLesson("a", "1.1");
    s.openedLesson("a", "1.2");
    expect(useCareerStore.getState().courseLastLessons.a.lesson).toBe("1.2");
    for (let i = 0; i < 105; i++) s.openedLesson(`c${i}`, "1.1");
    expect(Object.keys(useCareerStore.getState().courseLastLessons)).toHaveLength(100);
  });
});
