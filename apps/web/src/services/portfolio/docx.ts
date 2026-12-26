import { writeZip } from "@/lib/zip";
import { INK, LINE, MUTED, paperOf, plainUrl, whole, type PaperImage, type PaperInput } from "./paper";
import { branded } from "@/lib/brand/current";

const esc = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const hex = (c: string) => c.slice(1).toUpperCase();
const EMU = 12700;
/** A4 less the margins, in twentieths of a point. */
const WIDE = 11906 - 2 * 1000;

type R = { t: string; b?: boolean; c?: string; size?: number; link?: string };

/** The page as an editable Word profile: real headings, lists, links and pictures, in the page's colour and lettering. */
export function portfolioDocx(input: PaperInput): Uint8Array<ArrayBuffer> {
  const p = paperOf(input);
  const accent = hex(p.accent);
  const rels: string[] = [];
  const media: PaperImage[] = [];
  const body: string[] = [];
  const run = (r: R) => {
    const pr = `${r.b === undefined ? "" : r.b ? "<w:b/>" : '<w:b w:val="0"/>'}${r.c ? `<w:color w:val="${hex(r.c)}"/>` : ""}${r.size ? `<w:sz w:val="${r.size * 2}"/><w:szCs w:val="${r.size * 2}"/>` : ""}`;
    const x = `<w:r>${pr ? `<w:rPr>${pr}</w:rPr>` : ""}<w:t xml:space="preserve">${esc(r.t)}</w:t></w:r>`;
    if (!r.link) return x;
    rels.push(`<Relationship Id="l${rels.length}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="${esc(r.link)}" TargetMode="External"/>`);
    return `<w:hyperlink r:id="l${rels.length - 1}">${x}</w:hyperlink>`;
  };
  const TAB = "<w:r><w:tab/></w:r>";
  const para = (style: string, inner: string, extra = "") => `<w:p><w:pPr><w:pStyle w:val="${style}"/>${extra}</w:pPr>${inner}</w:p>`;
  const picture = (img: PaperImage, w: number, h: number) => {
    media.push(img);
    const n = media.length;
    const ext = `cx="${Math.round(w * EMU)}" cy="${Math.round(h * EMU)}"`;
    return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent ${ext}/><wp:docPr id="${n}" name="Picture ${n}"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${n}" name="Picture ${n}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="m${n}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext ${ext}/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
  };

  // The opening: one table row of the page's colour, words left and photo right.
  const cell = (w: number, inner: string) => `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/><w:shd w:val="clear" w:color="auto" w:fill="${accent}"/><w:vAlign w:val="center"/></w:tcPr>${inner}</w:tc>`;
  const side = input.photo ? 2500 : 0;
  const words = [para("Title", run({ t: p.name })), ...(p.headline || p.status ? [para("Band", run({ t: [p.headline, p.status].filter(Boolean).join(". ") }))] : []), ...(p.tagline ? [para("Tagline", run({ t: p.tagline }))] : [])].join("");
  body.push(
    `<w:tbl><w:tblPr><w:tblW w:w="${WIDE}" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="320" w:type="dxa"/><w:left w:w="340" w:type="dxa"/><w:bottom w:w="320" w:type="dxa"/><w:right w:w="240" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid><w:gridCol w:w="${WIDE - side}"/>${side ? `<w:gridCol w:w="${side}"/>` : ""}</w:tblGrid><w:tr><w:trPr><w:cantSplit/></w:trPr>${cell(WIDE - side, words)}${input.photo ? cell(side, para("Band", picture(input.photo, 96, 96), '<w:jc w:val="right"/>')) : ""}</w:tr></w:tbl>`,
  );
  if (p.facts.length > 1) body.push(para("Facts", p.facts.map((f) => run({ t: `${f.n} `, b: true, c: p.accent, size: 14 }) + run({ t: f.label, c: MUTED })).join(run({ t: "     " }))));
  if (p.links.length)
    body.push(
      para(
        "Contact",
        p.links
          .map((l) => {
            const url = whole(l.url ?? "", input.url);
            return run({ t: url.startsWith("mailto:") ? plainUrl(url) : `${l.title}: ${plainUrl(url)}`, ...(url ? { link: url } : {}) });
          })
          .join(run({ t: "     " })),
      ),
    );
  for (const s of p.sections) {
    body.push(para("Heading1", run({ t: s.title })));
    for (const t of (s.text ?? "").split(/\n+/).filter(Boolean)) body.push(para("Normal", run({ t })));
    if (s.words) {
      body.push(para("Normal", run({ t: s.items.map((i) => i.title).join(", ") })));
      continue;
    }
    for (const i of s.items) {
      const sentence = s.id === "highlights" || s.id === "posts";
      const url = i.url ? whole(i.url, input.url) : "";
      if (sentence) {
        body.push(para("Bullet", run({ t: i.title }) + ([i.sub, i.when].some(Boolean) ? run({ t: ` (${[i.sub, i.when].filter(Boolean).join(", ")})`, c: MUTED }) : "") + (i.text ? run({ t: `. ${i.text}` }) : "")));
        continue;
      }
      body.push(para("Heading2", run({ t: i.title, ...(url && !i.linkLabel ? { link: url } : {}) }) + (i.when ? TAB + run({ t: i.when, b: false, c: MUTED, size: 10 }) : "")));
      const img = i.image && s.id === "work" ? input.images.get(i.image) : undefined;
      if (i.sub) body.push(para("Sub", run({ t: i.sub }), img || i.text || i.points?.length ? "<w:keepNext/>" : ""));
      if (img) {
        const w = Math.min(300, (200 * img.width) / img.height);
        body.push(para("Picture", picture(img, w, (w * img.height) / img.width), i.text ? "<w:keepNext/>" : ""));
      }
      for (const t of (i.text ?? "").split(/\n+/).filter(Boolean)) body.push(para("Normal", run({ t })));
      for (const t of i.points ?? []) body.push(para("Bullet", run({ t })));
      if (i.tags?.length) body.push(para("Sub", run({ t: i.tags.join(", ") })));
      if (i.linkLabel && url) body.push(para("Normal", run({ t: i.verified ? `${i.linkLabel}, ${branded("verified by WonderWorks")}` : i.linkLabel, link: url, c: p.accent })));
    }
  }
  if (input.url) body.push(para("Contact", run({ t: "See the live page: ", b: true }) + run({ t: plainUrl(input.url), link: input.url, c: p.accent })));

  const font = `<w:rFonts w:ascii="${p.family.word}" w:hAnsi="${p.family.word}" w:cs="${p.family.word}"/>`;
  const style = (id: string, name: string, ppr: string, rpr: string, attrs = "") => `<w:style w:type="paragraph" ${attrs}w:styleId="${id}"><w:name w:val="${name}"/>${id === "Normal" ? "" : '<w:basedOn w:val="Normal"/>'}<w:qFormat/><w:pPr>${ppr}</w:pPr><w:rPr>${rpr}</w:rPr></w:style>`;
  const sz = (n: number) => `<w:sz w:val="${n * 2}"/><w:szCs w:val="${n * 2}"/>`;
  const ink = (c: string) => `<w:color w:val="${hex(c)}"/>`;
  const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
  const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  const styles = `${HEAD}<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr>${font}${ink(INK)}${sz(11)}</w:rPr></w:rPrDefault></w:docDefaults>${[
    style("Normal", "Normal", '<w:spacing w:after="80" w:line="276" w:lineRule="auto"/>', "", 'w:default="1" '),
    style("Title", "Title", '<w:spacing w:after="60" w:line="240" w:lineRule="auto"/>', `<w:b/>${ink("#ffffff")}${sz(32)}`),
    style("Band", "Band", '<w:spacing w:after="0"/>', ink("#ffffff")),
    style("Tagline", "Tagline", '<w:spacing w:before="200" w:after="0" w:line="264" w:lineRule="auto"/>', `<w:b/>${ink("#ffffff")}${sz(15)}`),
    style("Facts", "Facts", '<w:spacing w:before="240" w:after="60"/>', ""),
    style("Contact", "Contact", '<w:spacing w:before="160" w:after="60"/>', ""),
    style("Heading1", "heading 1", `<w:keepNext/><w:pBdr><w:top w:val="single" w:sz="4" w:space="10" w:color="${hex(LINE)}"/></w:pBdr><w:spacing w:before="360" w:after="100"/><w:outlineLvl w:val="0"/>`, `<w:b/><w:color w:val="${accent}"/>${sz(16)}`),
    style("Heading2", "heading 2", `<w:keepNext/><w:tabs><w:tab w:val="right" w:pos="${WIDE}"/></w:tabs><w:spacing w:before="180" w:after="20"/><w:outlineLvl w:val="1"/>`, `<w:b/>${sz(12)}`),
    style("Sub", "Sub", '<w:spacing w:after="50"/>', `${ink(MUTED)}${sz(10)}`),
    style("Picture", "Picture", '<w:spacing w:before="80" w:after="80"/>', ""),
    style("Bullet", "List Bullet", '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr><w:spacing w:after="40"/>', ""),
  ].join("")}</w:styles>`;
  const numbering = `${HEAD}<w:numbering ${W}><w:abstractNum w:abstractNumId="1"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="360" w:hanging="240"/></w:pPr><w:rPr><w:color w:val="${accent}"/></w:rPr></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="1"/></w:num></w:numbering>`;
  const doc = `${HEAD}<w:document ${W} xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:body>${body.join("")}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="900" w:right="1000" w:bottom="900" w:left="1000" w:header="500" w:footer="500" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const PKG = "http://schemas.openxmlformats.org/package/2006";
  const WORD = "application/vnd.openxmlformats-officedocument.wordprocessingml";
  const enc = (s: string) => new TextEncoder().encode(s);
  return writeZip([
    { name: "[Content_Types].xml", data: enc(`${HEAD}<Types xmlns="${PKG}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="${WORD}.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="${WORD}.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="${WORD}.numbering+xml"/></Types>`) },
    { name: "_rels/.rels", data: enc(`${HEAD}<Relationships xmlns="${PKG}/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="word/document.xml"/></Relationships>`) },
    { name: "word/document.xml", data: enc(doc) },
    { name: "word/_rels/document.xml.rels", data: enc(`${HEAD}<Relationships xmlns="${PKG}/relationships"><Relationship Id="s1" Type="${REL}/styles" Target="styles.xml"/><Relationship Id="s2" Type="${REL}/numbering" Target="numbering.xml"/>${media.map((_, i) => `<Relationship Id="m${i + 1}" Type="${REL}/image" Target="media/p${i + 1}.jpg"/>`).join("")}${rels.join("")}</Relationships>`) },
    { name: "word/styles.xml", data: enc(styles) },
    { name: "word/numbering.xml", data: enc(numbering) },
    ...media.map((m, i) => ({ name: `word/media/p${i + 1}.jpg`, data: m.jpeg })),
  ]);
}
