import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { normalizeAll, validateSource } from "../src/core.mjs";

const def = JSON.parse(await readFile(new URL("../sources/uk-school-apprenticeships.json", import.meta.url), "utf8"));
const now = Date.parse("2026-12-28T09:00:00Z");
const item = (title, over = {}) => ({ title, url: `https://teaching-vacancies.service.gov.uk/jobs/${encodeURIComponent(title)}`, description: "<p>Work in a school.</p>", datePosted: "2026-12-11", validThrough: "2027-01-07T09:00:00+00:00", hiringOrganization: { name: "Meridian Trust" }, jobLocation: { address: { addressLocality: "Huntingdon", addressCountry: "United Kingdom" } }, ...over });
const titles = (items) => normalizeAll({ ...validateSource(def), enabled: true }, items, new Date(now).toISOString(), now).results.map((r) => r.title);

test("keeps vacancies that are apprenticeships (titles from the live feed, 2026-12-28)", () => {
  const kept = ["IT Apprentice", "Apprentice Teaching Assistant", "Level 3 Early Years Apprenticeship", "Apprentice Careers Advisor (Fixed Term Contract)", "Apprentice Forest School Practitioner", "Teaching Assistant (Apprenticeship Available)"];
  assert.deepEqual(titles(kept.map((t) => item(t))), kept);
});

test("leaves out ordinary jobs, and jobs that run an apprenticeship programme", () => {
  const out = ["Teacher of Maths", "Assessor - Plumbing Apprenticeship", "Apprenticeship Recruitment Advisor", "Apprenticeship Programme Officer", "Apprenticeship Skills Co-ordinator in Plumbing", "Apprenticeships Administrator", "Apprenticeship Practitioner – Construction", "Apprenticeship Support & Quality Improvement Manager"];
  assert.deepEqual(titles(out.map((t) => item(t))), []);
});

test("leaves out a vacancy whose closing date has gone by", () => {
  assert.deepEqual(titles([item("IT Apprentice", { validThrough: "2026-12-20T09:00:00+00:00" })]), []);
});
