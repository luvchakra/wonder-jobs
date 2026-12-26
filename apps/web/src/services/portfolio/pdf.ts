import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, PDFString, rgb, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";
import { fallbackKey, fontKey, printableText, segment, widthOf, wrap, type FontKey, type Weight } from "@/domain/resume/fonts";
import type { FontLoader } from "@/services/resume/pdf";
import { INK, LINE, MUTED, paperOf, plainUrl, whole, type PaperImage, type PaperInput, type PaperSection } from "./paper";
import type { PortfolioItem } from "@/domain/portfolio/portfolio";
import { qrOf } from "./qr";
import { branded } from "@/lib/brand/current";

const W = 595.28;
const H = 841.89;
const M = 44;
/** Section titles sit in a column of their own, beside what they name. */
const LABEL = 124;
const LEFT = M + LABEL;
const WIDE = W - M - LEFT;
const FOOT = 52;

const color = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return rgb((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
};

/** The page as a printable A4 profile. `missing` collects letters no embedded font has, so the visitor can be told. */
export async function portfolioPdf(input: PaperInput, loadFont: FontLoader, missing: Set<string> = new Set()): Promise<Uint8Array> {
  const p = paperOf(input);
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  pdf.setTitle(`${p.name}: portfolio`);
  pdf.setAuthor(p.name);
  pdf.setCreator(branded("WonderWorks"));
  const fonts = new Map<FontKey, PDFFont>();
  const key = (w: Weight) => fontKey(p.family.file, w);
  for (const w of [400, 600, 700] as const) for (const k of [key(w), fallbackKey(key(w))]) if (!fonts.has(k)) fonts.set(k, await pdf.embedFont(await loadFont(k), { subset: true }));

  let page: PDFPage = pdf.addPage([W, H]);
  let y = 0;
  type Style = { size: number; weight?: Weight; color?: string; lead?: number; link?: string };
  /** One line, `at` measured from the top of the sheet to the line's baseline. */
  const line = (text: string, x: number, at: number, s: Style) => {
    const k = key(s.weight ?? 400);
    let cx = x;
    for (const part of segment(text, k, missing)) {
      page.drawText(part.text, { x: cx, y: H - at, size: s.size, font: fonts.get(part.font)!, color: color(s.color ?? INK) });
      cx += widthOf(part.text, part.font, s.size);
    }
    if (s.link) page.node.addAnnot(pdf.context.register(pdf.context.obj({ Type: "Annot", Subtype: "Link", Rect: [x, H - at - s.size * 0.25, cx, H - at + s.size * 0.85], Border: [0, 0, 0], A: { Type: "Action", S: "URI", URI: PDFString.of(s.link) } })));
    return cx;
  };
  const lines = (text: string, width: number, s: Style) => text.split(/\n+/).flatMap((t) => (printableText(t, key(s.weight ?? 400), missing).trim() ? wrap(t, key(s.weight ?? 400), s.size, width) : []));
  const lead = (s: Style) => s.lead ?? s.size * 1.45;
  const turn = () => {
    page = pdf.addPage([W, H]);
    y = M + 8;
  };
  /** Moves to a new sheet unless this much still fits. */
  const room = (h: number) => {
    if (y + h > H - FOOT) turn();
  };
  const para = (text: string, x: number, width: number, s: Style) => {
    for (const l of lines(text, width, s)) {
      room(lead(s));
      y += lead(s);
      line(l, x, y - lead(s) * 0.28, s);
    }
  };
  const embedded = new Map<PaperImage, PDFImage>();
  const picture = async (img: PaperImage, x: number, top: number, w: number, h: number) => {
    if (!embedded.has(img)) embedded.set(img, await pdf.embedJpg(img.jpeg));
    page.drawImage(embedded.get(img)!, { x, y: H - top - h, width: w, height: h });
  };

  /* The opening: a band of the page's colour, as tall as its words need. */
  const onBand = "#ffffff";
  const photo = input.photo ? 118 : 0;
  const bandW = W - 2 * M - (photo ? photo + 28 : 0);
  let size = 40;
  while (size > 22 && wrap(p.name, key(700), size, bandW).length > (size > 30 ? 1 : 2)) size -= 2;
  const nameS: Style = { size, weight: 700, color: onBand, lead: size * 1.08 };
  const headS: Style = { size: 12, color: onBand };
  const tagS: Style = { size: 16, weight: 600, color: onBand, lead: 21 };
  const nameL = lines(p.name, bandW, nameS);
  const headL = lines([p.headline, p.status].filter(Boolean).join(". "), bandW, headS);
  const tagL = lines(p.tagline, bandW, tagS);
  const words = nameL.length * lead(nameS) + (headL.length ? 6 + headL.length * lead(headS) : 0) + (tagL.length ? 16 + tagL.length * lead(tagS) : 0);
  const band = Math.max(words, photo) + 2 * M;
  page.drawRectangle({ x: 0, y: H - band, width: W, height: band, color: color(p.accent) });
  if (input.photo) await picture(input.photo, W - M - photo, M, photo, photo);
  y = (band - words) / 2;
  const put = (ls: string[], s: Style, before = 0) => {
    if (ls.length) y += before;
    for (const l of ls) {
      y += lead(s);
      line(l, M, y - lead(s) * 0.26, s);
    }
  };
  put(nameL, nameS);
  put(headL, headS, 6);
  put(tagL, tagS, 16);
  y = band + 26;

  if (p.facts.length > 1) {
    const col = (W - 2 * M) / p.facts.length;
    p.facts.forEach((f, i) => {
      line(String(f.n), M + i * col, y + 16, { size: 24, weight: 700, color: p.accent });
      line(f.label, M + i * col, y + 32, { size: 9.5, color: MUTED });
    });
    y += 50;
  }
  if (p.links.length) {
    let x = M;
    for (const l of p.links) {
      const url = whole(l.url ?? "", input.url);
      const shown = url.startsWith("mailto:") || /^(website|portfolio)$/i.test(l.title) ? plainUrl(url) : `${l.title}: ${plainUrl(url)}`;
      const s: Style = { size: 9.5, weight: 600, link: url };
      const w = widthOf(shown, key(600), 9.5);
      if (x > M && x + w > W - M) {
        x = M;
        y += 15;
      }
      const text = w > W - 2 * M ? wrap(shown, key(600), 9.5, W - 2 * M)[0] : shown;
      line(text, x, y + 9, s);
      x += w + 20;
    }
    y += 22;
  }

  const bodyS: Style = { size: 10.5, lead: 15.6 };
  const smallS: Style = { size: 9.5, color: MUTED, lead: 13.5 };
  /** Where an entry's parts go, and how much of a sheet it needs to begin on it. */
  const plan = (s: PaperSection, i: PortfolioItem) => {
    const sentence = s.id === "highlights" || s.id === "posts";
    const img = s.id === "work" && i.image ? input.images.get(i.image) : undefined;
    const pw = 150;
    const ph = img ? Math.min(110, (pw * img.height) / img.width) : 0;
    const w = img ? ph * (img.width / img.height) : 0;
    const x = img ? LEFT + w + 16 : LEFT;
    const width = W - M - x;
    const titleS: Style = sentence ? { size: 10.5, lead: 15.6 } : { size: 11.5, weight: 700, lead: 15.6, link: i.url && !i.linkLabel ? whole(i.url, input.url) || undefined : undefined };
    const whenW = i.when && !sentence ? widthOf(i.when, key(400), 9.5) + 12 : 0;
    const title = lines(i.title, width - whenW, titleS);
    // An entry stays on one sheet when it's short enough; a longer one starts with room for its first lines.
    const all = title.length * lead(titleS) + lines([i.sub, sentence ? i.when : ""].filter(Boolean).join(", "), width, smallS).length * lead(smallS) + (i.text ? 3 + lines(i.text, width, bodyS).length * lead(bodyS) : 0) + (i.points ?? []).reduce((h, b) => h + lines(b, width - 12, bodyS).length * lead(bodyS), 0) + (i.tags?.length ? lines(i.tags.join(", "), width, smallS).length * lead(smallS) : 0) + (i.linkLabel ? 14 : 0);
    return { sentence, img, ph, w, x, width, titleS, whenW, title, need: Math.max(ph + 4, all <= 230 ? all : title.length * lead(titleS) + 46) };
  };
  for (const s of p.sections) {
    // A title never sits alone at the foot of a sheet.
    y += 14;
    room(s.items.length && !s.text && !s.words ? 24 + plan(s, s.items[0]).need : 78);
    page.drawLine({ start: { x: M, y: H - y }, end: { x: W - M, y: H - y }, thickness: 0.7, color: color(LINE) });
    y += 16;
    let at = y;
    for (const l of wrap(s.title, key(700), 12.5, LABEL - 18)) {
      at += 15.6;
      line(l, M, at - 4.4, { size: 12.5, weight: 700, color: p.accent });
    }
    for (const [n, t] of (s.text ?? "").split(/\n+/).filter((t) => t.trim()).entries()) {
      if (n) y += 7;
      para(t, LEFT, WIDE, { size: 11.5, lead: 17.2 });
    }
    if (s.words) {
      para(s.items.map((i) => i.title).join(", "), LEFT, WIDE, bodyS);
      continue;
    }
    for (const [n, i] of s.items.entries()) {
      if (n || s.text) y += s.id === "experience" || s.id === "work" ? 14 : 8;
      const { sentence, img, ph, w, x, width, titleS, whenW, title, need } = plan(s, i);
      room(need);
      const top = y;
      const sheet = page;
      if (img) await picture(img, LEFT, top + 3, w, ph);
      if (whenW) line(i.when!, W - M - whenW + 12, y + 11.2, { size: 9.5, color: MUTED });
      for (const l of title) {
        y += lead(titleS);
        line(l, x, y - 4.4, titleS);
      }
      const under = [i.sub, sentence ? i.when : ""].filter(Boolean).join(", ");
      if (under) para(under, x, width, smallS);
      if (i.text) {
        y += 3;
        para(i.text, x, width, bodyS);
      }
      for (const b of i.points ?? []) {
        const ls = lines(b, width - 12, bodyS);
        ls.forEach((l, k) => {
          room(lead(bodyS));
          y += lead(bodyS);
          if (!k) page.drawCircle({ x: x + 3, y: H - y + 8, size: 1.5, color: color(p.accent) });
          line(l, x + 12, y - 4.4, bodyS);
        });
      }
      if (i.tags?.length) para(i.tags.join(", "), x, width, smallS);
      if (i.linkLabel && i.url && whole(i.url, input.url)) {
        room(14);
        y += 14;
        line(i.verified ? `${i.linkLabel}, ${branded("verified by WonderWorks")}` : i.linkLabel, x, y - 4, { size: 9.5, weight: 600, color: p.accent, link: whole(i.url, input.url) });
      }
      if (page === sheet) y = Math.max(y, top + ph + 6);
    }
  }

  const code = input.url ? qrOf(input.url) : null;
  if (code && input.url) {
    y += 26;
    room(92);
    const cell = 78 / code.length;
    code.forEach((row, r) => row.forEach((dark, c) => dark && page.drawRectangle({ x: M + c * cell, y: H - y - (r + 1) * cell, width: cell + 0.05, height: cell + 0.05, color: color(INK) })));
    line("See the live page", LEFT, y + 36, { size: 13, weight: 700 });
    line(plainUrl(input.url), LEFT, y + 53, { size: 10, color: MUTED, link: input.url });
    y += 80;
  }
  const pages = pdf.getPages();
  pages.forEach((sheet, i) => {
    page = sheet;
    const s: Style = { size: 8.5, color: MUTED };
    if (pages.length > 1) {
      line(p.name, M, H - 26, s);
      const n = `${i + 1} of ${pages.length}`;
      line(n, W - M - widthOf(n, key(400), 8.5), H - 26, s);
    }
  });
  return pdf.save();
}
