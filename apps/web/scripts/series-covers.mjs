#!/usr/bin/env node
/**
 * Draws the covers of the course series (domain/skills/courseSeries.ts), in the style of the courses' thumbnails:
 * `public/courses/series/<id>.webp` for a wide screen and `<id>-phone.webp`, a slim band, for a phone. All of it is our own drawing,
 * with Lucide's icons. The series' name isn't in the picture: the page writes it over the left side, which is kept clear.
 *
 *   node scripts/series-covers.mjs [id …]     only those series; all of them for none
 *
 * A new series: add a line to SERIES with its colours, its drawing and four icons, run this and look at both pictures.
 */
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import * as lucide from "lucide-react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import sharp from "sharp";

const OUT = fileURLToPath(new URL("../public/courses/series/", import.meta.url));

/** Dark side, middle, bright side: a family of courses shares its colours with its thumbnails. */
const COLOURS = {
  identity: ["#12062e", "#4c1d95", "#9333ea"],
  ai: ["#2b0618", "#a3154f", "#ea6a35"],
  security: ["#041726", "#075483", "#12908a"],
  data: ["#04200f", "#0f6b35", "#5c9a2c"],
  quantum: ["#04141f", "#0c566c", "#17a79f"],
};
const TILE = { green: ["#22c55e", "#15803d"], amber: ["#fbbf24", "#d97706"], violet: ["#8b5cf6", "#6d28d9"], red: ["#fb5a6f", "#be123c"], blue: ["#38bdf8", "#0369a1"], pink: ["#f472b6", "#be185d"], teal: ["#2dd4bf", "#0f766e"] };

const icon = (name, x, y, size, color = "#fff", width = 2) => {
  if (!lucide[name]) throw new Error(`No icon called ${name}`);
  return `<g transform="translate(${x} ${y})">${renderToStaticMarkup(createElement(lucide[name], { size, color, strokeWidth: width }))}</g>`;
};
const tile = ([name, colour], x, y, size, turn = 0) =>
  `<g transform="translate(${x} ${y}) rotate(${turn})" filter="url(#soft)"><rect x="${-size / 2}" y="${-size / 2}" width="${size}" height="${size}" rx="${size * 0.24}" fill="url(#t-${colour})"/><path d="M${-size / 2} ${-size * 0.05} V${-size * 0.26} a${size * 0.24} ${size * 0.24} 0 0 1 ${size * 0.24} ${-size * 0.24} h${size * 0.52} a${size * 0.24} ${size * 0.24} 0 0 1 ${size * 0.24} ${size * 0.24} V${-size * 0.05} Q0 ${size * 0.12} ${-size / 2} ${-size * 0.05}Z" fill="#fff" opacity=".16"/>${icon(name, -size * 0.28, -size * 0.28, size * 0.56)}</g>`;

/* Drawings, each about 340 by 340 around 0,0. */
const at = (x, y, scale, turn, inside) => `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${scale})">${inside}</g>`;
const padlock = (body = "violet", open = false) =>
  `<g filter="url(#soft)"><path d="M-62 -20 V-78 a62 62 0 0 1 124 0 V${open ? -52 : -20}" fill="none" stroke="#64748b" stroke-width="42"${open ? ' transform="rotate(-24 -62 -20)"' : ""}/><path d="M-62 -20 V-78 a62 62 0 0 1 124 0 V${open ? -52 : -20}" fill="none" stroke="url(#steel)" stroke-width="34"${open ? ' transform="rotate(-24 -62 -20)"' : ""}/><rect x="-108" y="-24" width="216" height="172" rx="26" fill="url(#t-${body})" stroke="#1e1b4b" stroke-opacity=".55" stroke-width="5"/><path d="M-90 4 a16 16 0 0 1 16 -14 H20" stroke="#fff" stroke-opacity=".45" stroke-width="7" stroke-linecap="round" fill="none"/><circle cy="46" r="42" fill="#fde047" opacity=".28"/><path d="M0 24 a22 22 0 0 1 12 40 l8 38 h-40 l8 -38 a22 22 0 0 1 12 -40z" fill="#fde047"/></g>`;
const key = `<g filter="url(#soft)" stroke="#92400e" stroke-width="4" stroke-linejoin="round"><path d="M34 -13 H190 V40 h-24 V16 h-18 V32 h-24 V13 H34z" fill="url(#gold)"/><path fill-rule="evenodd" d="M0 -52 a52 52 0 1 1 -.1 0z M0 -25 a25 25 0 1 0 .1 0z" fill="url(#gold)"/></g>`;
const robot = (eye = "#22d3ee") =>
  `<g filter="url(#soft)"><path d="M0 -128 V-160" stroke="#94a3b8" stroke-width="10"/><circle cy="-170" r="17" fill="${eye}"/><circle cy="-170" r="30" fill="${eye}" opacity=".25"/><rect x="-134" y="-72" width="28" height="66" rx="12" fill="#94a3b8"/><rect x="106" y="-72" width="28" height="66" rx="12" fill="#94a3b8"/><path d="M-92 260 V104 a56 56 0 0 1 56 -56 H36 a56 56 0 0 1 56 56 V260z" fill="url(#shell)" stroke="#475569" stroke-width="4"/><rect x="-34" y="20" width="68" height="34" fill="#64748b"/><rect x="-116" y="-134" width="232" height="168" rx="58" fill="url(#shell)" stroke="#475569" stroke-width="4"/><rect x="-86" y="-100" width="172" height="98" rx="34" fill="#0b1020"/><path d="M-56 -50 q18 -34 36 0 M20 -50 q18 -34 36 0 M-26 -26 q26 20 52 0" fill="none" stroke="${eye}" stroke-width="10" stroke-linecap="round"/><circle cy="118" r="22" fill="#0b1020"/><circle cy="118" r="13" fill="${eye}"/></g>`;
const cloud = `<g filter="url(#soft)"><path d="M-128 92 a72 72 0 0 1 -10 -143 a100 100 0 0 1 186 -52 a82 82 0 0 1 106 88 a55 55 0 0 1 -14 107z" fill="url(#sky)" stroke="#7fb4d8" stroke-width="4"/></g>`;
const paper = (inside = "") => `<g filter="url(#soft)"><path d="M-86 -116 H48 L86 -78 V116 H-86z" fill="#fff" stroke="#cbd5e1" stroke-width="4" stroke-linejoin="round"/><path d="M48 -116 V-78 H86z" fill="#cbd5e1"/>${inside || [-52, -20, 12, 44, 76].map((y, i) => `<path d="M-58 ${y} H${[50, 58, 34, 58, 10][i]}" stroke="${i === 2 ? "#0ea5e9" : "#a8b3c4"}" stroke-width="12" stroke-linecap="round"/>`).join("")}</g>`;
const table = (head = "#15803d") => `<g filter="url(#soft)"><rect x="-150" y="-112" width="300" height="224" rx="16" fill="#fff"/><path d="M-150 -62 V-96 a16 16 0 0 1 16 -16 H134 a16 16 0 0 1 16 16 V-62z" fill="${head}"/><rect x="-150" y="-18" width="300" height="44" fill="#fde68a"/><path d="M-150 -18 H150 M-150 26 H150 M-150 69 H150 M-50 -62 V112 M50 -62 V112" stroke="#d7dee8" stroke-width="4"/>${[-40, 4, 48, 90].map((y, r) => [-100, 0, 100].map((x, c) => `<path d="M${x - 24} ${y} h${[48, 34, 42, 28][(r + c) % 4]}" stroke="${r === 1 ? "#92400e" : "#94a3b8"}" stroke-width="11" stroke-linecap="round"/>`).join("")).join("")}</g>`;
const bars = `<g filter="url(#soft)"><rect x="-120" y="-88" width="240" height="176" rx="16" fill="#fff"/><rect x="-92" y="-2" width="38" height="62" rx="6" fill="#6ee7b7"/><rect x="-40" y="-30" width="38" height="90" rx="6" fill="#34d399"/><rect x="12" y="-14" width="38" height="74" rx="6" fill="#10b981"/><rect x="64" y="-62" width="38" height="122" rx="6" fill="#15803d"/></g>`;
/** Lines of code as bars of colour, so no words are in the picture. */
const code = (edge = "#a78bfa") => `<g filter="url(#soft)"><rect x="-160" y="-116" width="320" height="232" rx="18" fill="#170f2e" stroke="${edge}" stroke-width="5"/><circle cx="-132" cy="-88" r="8" fill="#fb5a6f"/><circle cx="-108" cy="-88" r="8" fill="#fbbf24"/><circle cx="-84" cy="-88" r="8" fill="#22c55e"/>${[[-130, -48, 56, "#c4b5fd"], [-62, -48, 96, "#e2e8f0"], [-104, -14, 74, "#6ee7b7"], [-18, -14, 104, "#94a3b8"], [-104, 20, 128, "#e2e8f0"], [36, 20, 48, "#fda4af"], [-130, 54, 40, "#c4b5fd"], [-78, 54, 112, "#6ee7b7"], [-130, 86, 74, "#64748b"]].map(([x, y, w, c]) => `<path d="M${x} ${y} h${w}" stroke="${c}" stroke-width="13" stroke-linecap="round"/>`).join("")}</g>`;
const monitor = `<g filter="url(#soft)"><path d="M-34 104 H34 L48 158 H-48z" fill="#94a3b8"/><rect x="-74" y="152" width="148" height="14" rx="7" fill="#cbd5e1"/><rect x="-176" y="-128" width="352" height="236" rx="18" fill="#cbd5e1"/><rect x="-162" y="-114" width="324" height="208" rx="8" fill="#0b1626"/>${["#14532d", "#14532d", "#be123c", "#14532d"].map((c, i) => `<rect x="-146" y="${-98 + i * 48}" width="292" height="36" rx="7" fill="${c}"/><circle cx="-122" cy="${-80 + i * 48}" r="8" fill="${i === 2 ? "#fecdd3" : "#4ade80"}"/><path d="M-98 ${-80 + i * 48} h${[150, 190, 170, 120][i]}" stroke="#fff" stroke-opacity=".75" stroke-width="9" stroke-linecap="round"/>`).join("")}</g>`;
const shield = (c = "green") => `<g filter="url(#soft)"><path d="M0 -112 C34 -84 70 -74 104 -72 V-4 C104 62 58 100 0 124 C-58 100 -104 62 -104 -4 V-72 C-70 -74 -34 -84 0 -112z" fill="url(#t-${c})" stroke="#fff" stroke-width="9" stroke-linejoin="round"/><path d="M-46 2 L-12 38 L50 -32" fill="none" stroke="#fff" stroke-width="22" stroke-linecap="round" stroke-linejoin="round"/></g>`;
const bubble = `<g filter="url(#soft)"><path d="M-130 -78 a24 24 0 0 1 24 -24 H106 a24 24 0 0 1 24 24 V36 a24 24 0 0 1 -24 24 H-28 L-74 108 L-66 60 H-106 a24 24 0 0 1 -24 -24z" fill="#fff"/><path d="M-92 -58 H70 M-92 -20 H92 M-92 18 H20" stroke="#a8b3c4" stroke-width="14" stroke-linecap="round"/><path d="M-92 -58 H-30" stroke="#7c3aed" stroke-width="14" stroke-linecap="round"/></g>`;
const pass = `<g filter="url(#soft)"><path d="M-20 -190 L-6 -112 M36 -190 L8 -112" stroke="#fde047" stroke-width="11"/><rect x="-80" y="-112" width="160" height="206" rx="16" fill="#fff"/><path d="M-80 -70 V-96 a16 16 0 0 1 16 -16 H64 a16 16 0 0 1 16 16 V-70z" fill="#7c3aed"/>${icon("Bot", -36, -54, 72, "#7c3aed")}<path d="M-44 44 H44" stroke="#cbd5e1" stroke-width="12" stroke-linecap="round"/><path d="M-30 70 H30" stroke="#22c55e" stroke-width="12" stroke-linecap="round"/></g>`;
const gear = (r, fill) => `<g filter="url(#soft)"><path d="${Array.from({ length: 10 }, (_, i) => [[-0.2, 0.8], [-0.13, 1], [0.13, 1], [0.2, 0.8]].map(([a, k]) => { const t = ((i + a * 1.25) * Math.PI) / 5; return `${(Math.cos(t) * r * k).toFixed(1)} ${(Math.sin(t) * r * k).toFixed(1)}`; }).join(" L")).map((p, i) => `${i ? "L" : "M"}${p}`).join(" ")}z M${r * 0.36} 0 a${r * 0.36} ${r * 0.36} 0 1 0 ${-r * 0.72} 0 a${r * 0.36} ${r * 0.36} 0 1 0 ${r * 0.72} 0z" fill="${fill}" fill-rule="evenodd" stroke="#0003" stroke-width="3"/></g>`;
const ball = (r, turn) => `<g filter="url(#soft)"><circle r="${r}" fill="url(#ball)"/><g fill="none" stroke="#a5f3fc" stroke-width="3" opacity=".75"><ellipse rx="${r}" ry="${r * 0.3}"/><ellipse rx="${r * 0.3}" ry="${r}"/></g><g transform="rotate(${turn})"><path d="M0 0 V${-r * 0.86}" stroke="#fde047" stroke-width="9" stroke-linecap="round"/><circle cy="${-r * 0.9}" r="12" fill="#fde047"/></g></g>`;
const atom = `<g fill="none" stroke="#a5f3fc" stroke-width="9" filter="url(#soft)">${[0, 60, 120].map((a) => `<ellipse rx="186" ry="70" transform="rotate(${a})"/>`).join("")}</g><circle cx="186" r="15" fill="#fde047"/><circle cx="-93" cy="161" r="15" fill="#fde047"/><circle cx="-93" cy="-161" r="15" fill="#fde047"/>`;

/** What each cover shows: its family's colours, its drawing, and four icons, one for each of its courses' subjects and one more. */
const SERIES = {
  iam: ["identity", at(20, 10, 1.12, 0, padlock()) + at(-150, 128, 0.95, -24, key), [["UserRoundCheck", "green"], ["Fingerprint", "red"], ["LayoutGrid", "blue"], ["ShieldCheck", "amber"]]],
  "identity-for-ai-agents": ["identity", at(66, 26, 1.12, 0, robot()) + at(-128, 10, 0.92, -8, pass), [["Ticket", "green"], ["Timer", "amber"], ["Waypoints", "blue"], ["CircleStop", "red"]]],
  "ai-automation": ["ai", at(30, 26, 1.12, 0, robot()) + at(-146, -76, 0.86, 0, gear(82, "#fbbf24")) + at(-128, 96, 0.86, 14, gear(58, "#e2e8f0")), [["Workflow", "violet"], ["Mail", "blue"], ["Wrench", "green"], ["ChartLine", "amber"]]],
  "ai-governance": ["ai", at(66, 26, 1.12, 0, robot("#fbbf24")) + tile(["Scale", "violet"], -116, -26, 168, -7), [["ClipboardCheck", "green"], ["Globe", "blue"], ["Landmark", "amber"], ["FileText", "red"]]],
  "prompt-writing": ["ai", at(82, 44, 1.02, 0, robot()) + at(-92, -56, 1.02, -4, bubble), [["Sparkles", "violet"], ["PencilLine", "amber"], ["FlaskConical", "green"], ["ListChecks", "blue"]]],
  "ai-app-security": ["security", at(62, 26, 1.12, 0, robot("#fb5a6f")) + at(-112, 34, 1.02, -6, shield()), [["Bug", "red"], ["KeyRound", "amber"], ["Database", "violet"], ["Crosshair", "pink"]]],
  "cloud-security": ["security", at(4, -34, 1.28, 0, cloud) + at(8, 62, 0.84, 0, padlock()), [["Server", "violet"], ["Network", "amber"], ["Container", "blue"], ["ShieldCheck", "green"]]],
  "security-operations": ["security", at(0, -14, 1.14, 0, monitor), [["BellRing", "amber"], ["Search", "violet"], ["Radar", "green"], ["Siren", "red"]]],
  "dpdp-for-it-teams": ["security", at(-50, -6, 1.36, -6, paper()) + at(98, 48, 1, 5, shield("violet")), [["UserRoundCheck", "green"], ["Trash2", "red"], ["ListChecks", "amber"], ["Handshake", "blue"]]],
  "application-security": ["security", at(-6, -18, 1.18, -4, code("#38bdf8")) + at(116, 84, 0.84, 6, shield()), [["Bug", "red"], ["Fingerprint", "violet"], ["PackageCheck", "amber"], ["GitBranch", "blue"]]],
  "sql-for-data-analysis": ["data", at(-44, -62, 0.96, -5, code()) + at(48, 62, 1, 3, table()), [["Database", "violet"], ["Funnel", "amber"], ["Combine", "blue"], ["Zap", "red"]]],
  "python-for-data-analysis": ["data", at(-30, -46, 1.08, -4, code()) + at(82, 88, 0.92, 4, bars), [["Play", "amber"], ["Table2", "violet"], ["AlarmClock", "red"], ["Merge", "blue"]]],
  "spreadsheet-skills": ["data", at(-28, -36, 1.18, -4, table()) + at(92, 96, 0.84, 5, bars), [["Sigma", "violet"], ["SlidersHorizontal", "amber"], ["Percent", "blue"], ["Funnel", "red"]]],
  quantum: ["quantum", atom + ball(84, 38), [["Atom", "amber"], ["Dices", "violet"], ["CodeXml", "green"], ["AudioWaveform", "pink"]]],
};

function draw([family, art, icons], phone) {
  const [dark, mid, bright] = COLOURS[family];
  const [w, h] = phone ? [1080, 216] : [1920, 480];
  const [cx, cy, k] = phone ? [884, 108, 0.47] : [1440, 240, 0.98];
  const spots = phone ? [[-284, -100, 104, -8], [-272, 104, 94, 7], [288, -102, 98, 8], [284, 100, 106, -6]] : [[-344, -122, 96, -8], [-300, 128, 82, 7], [330, -118, 88, 8], [350, 116, 100, -6]];
  const rays = Array.from({ length: 24 }, (_, i) => [i, i + 0.5].map((n) => (n * Math.PI) / 12)).map(([a, b]) => `<path d="M${cx} ${cy} L${cx + 2200 * Math.cos(a)} ${cy + 2200 * Math.sin(a)} L${cx + 2200 * Math.cos(b)} ${cy + 2200 * Math.sin(b)}z"/>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs>
<linearGradient id="bg" x1="0" x2="1" y1="0" y2=".25"><stop offset="0" stop-color="${dark}"/><stop offset=".55" stop-color="${mid}"/><stop offset="1" stop-color="${bright}"/></linearGradient>
<radialGradient id="glow" gradientUnits="userSpaceOnUse" cx="${cx}" cy="${cy}" r="${h}"><stop offset="0" stop-color="${bright}" stop-opacity=".95"/><stop offset="1" stop-color="${bright}" stop-opacity="0"/></radialGradient>
<linearGradient id="shade" x1="0" x2="1"><stop offset="0" stop-color="${dark}" stop-opacity=".9"/><stop offset=".5" stop-color="${dark}" stop-opacity=".45"/><stop offset=".72" stop-color="${dark}" stop-opacity="0"/></linearGradient>
${Object.entries(TILE).map(([n, [a, b]]) => `<linearGradient id="t-${n}" x1="0" y1="0" x2=".6" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`).join("")}
<linearGradient id="steel" x1="0" x2="1"><stop offset="0" stop-color="#f1f5f9"/><stop offset=".5" stop-color="#cbd5e1"/><stop offset="1" stop-color="#94a3b8"/></linearGradient>
<linearGradient id="gold" x1="0" y1="0" x2=".4" y2="1"><stop offset="0" stop-color="#fde047"/><stop offset="1" stop-color="#d97706"/></linearGradient>
<linearGradient id="shell" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#cbd5e1"/></linearGradient>
<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#a5d4f3"/></linearGradient>
<radialGradient id="ball" cx=".35" cy=".3" r=".85"><stop offset="0" stop-color="#a5f3fc"/><stop offset=".45" stop-color="#22b8cf"/><stop offset="1" stop-color="#0b4a6f"/></radialGradient>
<filter id="soft" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="8" stdDeviation="9" flood-color="#000" flood-opacity=".38"/></filter></defs>
<rect width="${w}" height="${h}" fill="url(#bg)"/><rect width="${w}" height="${h}" fill="url(#glow)"/><g fill="#fff" opacity=".055">${rays}</g><rect width="${w}" height="${h}" fill="url(#shade)"/>
<g transform="translate(${cx} ${cy}) scale(${k})">${art}${icons.map((t, i) => tile(t, ...spots[i])).join("")}</g></svg>`;
}

mkdirSync(OUT, { recursive: true });
const only = process.argv.slice(2);
for (const [id, cover] of Object.entries(SERIES)) {
  if (only.length && !only.includes(id)) continue;
  for (const phone of [false, true]) await sharp(Buffer.from(draw(cover, phone))).webp({ quality: 84 }).toFile(`${OUT}${id}${phone ? "-phone" : ""}.webp`);
  console.log(id);
}
