import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Course, CourseLesson } from "@/domain/skills/courses";
import { player, useWatch, type Place } from "./store";

const lesson = (id: string) => ({ id, title: id, goal: "", seconds: 60 }) as CourseLesson;
const course = (slug: string) => ({ slug, modules: [{ title: "", lessons: [lesson("1.1"), lesson("1.2")] }] }) as unknown as Course;
const place = (slug: string) => ({ course: course(slug), lesson: lesson("1.1"), path: false }) as Place;
const s = useWatch.getState;
const save = vi.fn();

describe("the course player, across the app", () => {
  beforeEach(() => {
    s().close();
    useWatch.setState({ place: null });
    save.mockClear();
    player.control = { save, hold: () => ({ at: 0, resume: () => {} }), start: () => {}, toggle: () => {} };
    s().arrive(place("a"));
    s().play(course("a"), lesson("1.1"), { path: false });
  });

  it("goes to the small window when a playing video's page is left, and back when the page is opened", () => {
    s().leave();
    expect(s().small).toBe(true);
    expect(s().now?.lesson.id).toBe("1.1");
    expect(save).toHaveBeenCalled();
    s().arrive(place("b"));
    expect(s().small).toBe(true);
    s().leave();
    expect(s().now?.course.slug).toBe("a");
    s().arrive(place("a"));
    expect(s().small).toBe(false);
  });
  it("closes a paused video when its page is left, with its place kept", () => {
    player.still = "paused";
    s().leave();
    expect(s().now).toBeNull();
    expect(save).toHaveBeenCalled();
  });
  it("keeps a video paused in the small window there", () => {
    s().shrink();
    player.still = "paused";
    s().leave();
    expect(s()).toMatchObject({ small: true, place: null });
    expect(s().now).not.toBeNull();
  });
  it("lets another course's video take over, and saves the first one's place before it does", () => {
    s().leave();
    save.mockImplementationOnce(() => expect(s().now?.course.slug).toBe("a"));
    s().play(course("b"), lesson("1.1"), { path: true });
    expect(save).toHaveBeenCalled();
    expect(s()).toMatchObject({ small: false, now: { course: { slug: "b" }, path: true, replay: 0 } });
  });
  it("goes on with the same lesson when it's opened again, wherever it is", () => {
    s().leave();
    save.mockClear();
    s().play(course("a"), lesson("1.1"), { path: false, start: { lesson: "1.1", at: 30 } });
    expect(s()).toMatchObject({ small: false, now: { replay: 1, start: undefined } });
    expect(save).not.toHaveBeenCalled();
  });
  it("follows on to the next lesson without leaving the small window", () => {
    s().shrink();
    s().follow(lesson("1.2"));
    expect(s()).toMatchObject({ small: true, now: { lesson: { id: "1.2" }, ending: false } });
  });
});
