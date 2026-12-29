import { describe, expect, it } from "vitest";
import { courseKind, lessonsLabel, needsVideos, type CourseLesson } from "./courses";

const course = (...lessons: Partial<CourseLesson>[]) => ({ modules: [{ title: "M", lessons: lessons.map((l, i) => ({ id: `1.${i + 1}`, title: "L", goal: "G", seconds: 60, ...l })) }] });
const read = { written: true as const };
const video = { file: "a" };
const videoWithText = { file: "a", reading: true as const };

describe("what a course's lessons are", () => {
  it("names a course to read, to watch, and one with some of each", () => {
    expect([course(read, read), course(video, videoWithText), course(videoWithText, read)].map(courseKind)).toEqual(["read", "watch", "both"]);
    expect([course(read, read), course(video, video), course(videoWithText, read)].map(lessonsLabel)).toEqual(["2 lessons to read", "2 video lessons", "2 lessons"]);
  });

  it("waits for the video storage only when a lesson can't be read", () => {
    expect([course(read), course(videoWithText, read), course(video, read)].map(needsVideos)).toEqual([false, false, true]);
  });
});
