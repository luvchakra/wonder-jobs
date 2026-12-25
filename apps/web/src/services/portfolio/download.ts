"use client";
import type { PortfolioContent } from "@/domain/portfolio/portfolio";
import { DOCX_MIME } from "@/lib/docx";
import { downloadBytes } from "@/lib/download";
import { paperName, type PaperImage } from "./paper";

/** A picture as a JPEG of a sensible size for paper (PDFs can't hold WebP); undefined when it can't be read. `square` crops it. */
async function forPaper(src: string, most: number, square = false): Promise<PaperImage | undefined> {
  try {
    const res = await fetch(src);
    if (!res.ok) return undefined;
    const bmp = await createImageBitmap(await res.blob());
    const side = Math.min(bmp.width, bmp.height);
    const [sw, sh] = square ? [side, side] : [bmp.width, bmp.height];
    const scale = Math.min(1, most / Math.max(sw, sh));
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(sw * scale));
    c.height = Math.max(1, Math.round(sh * scale));
    const g = c.getContext("2d")!;
    g.fillStyle = "#fff";
    g.fillRect(0, 0, c.width, c.height);
    // A portrait keeps its upper part, where the face is, as the page does.
    g.drawImage(bmp, (bmp.width - sw) / 2, (bmp.height - sh) / 4, sw, sh, 0, 0, c.width, c.height);
    const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/jpeg", 0.88));
    return blob ? { jpeg: new Uint8Array(await blob.arrayBuffer()), width: c.width, height: c.height } : undefined;
  } catch {
    return undefined;
  }
}

/** Saves the page as a file, made here from what this visitor sees. Says whether some letters couldn't be printed. */
export async function downloadPortfolio(as: "pdf" | "docx", o: { content: PortfolioContent; photoSrc?: string; imageBase: string; url?: string }): Promise<{ lettersLeftOut: boolean }> {
  const wanted = [...new Set((o.content.sections.find((s) => s.id === "work")?.items ?? []).flatMap((i) => i.image ?? []))];
  const [photo, ...pics] = await Promise.all([o.content.photo && o.photoSrc ? forPaper(o.photoSrc, 480, true) : undefined, ...wanted.map((id) => forPaper(id.startsWith("/") ? id : `${o.imageBase}/${encodeURIComponent(id)}`, 900))]);
  const input = { content: o.content, photo, images: new Map(wanted.flatMap((id, i) => (pics[i] ? [[id, pics[i]] as const] : []))), url: o.url };
  const missing = new Set<string>();
  let bytes: Uint8Array;
  if (as === "pdf") {
    const [{ portfolioPdf }, { fetchFont }] = await Promise.all([import("./pdf"), import("@/services/resume/pdf")]);
    bytes = await portfolioPdf(input, fetchFont, missing);
  } else bytes = (await import("./docx")).portfolioDocx(input);
  downloadBytes(new Uint8Array(bytes), paperName(o.content.name, as), as === "pdf" ? "application/pdf" : DOCX_MIME);
  return { lettersLeftOut: [...missing].some((ch) => /\p{L}/u.test(ch)) };
}
