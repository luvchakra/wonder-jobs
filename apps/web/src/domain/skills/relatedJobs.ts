import type { Course, InterestId } from "./courses";

/**
 * The jobs a subject leads to (owner, 2026-12-29: "if the user takes these courses, then what kind of jobs they can
 * expect"), for the slim rows of related jobs on Skill Up, in Communities and among Find's results. A job belongs to a
 * subject by its title alone: what a posting mentions further down (a sales role "at an identity company") says little
 * about the work. A subject with no such job shows none; nothing is put in its place.
 */
interface Field {
  /** What to search in Find for more of them. */
  search: string;
  /** Titles holding one of these, as whole words. */
  titles: string[];
  /** Selling it or hiring for it isn't doing it, unless that is the subject. */
  sells?: true;
}
const FIELDS: Record<InterestId, Field> = {
  ai: { search: "AI engineer", titles: ["ai engineer", "ai engineering", "ai developer", "ai architect", "ai consultant", "ai specialist", "ai analyst", "ai lead", "ai strategist", "ai product manager", "ai program manager", "ai project manager", "ai solutions", "ai operations", "ai automation", "ai governance", "ai enablement", "ai adoption", "ai agent", "ai agents", "ai ml", "ml ai", "applied ai", "manager ai", "engineer ai", "developer ai", "architect ai", "director ai", "lead ai", "analyst ai", "responsible ai", "conversational ai", "agentic", "agentic ai", "generative ai", "genai", "gen ai", "llm", "llms", "prompt engineer", "prompt engineering", "artificial intelligence", "automation specialist", "automation consultant"] },
  cybersecurity: { search: "cyber security", titles: ["cybersecurity", "cyber security", "information security", "it security", "infosec", "security engineer", "security analyst", "security architect", "security operations", "security consultant", "soc analyst", "application security", "appsec", "product security", "cloud security", "network security", "data security", "devsecops", "penetration tester", "penetration testing", "pentester", "ethical hacker", "threat intelligence", "threat detection", "threat hunter", "threat analyst", "incident response", "vulnerability management", "vulnerability analyst", "digital forensics", "iso 27001", "ciso"] },
  identity: { search: "identity and access management", titles: ["identity and access", "identity access", "access management", "identity management", "identity governance", "identity security", "identity engineer", "identity architect", "identity analyst", "identity consultant", "identity administrator", "identity specialist", "iam", "iga", "ciam", "privileged access", "cyberark", "sailpoint", "saviynt", "okta", "ping identity", "active directory", "entra", "entra id"] },
  cloud: { search: "DevOps engineer", titles: ["devops", "site reliability", "sre", "cloud engineer", "cloud engineering", "cloud architect", "cloud developer", "cloud administrator", "cloud consultant", "cloud operations", "cloud infrastructure", "cloud platform", "platform engineer", "platform engineering", "infrastructure engineer", "infrastructure architect", "kubernetes", "openshift", "linux", "aws", "azure", "gcp", "google cloud", "release engineer", "systems administrator", "system administrator", "observability"] },
  development: { search: "software developer", titles: ["software engineer", "software engineering", "software developer", "software development", "web developer", "application developer", "frontend", "front end", "backend", "back end", "full stack", "fullstack", "react", "reactjs", "javascript", "typescript", "node js", "nodejs", "java developer", "python developer", "net developer", "php developer", "mobile developer", "android developer", "ios developer", "programmer"] },
  privacy: { search: "privacy compliance", titles: ["privacy", "data protection", "compliance analyst", "compliance officer", "compliance manager", "compliance specialist", "compliance consultant", "compliance associate", "regulatory compliance", "grc", "it audit", "it auditor", "it risk", "ai governance"] },
  marketing: { search: "digital marketing", titles: ["digital marketing", "seo", "sem", "ppc", "paid media", "paid search", "paid social", "social media", "content marketing", "performance marketing", "email marketing", "growth marketing", "product marketing", "online marketing", "marketing manager", "marketing specialist", "marketing executive", "marketing analyst", "marketing associate", "marketing coordinator", "marketing automation", "marketing analytics", "marketing assistant", "marketing lead", "content strategist"], sells: true },
  hr: { search: "human resources", titles: ["hr", "human resources", "human resource", "hrbp", "people operations", "people partner", "talent acquisition", "recruiter", "recruitment", "recruiting"], sells: true },
  finance: { search: "financial analyst", titles: ["financial analyst", "finance analyst", "finance manager", "finance executive", "finance associate", "finance officer", "finance business partner", "fp and a", "accountant", "accounting", "accounts payable", "accounts receivable", "accounts executive", "bookkeeper", "investment analyst", "equity research", "portfolio analyst", "credit analyst", "valuation", "valuations", "treasury", "financial reporting", "financial controller", "financial advisor", "financial planner", "wealth"] },
  sales: { search: "sales executive", titles: ["sales executive", "sales manager", "sales representative", "sales associate", "sales consultant", "sales specialist", "sales development", "sales engineer", "inside sales", "field sales", "account executive", "account manager", "business development"], sells: true },
  data: { search: "data analyst", titles: ["data analyst", "data analysis", "data analytics", "data scientist", "data science", "data engineer", "data engineering", "data architect", "data visualization", "analytics engineer", "analytics analyst", "reporting analyst", "insights analyst", "business intelligence", "bi analyst", "bi developer", "bi engineer", "power bi", "tableau", "sql developer", "etl developer", "machine learning", "deep learning", "ml engineer", "mlops", "statistician"] },
  support: { search: "customer support", titles: ["customer support", "customer service", "customer success", "customer care", "customer experience", "help desk", "helpdesk", "service desk", "technical support", "it support", "support specialist", "support engineer"], sells: true },
  quantum: { search: "quantum computing", titles: ["quantum", "qiskit"] },
  management: { search: "project manager", titles: ["project manager", "project management", "project lead", "project coordinator", "project planner", "program manager", "program management", "programme manager", "product manager", "product management", "product owner", "scrum master", "agile coach", "delivery manager", "pmo", "business analyst", "team leader", "people manager", "change manager", "change management", "chief of staff"] },
  communication: { search: "communications specialist", titles: ["communications specialist", "communications manager", "communications officer", "communications coordinator", "communications associate", "communications executive", "corporate communications", "internal communications", "technical writer", "content writer", "proposal writer", "bid writer", "copywriter", "public relations"] },
  sap: { search: "SAP consultant", titles: ["sap", "s 4hana", "s4hana", "abap"] },
  design: { search: "UX designer", titles: ["ux", "ui ux", "ux ui", "ui designer", "ui design", "user experience", "user researcher", "product designer", "product design", "interaction designer", "interaction design", "visual designer", "web designer", "service designer", "design systems", "accessibility specialist"] },
  operations: { search: "business operations", titles: ["business operations", "operations manager", "operations analyst", "operations executive", "operations associate", "operations coordinator", "operations specialist", "process improvement", "continuous improvement", "lean six sigma", "process analyst", "business process"] },
};
const SELLS = ["sales", "presales", "pre sales", "account executive", "account manager", "business development", "recruiter", "recruitment", "talent acquisition"];
/** Working for such a team in another trade: its lawyer, its publicist, its product's marketer. */
const BESIDE = ["marketing", "public relations", "counsel", "lawyer"];
const BESIDE_FITS = new Set<InterestId>(["marketing", "communication", "privacy"]);
/** Titles that hold a field's words and mean other work. */
const OTHER = ["cv rewrite", "resume writing", "social security", "food security", "security guard", "security officer", "soil", "account based"];

const plain = (s: string) => ` ${s.toLowerCase().replace(/&/g, " and ").replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;
const holds = (text: string, list: readonly string[]) => list.some((w) => text.includes(` ${w} `));

export const topicJobSearch = (t: InterestId) => FIELDS[t].search;

/** The subjects a job's title is about; none for most titles. */
export function topicsOfTitle(title: string): InterestId[] {
  // "$20/hr" is pay, not human resources.
  const t = plain(title.replace(/\d\s*\/?\s*hr\b/gi, " "));
  if (holds(t, OTHER)) return [];
  // "SAP SD (sales and distribution) consultant" is SAP work, so SAP keeps such titles.
  const sells = holds(t, SELLS);
  const beside = holds(t, BESIDE);
  return (Object.keys(FIELDS) as InterestId[]).filter((id) => (!beside || BESIDE_FITS.has(id)) && (!sells || FIELDS[id].sells || id === "sap") && holds(t, FIELDS[id].titles));
}

/** A job as the rows show it: enough for one card, the same for everyone. */
export interface RelatedJob {
  id: string;
  title: string;
  company: string;
  place: string;
  country?: string;
  remote?: true;
}
export type RelatedJobs = Partial<Record<InterestId, RelatedJob[]>>;

interface Listed {
  title: string;
  country?: string;
  postedAt: string;
}
/**
 * Each subject's jobs out of everything listed, `max` at most: the newest of every country before any country's next, so
 * a subject with hundreds of jobs in one country still has some for a member in another.
 */
export function pickByTopic<T extends Listed>(all: readonly T[], max: number): Map<InterestId, T[]> {
  const by = new Map<InterestId, Map<string, T[]>>();
  for (const j of [...all].sort((a, b) => b.postedAt.localeCompare(a.postedAt)))
    for (const t of topicsOfTitle(j.title)) {
      const countries = by.get(t) ?? new Map<string, T[]>();
      by.set(t, countries.set(j.country ?? "", [...(countries.get(j.country ?? "") ?? []), j]));
    }
  return new Map(
    [...by].map(([t, countries]) => {
      const ranked = [...countries.values()].flatMap((list) => list.map((j, nth) => ({ j, nth })));
      return [t, ranked.sort((a, b) => a.nth - b.nth || b.j.postedAt.localeCompare(a.j.postedAt)).slice(0, max).map((x) => x.j)] as const;
    }),
  );
}

/** A heading's subject: the interest most of its courses put first. */
export function topicOfCourses(courses: readonly Pick<Course, "interests">[]): InterestId | undefined {
  const n = new Map<InterestId, number>();
  for (const c of courses) if (c.interests[0]) n.set(c.interests[0], (n.get(c.interests[0]) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1])[0]?.[0];
}

/**
 * Where the rows go in a list, by the index of the entry each comes after (owner, 2026-12-29: "after every 2, 3, 4, you
 * can put one … don't make it look too cluttered … few and far in between"). The gaps differ, so it doesn't look
 * mechanical, and depend only on the list, so nothing moves while someone scrolls or comes back. A subject shows once on
 * a page: `used` is shared by the page's lists and added to.
 */
export function placeRows(entries: readonly (readonly InterestId[])[], o: { /** Whether there is something to show for a subject. */ has: (t: InterestId) => boolean; /** Entries before each row; the last gap repeats. */ gaps: readonly number[]; max: number; used?: Set<InterestId>; /** The row is about the entry it follows, not one just above. */ own?: boolean }): Map<number, InterestId> {
  const used = o.used ?? new Set<InterestId>();
  // A page whose only list is short still gets one, after its last entry.
  const short = !used.size && entries.length < o.gaps[0];
  const rows = new Map<number, InterestId>();
  let last = -1;
  for (let i = 0; i < entries.length && rows.size < o.max; i++) {
    const gap = short ? entries.length : (o.gaps[rows.size] ?? o.gaps[o.gaps.length - 1]);
    if (i - last < gap) continue;
    const near = o.own ? [entries[i]] : entries.slice(last + 1, i + 1).reverse();
    const topic = near.flat().find((t) => !used.has(t) && o.has(t));
    if (!topic) continue;
    rows.set(i, topic);
    used.add(topic);
    last = i;
  }
  return rows;
}
