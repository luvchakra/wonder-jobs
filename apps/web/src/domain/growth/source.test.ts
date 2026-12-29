import { describe, expect, it } from "vitest";
import { landingOf, readSource, sharedLink, sourceOf } from "./source";

const site = "https://works.wonderapps.biz";
const from = (path: string, referrer = "") => sourceOf(`${site}${path}`, referrer);
const isCourse = (s: string) => s === "iam-season-1";

describe("where a visit came from", () => {
  it("takes our own link's tags first", () => {
    expect(from("/?utm_source=youtube&utm_medium=video&utm_campaign=ww-p1", "https://www.google.com/")).toEqual({ source: "youtube", medium: "video", campaign: "ww-p1", landing: "/" });
    expect(from("/?utm_source=some-newsletter").source).toBe("other");
  });

  it("reads Instagram's and Facebook's own tags", () => {
    expect(from("/?utm_source=ig&utm_medium=social&utm_content=link_in_bio")).toMatchObject({ source: "instagram", medium: "profile", campaign: "bio" });
    expect(from("/?utm_source=fb").source).toBe("facebook");
  });

  it("keeps no tag with capitals, spaces, an address or 100 characters", () => {
    for (const bad of ["YouTube", "you tube", "me@example.com", "a".repeat(100), "chatgpt.com"]) {
      const q = encodeURIComponent(bad);
      expect(from(`/?utm_source=${q}&utm_medium=${q}&utm_campaign=${q}`), bad).toEqual({ source: "direct", medium: "", campaign: "", landing: "/" });
    }
  });

  it("goes by the website before it otherwise", () => {
    const sites: Record<string, string> = {
      "https://www.google.co.in/": "google", "https://mail.google.com/": "email", "https://gemini.google.com/app": "ai", "https://chatgpt.com/": "ai",
      "https://www.bing.com/": "search", "https://m.youtube.com/": "youtube", "https://l.instagram.com/": "instagram", "https://lm.facebook.com/": "facebook",
      "https://t.co/abc": "x", "android-app://com.google.android.gm/": "email", "android-app://com.google.android.googlequicksearchbox/": "google",
      "https://wonderapps.biz/": "wonderapps", "https://netflix.com/": "other",
    };
    for (const [url, source] of Object.entries(sites)) expect(from("/", url).source, url).toBe(source);
  });

  it("knows our own site's adverts from our other apps, without tags", () => {
    for (const url of ["https://wonderapps.biz/forms", "https://www.wonderapps.biz/"]) expect(from("/", url)).toEqual({ source: "wonderapps", medium: "ad", campaign: "", landing: "/" });
    expect(from("/", "https://home.wonderapps.biz/")).toEqual({ source: "wonderapps", medium: "", campaign: "", landing: "/" });
    expect(from("/?utm_source=wonderapps&utm_medium=ad&utm_campaign=home-forms", "https://wonderapps.biz/").campaign).toBe("home-forms");
  });

  it("is direct with nothing to go by, or only our own, sign-in and payment pages", () => {
    for (const url of ["", `${site}/about`, "https://accounts.google.com/", "https://abc.supabase.co/", "https://api.razorpay.com/", "not a url"]) expect(from("/", url).source, url).toBe("direct");
  });

  it("finds the tags of a page that sent its visitor to sign in", () => {
    const next = encodeURIComponent("/app/hiring?utm_source=share&utm_medium=member&utm_campaign=team");
    expect(from(`/sign-in?next=${next}`, "https://mail.google.com/")).toEqual({ source: "share", medium: "member", campaign: "team", landing: "/sign-in" });
  });

  it("names the first page by its kind, never by an id", () => {
    expect(["/", "/courses/iam-season-1", "/j/adzuna:42", "/s/events/ev-9", "/p/asha-rao", "/careers/acme/dev", "/app/jobs", "/reset-password", "/about/"].map(landingOf)).toEqual(["/", "/courses/iam-season-1", "/j", "/s/events", "/p", "/careers", "other", "other", "/about"]);
  });
});

describe("what the server accepts", () => {
  it("keeps only values from the lists", () => {
    const ok = { source: "youtube", medium: "video", campaign: "ww-p1", landing: "/courses/iam-season-1" };
    expect(readSource({ ...ok, email: "a@b.co" }, isCourse)).toEqual(ok);
    expect(readSource({ source: "google", medium: "A B", campaign: 5, landing: "/p/asha" }, isCourse)).toEqual({ source: "google", medium: "", campaign: "", landing: "other" });
    expect(readSource({ ...ok, landing: "/courses/made-up" }, isCourse)?.landing).toBe("other");
    for (const bad of [null, "youtube", {}, { source: "unknown" }, { source: "Google" }]) expect(readSource(bad, isCourse)).toBeNull();
  });
});

describe("a shared link", () => {
  it("says what kind of thing was shared, and is read back as a share", () => {
    expect(sharedLink(`${site}/s/teaching/1`, "teaching job")).toBe(`${site}/s/teaching/1?utm_source=share&utm_medium=member&utm_campaign=teaching-job`);
    const link = sharedLink(`${site}/s/skillup/x?t=4&r=ab#top`, "course");
    expect(link).toBe(`${site}/s/skillup/x?t=4&r=ab&utm_source=share&utm_medium=member&utm_campaign=course#top`);
    expect(sourceOf(link, "https://wa.me/")).toEqual({ source: "share", medium: "member", campaign: "course", landing: "/s/skillup" });
  });

  it("to a job, a listing, a course or its video needs no tags to be counted the same way", () => {
    const from = (path: string) => sourceOf(`${site}${path}`, "https://wa.me/");
    expect(from("/s/skillup/iam-season-1--1-2?t=42")).toEqual({ source: "share", medium: "member", campaign: "video", landing: "/s/skillup" });
    expect(from("/s/skillup/iam-season-1")).toEqual({ source: "share", medium: "member", campaign: "course", landing: "/s/skillup" });
    expect(from("/s/skillup/iam-season-1?utm_source=youtube")).toMatchObject({ source: "youtube" });
    for (const [path, campaign, landing] of [
      ["/j/adzuna%3A42", "job", "/j"], ["/s/teaching/t1", "teaching-job", "/s/teaching"], ["/s/events/1", "event", "/s/events"], ["/s/internships/1", "internship", "/s/internships"],
      ["/s/services/1", "service", "/s/services"], ["/s/therapists/1", "practitioner", "/s/therapists"], ["/s/marketplace/1", "listing", "/s/marketplace"], ["/s/scholarships/1", "scholarship", "/s/scholarships"],
    ])
      expect(from(path), path).toEqual({ source: "share", medium: "member", campaign, landing });
    // From another page of ours, or to a page anyone can come to by themselves.
    expect(sourceOf(`${site}/j/1`, `${site}/find`)).toMatchObject({ source: "direct", landing: "/j" });
    for (const other of ["/p/asha", "/c/com_1", "/careers/acme/1", "/s/nothing/1"]) expect(from(other), other).toMatchObject({ source: "whatsapp" });
  });
});
