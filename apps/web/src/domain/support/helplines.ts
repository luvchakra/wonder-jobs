/**
 * Crisis helplines by country, shown in Therapists and the help guide. A wrong number here can cost a life:
 * - Add or change one only from the helpline's own page or a government page, and record that page as `source`.
 * - Only lines open 24 hours a day, every day, for any adult. A line with shorter hours is left out, not annotated.
 * - `free` only where the source says so.
 * `CHECKED` is the day every source below was last read. A country that isn't here gets the worldwide directory,
 * never another country's number.
 */
export const CHECKED = "2026-12-24";

export interface HelpContact {
  how: "call" | "text";
  /** As people write it. */
  number: string;
  /** The word to text, when the line needs one. */
  say?: string;
}

export interface Helpline {
  name: string;
  contacts: HelpContact[];
  free?: boolean;
  /** "in 20 languages" */
  languages?: string;
  source: string;
}

export interface CountryHelp {
  code: string;
  country: string;
  lines: Helpline[];
  /** What to call when a life is in danger now, in words. */
  emergency: string;
  emergencySource: string;
}

/** The International Association for Suicide Prevention's helpline directory (iasp.info/crisis-centres), 175+ countries. */
export const WORLDWIDE = { name: "Find A Helpline", url: "https://findahelpline.com/i/iasp" };

export const HELPLINES: CountryHelp[] = [
  {
    code: "AU",
    country: "Australia",
    lines: [{ name: "Lifeline", contacts: [{ how: "call", number: "13 11 14" }, { how: "text", number: "0477 13 11 14" }], source: "https://www.lifeline.org.au/131114" }],
    emergency: "000",
    emergencySource: "https://www.lifeline.org.au/131114",
  },
  {
    code: "CA",
    country: "Canada",
    lines: [{ name: "9-8-8 Suicide Crisis Helpline", contacts: [{ how: "call", number: "988" }, { how: "text", number: "988" }], languages: "in English and French", source: "https://988.ca/get-help/what-to-expect" }],
    emergency: "911",
    emergencySource: "https://www.canada.ca/en/public-health/services/mental-health-services/mental-health-get-help",
  },
  {
    code: "FR",
    country: "France",
    lines: [{ name: "3114, the national suicide prevention line", contacts: [{ how: "call", number: "3114" }], free: true, source: "https://sante.gouv.fr/le-numero-national-de-prevention-du-suicide" }],
    emergency: "15 or 112",
    emergencySource: "https://sante.gouv.fr/que-faire-et-qui-sadresser-face-une-crise-suicidaire",
  },
  {
    code: "IN",
    country: "India",
    lines: [{ name: "Tele MANAS, the government's mental health line", contacts: [{ how: "call", number: "14416" }], free: true, languages: "in 20 languages", source: "https://pib.gov.in/PressReleasePage.aspx?PRID=2100593" }],
    emergency: "112",
    emergencySource: "https://www.mha.gov.in/files/inline-documents/GuidelinesERSS20_03112026.pdf",
  },
  {
    code: "IE",
    country: "Ireland",
    lines: [
      { name: "Samaritans", contacts: [{ how: "call", number: "116 123" }], free: true, source: "https://www2.hse.ie/mental-health/services-support/get-urgent-help/" },
      { name: "Text About It", contacts: [{ how: "text", number: "50808", say: "HELLO" }], free: true, source: "https://www2.hse.ie/mental-health/services-support/get-urgent-help/" },
    ],
    emergency: "112 or 999",
    emergencySource: "https://www2.hse.ie/mental-health/services-support/get-urgent-help/",
  },
  {
    code: "NZ",
    country: "New Zealand",
    lines: [{ name: "1737, Need to talk?", contacts: [{ how: "call", number: "1737" }, { how: "text", number: "1737" }], free: true, source: "https://www.health.govt.nz/node/6579" }],
    emergency: "111",
    emergencySource: "https://www.health.govt.nz/node/6579",
  },
  {
    code: "SG",
    country: "Singapore",
    lines: [
      { name: "Samaritans of Singapore", contacts: [{ how: "call", number: "1767" }], source: "https://www.sos.org.sg" },
      { name: "national mindline", contacts: [{ how: "call", number: "1771" }], source: "https://www.moh.gov.sg/seeking-healthcare/find-a-facility-or-service/mental-health-services/" },
    ],
    emergency: "995",
    emergencySource: "https://scdf.gov.sg/home/about-us/information/scdf-emergency-medical-services",
  },
  {
    code: "AE",
    country: "United Arab Emirates",
    lines: [{ name: "Sakina, from Abu Dhabi's Department of Health", contacts: [{ how: "call", number: "800 725462" }], languages: "in Arabic and English", source: "https://www.doh.gov.ae/en/news/doh-activates-247-mental-health-support-hotline-800-sakina-(725462)" }],
    emergency: "999 (police) or 998 (ambulance)",
    emergencySource: "https://u.ae/en/information-and-services/justice-safety-and-the-law/handling-emergencies",
  },
  {
    code: "GB",
    country: "United Kingdom",
    lines: [
      { name: "Samaritans", contacts: [{ how: "call", number: "116 123" }], free: true, source: "https://www.samaritans.org/how-we-can-help/contact-samaritan/" },
      { name: "Shout", contacts: [{ how: "text", number: "85258", say: "SHOUT" }], free: true, source: "https://www.nhs.uk/mental-health/feelings-symptoms-behaviours/behaviours/help-for-suicidal-thoughts/" },
    ],
    emergency: "999",
    emergencySource: "https://www.nhs.uk/mental-health/advice-for-life-situations-and-events/where-to-get-urgent-help-for-mental-health/",
  },
  {
    code: "US",
    country: "United States",
    lines: [{ name: "988 Suicide & Crisis Lifeline", contacts: [{ how: "call", number: "988" }, { how: "text", number: "988" }], source: "https://www.samhsa.gov/mental-health/988/key-messages" }],
    emergency: "911",
    emergencySource: "https://www.911.gov/calling-911/frequently-asked-questions/",
  },
];

export const helpFor = (code: string | undefined): CountryHelp | undefined => HELPLINES.find((h) => h.code === code);

/** The device's time zones in each country above (IANA names, with the old ones browsers still report). */
const ZONES: Record<string, string> = {
  AU: "Australia/* Antarctica/Macquarie",
  CA: "America/Atikokan America/Blanc-Sablon America/Cambridge_Bay America/Coral_Harbour America/Creston America/Dawson America/Dawson_Creek America/Edmonton America/Fort_Nelson America/Glace_Bay America/Goose_Bay America/Halifax America/Inuvik America/Iqaluit America/Moncton America/Montreal America/Nipigon America/Pangnirtung America/Rainy_River America/Rankin_Inlet America/Regina America/Resolute America/St_Johns America/Swift_Current America/Thunder_Bay America/Toronto America/Vancouver America/Whitehorse America/Winnipeg America/Yellowknife Canada/*",
  FR: "Europe/Paris",
  IN: "Asia/Kolkata Asia/Calcutta",
  IE: "Europe/Dublin",
  NZ: "Pacific/Auckland Pacific/Chatham",
  SG: "Asia/Singapore",
  AE: "Asia/Dubai",
  GB: "Europe/London",
  US: "America/Adak America/Anchorage America/Boise America/Chicago America/Denver America/Detroit America/Fort_Wayne America/Indiana/* America/Indianapolis America/Juneau America/Kentucky/* America/Los_Angeles America/Louisville America/Menominee America/Metlakatla America/New_York America/Nome America/North_Dakota/* America/Phoenix America/Sitka America/Yakutat Pacific/Honolulu US/*",
};

/** The country a device's time zone is in, when we have its helplines: where the person is now, which is what decides the numbers that work. */
export function countryOfZone(zone: string | undefined): string | undefined {
  if (!zone) return undefined;
  return Object.keys(ZONES).find((code) => ZONES[code].split(" ").some((z) => (z.endsWith("*") ? zone.startsWith(z.slice(0, -1)) : z === zone)));
}

/** "tel:" or "sms:" with only what a phone dials. */
export const contactHref = (c: HelpContact) => `${c.how === "call" ? "tel" : "sms"}:${c.number.replace(/[^\d+]/g, "")}`;

/** "Call 14416", "Text SHOUT to 85258" */
export const contactLabel = (c: HelpContact) => (c.how === "call" ? `Call ${c.number}` : `Text ${c.say ? `${c.say} to ` : ""}${c.number}`);

/** "Free, open 24 hours a day, in 20 languages" */
export const lineFacts = (l: Helpline) => [l.free ? "Free, open 24 hours a day" : "Open 24 hours a day", l.languages].filter(Boolean).join(", ");
