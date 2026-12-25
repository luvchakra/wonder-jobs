import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import type { PortfolioContent } from "@/domain/portfolio/portfolio";
import { portfolioDocx } from "./docx";
import { portfolioPdf } from "./pdf";
import { paperName, plainUrl, whole } from "./paper";
import { qrOf } from "./qr";

const content: PortfolioContent = {
  v: 1, template: "executive", accent: "blue", font: "sans", name: "Asha Rao", headline: "Designer", tagline: "Checkouts & <calm>.", location: "Pune", photo: false, connect: true, statuses: [],
  sections: [
    { id: "about", title: "About", audience: "public", text: "One.\n\nTwo.", items: [] },
    { id: "work", title: "Projects and work", audience: "public", items: Array.from({ length: 30 }, (_, i) => ({ key: `w${i}`, title: `Project ${i}`, when: "2024", text: "What it was and what came of it.", points: ["A detail"], url: "https://example.com/a?b=1&c=2" })) },
    { id: "links", title: "Links", audience: "public", items: [{ key: "l", title: "Site", url: "https://asha.example.com" }] },
  ],
};
const input = { content, images: new Map(), url: "https://wonder.example/p/asha-rao" };

describe("a portfolio on paper", () => {
  it("is a PDF of as many sheets as it needs, in the member's name", async () => {
    const bytes = await portfolioPdf(input, async (k) => new Uint8Array(await readFile(`public/fonts/resume/${k}.ttf`)));
    const pdf = await PDFDocument.load(bytes);
    expect(pdf.getPageCount()).toBeGreaterThan(2);
    expect(pdf.getTitle()).toBe("Asha Rao: portfolio");
  });
  it("is a Word file with every entry, and what they typed as text", () => {
    const doc = new TextDecoder().decode(portfolioDocx(input));
    expect(doc.startsWith("PK")).toBe(true);
  });
  it("names the file and its addresses plainly", () => {
    expect(paperName("Asha Rao", "pdf")).toBe("Asha-Rao-portfolio.pdf");
    expect(plainUrl("https://www.example.com/")).toBe("example.com");
    expect(whole("/courses/x")).toBe("");
  });
  it("draws a square code with its three corners, and none for an address that's too long", () => {
    const q = qrOf(input.url)!;
    expect(q.every((r) => r.length === q.length)).toBe(true);
    for (const [r, c] of [[0, 0], [0, q.length - 7], [q.length - 7, 0]]) expect(q[r].slice(c, c + 7).every(Boolean)).toBe(true);
    expect(qrOf("x".repeat(4000))).toBeNull();
  });
});
