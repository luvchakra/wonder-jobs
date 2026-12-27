import { describe, expect, it } from "vitest";
import { answerParts, askHref, inPoints, jobsModeOf, jobsSearchHref, looksLikeQuestion, questionTopic } from "./question";

describe("a question, told apart from words to search for", () => {
  it.each(["tell me about quantum computing", "Tell me about quantum computing", "what is a notice period", "What's an SIP?", "how do I negotiate salary", "how to become a product manager", "explain machine learning", "can you explain blockchain", "please tell me about UX design", "why do startups fail", "who is a scrum master", "difference between CV and resume", "is an MBA worth it?", "should I learn Python", "best way to learn SQL?"])("“%s” is a question", (q) => {
    expect(looksLikeQuestion(q)).toBe(true);
  });
  it.each(["", "quantum computing", "WHO consultant", "IS manager", "IT support in Pune", "senior director svp iam in Mumbai", "barista in Pune", "whatsapp marketing", "how", "Canva designer", "Will writer", "part time jobs near me", "product manager", "Search again as Director", "Whole Foods cashier", "white goods", "React?"])("“%s” is a search", (q) => {
    expect(looksLikeQuestion(q)).toBe(false);
  });
  it("finds the topic", () => {
    expect(questionTopic("tell me about quantum computing")).toBe("quantum computing");
    expect(questionTopic("What is a notice period?")).toBe("notice period");
    expect(questionTopic("can you explain blockchain?")).toBe("blockchain");
  });
  it("a jobs search always names its kind, so the one opened last is never applied", () => {
    expect(jobsModeOf("IAM jobs in Mumbai")).toBe("full_time");
    expect(jobsModeOf("part-time barista")).toBe("part_time");
    expect(jobsSearchHref("C++ & SQL", "part_time")).toBe("/app/jobs?search=C%2B%2B%20%26%20SQL&mode=part_time");
    expect(askHref(" what is R&D ", { from: "internships" })).toBe("/app/ask?q=what%20is%20R%26D&from=internships");
  });
});

describe("inPoints", () => {
  it("puts our own longer text in the same format, and leaves short text alone", () => {
    expect(inPoints("Yes. It is free.")).toBe("Yes. It is free.");
    expect(inPoints("Open it. Use a file, e.g. PDF or Word. Press Save. Done!", 2)).toBe("Open it.\n- Use a file, e.g. PDF or Word.\n- Press Save.");
  });
});
describe("answerParts", () => {
  it("draws points that follow each other as one list, and leaves other text alone", () => {
    expect(answerParts("Yes.\n- One\n- Two\n\nAsk a lawyer - not me.")).toEqual(["Yes.", ["One", "Two"], "Ask a lawyer - not me."]);
  });
});
