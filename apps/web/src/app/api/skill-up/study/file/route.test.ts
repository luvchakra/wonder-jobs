import { beforeEach, describe, expect, it, vi } from "vitest";

const pack = vi.hoisted(() => ({ terms: [["T", "M"]] as string[][], files: ["workbook.pdf", "flashcards.pdf", "all-resources.zip"].map((name) => ({ name, title: name, about: "", bytes: 100 })) }));
const media = vi.hoisted(() => ({ file: vi.fn() }));
vi.mock("@/server/auth", () => ({ requireSession: async () => ({ tenantId: "t" }) }));
vi.mock("@/server/rateLimit", () => ({ rateLimit: () => ({ ok: true }) }));
vi.mock("@/server/skillup/catalogue", () => ({ coursesOpenTo: async () => [{ slug: "open" }] }));
vi.mock("@/server/skillup/study", () => ({ studyPack: async () => pack }));
vi.mock("@/server/skillup/courseMedia", () => ({ mediaKeys: async () => ({ id: "i", secret: "s" }), signedUrl: (_: unknown, path: string) => `https://media.test/${path}`, mediaFile: media.file }));
vi.mock("@/server/skillup/zip", () => ({ zipWithout: (b: Buffer, drop: (n: string) => boolean) => Buffer.from(b.toString().split(",").filter((n) => !drop(n)).join(",")) }));
import { GET } from "./route";

const get = (file: string, course = "open") => GET(new Request(`https://x.test/api?course=${course}&file=${file}`));
beforeEach(() => {
  pack.terms = [["T", "M"]];
  media.file.mockReset().mockResolvedValue(Buffer.from("C - Workbook.pdf,C - Flashcards.pdf,C - Transcript.pdf"));
});

describe("a course's downloads", () => {
  it("opens a file the course lists, and none of a course this member can't open", async () => {
    expect((await get("workbook.pdf")).headers.get("location")).toBe("https://media.test/open/workbook.pdf");
    expect((await get("workbook.pdf", "closed")).status).toBe(404);
  });
  it("doesn't give out the printed flashcards, alone or in the zip of everything", async () => {
    expect((await get("flashcards.pdf")).status).toBe(404);
    const zip = await get("all-resources.zip");
    expect(await zip.text()).toBe("C - Workbook.pdf,C - Transcript.pdf");
    expect(zip.headers.get("content-type")).toBe("application/zip");
  });
  it("says so when the storage can't be read", async () => {
    media.file.mockResolvedValue(null);
    expect((await get("all-resources.zip")).status).toBe(502);
  });
  it("still gives them out where the page has no cards", async () => {
    pack.terms = [];
    expect((await get("flashcards.pdf")).headers.get("location")).toMatch(/flashcards\.pdf$/);
    expect((await get("all-resources.zip")).headers.get("location")).toMatch(/all-resources\.zip$/);
  });
});
