import { describe, expect, it } from "vitest";
import { readAsk } from "./read";

const as = (q: string) => {
  const r = readAsk(q);
  return "intent" in r ? `${r.as}:${r.intent.type}` : r.as;
};

describe("what a line typed in Ask Wonder wants", () => {
  // The first four are Ask Wonder's own suggestions (app/app/ask/page.tsx).
  it.each([
    ["What should I focus on today?", "today_priorities"],
    ["How are my applications going?", "application_progress"],
    ["Which applications need attention?", "applications_attention"],
    ["What skills am I missing?", "missing_skills"],
    ["what should i do next", "today_priorities"],
    ["Hi Wonder, what should I do today?", "today_priorities"],
    ["Prepare my strongest match", "prepare_strongest"],
    ["Search for backend roles weekly", "create_schedule"],
    ["help me write a better headline", "career_headline"],
    ["Why didn't you show the Razorpay role?", "explain_why_not_shown"],
    ["how do I change my location", "change_preferences"],
  ])("“%s” is about their own search", (q, type) => expect(as(q)).toBe(`own:${type}`));
  it.each([
    "How do I negotiate salary?",
    "tell me about quantum computing",
    "Should I focus on Python or Java?",
    "What should I do about a difficult manager?",
    "what is a daily standup",
    "what does application status mean",
    "how to write a better LinkedIn headline",
    "How do I prepare my resume for a bank?",
    "What skills do I need for a product manager role?",
    "am I ready to be a director",
    "I feel stressed at work, what can I do?",
    "My manager shouts at me. What should I do?",
    "I feel stuck in my career",
    "suggest some certifications",
    "hello",
  ])("“%s” is a question to answer", (q) => expect(as(q)).toBe("question"));
  it.each(["java developer pune", "WHO consultant", "IT support in Pune", "part time jobs near me", "barista", "Will writer", "senior director svp iam identity access management mumbai", "Search engine marketing"])("“%s” is a search", (q) => expect(as(q)).toBe("search"));
  it("asking for listings searches", () => {
    expect(as("Find me IAM jobs")).toBe("find:find_opportunities");
    expect(as("Search again as Director")).toBe("find:find_opportunities");
  });
});
