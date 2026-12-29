import type { Metadata } from "next";
import Link from "next/link";
import { MarketingPage } from "@/components/landing/MarketingPage";
import { ADULT_AGE, MINIMUM_AGE, PRIVACY_NOTICE_VERSION, RETENTION, SUB_PROCESSORS, grievanceContact } from "@/content/privacy";
import { brandMetadata } from "@/server/platform/brandMetadata";

const META: Metadata = { title: "Privacy notice", description: "What WonderWorks stores, why, who processes it, how long it's kept, and your rights under the GDPR and India's DPDP Act." };
export const generateMetadata = () => brandMetadata(META);

function Table({ head, rows }: { head: string[]; rows: string[][] }) {
  return (
    <div className="overflow-x-auto rounded-[12px] border border-line">
      <table className="w-full min-w-[520px] text-left text-[13.5px]">
        <thead className="bg-surface-2 text-ink">
          <tr>
            {head.map((h) => (
              <th key={h} className="px-3 py-2 font-semibold">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((c, j) => (
                <td key={j} className="px-3 py-2 align-top">
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function PrivacyPage() {
  const contact = grievanceContact();
  return (
    <MarketingPage
      eyebrow="Legal"
      title="Privacy notice"
      intro="What WonderWorks collects, why, who else processes it, how long it is kept, and how to exercise your rights under the EU/UK GDPR and India's Digital Personal Data Protection Act, 2023. It describes how the product actually works today."
      updated={`29 December 2026 · version ${PRIVACY_NOTICE_VERSION}`}
      sections={[
        {
          id: "who",
          title: "Who is responsible",
          body: (
            <p>
              WonderWorks decides why and how your personal data is processed, so it is the <em>controller</em> under the GDPR and the <em>Data Fiduciary</em> under the DPDP Act. The services listed under &ldquo;Who else processes it&rdquo; act on our instructions as processors.
            </p>
          ),
        },
        {
          id: "what-we-store",
          title: "What we store",
          body: (
            <ul>
              <li>Account: your email, name and a hashed password (or your Google identity), held by our authentication provider.</li>
              <li>Career Profile: goals, skills, locations, pay expectations, work history, education and the contact details you choose to put on your résumé.</li>
              <li>Your Network profile. Every member is on the Network from the start, and other signed-in members can find you and see your name, photo, headline, city and skills. Your work history, education and About are added only when you save your network profile, and your email and phone are never shown. If you&apos;re under {ADULT_AGE}, you aren&apos;t suggested or searchable until you choose to be. Under Network, My profile you can hide parts, choose who can find you, or leave.</li>
              <li>Résumé files, if you upload your own: the PDF or Word file itself, encrypted (AES-256-GCM) before storage and bound to your account, with its name, size and upload date. It&apos;s attached to an application only when you choose it, and deleted when you delete it or your account. A résumé you import only to fill in your Career Profile is read once and not kept.</li>
              <li>Activity: saved and dismissed jobs, drafted applications, submission records, follow-ups, interviews, search history and settings. In Skill Up: the lessons you open and finish, the time you spend on them, your test results, the links you share and those you open. Whoever sent you a link sees only how many people opened it, never who.</li>
              <li>Provider keys: if you bring your own AI key it is encrypted (AES-256-GCM) before storage and decrypted only on the server, for the request that uses it.</li>
              <li>Billing, if you pay for a plan or a course: your subscription status, the courses you bought, any refund you ask for, and a ledger of payment events (amounts, currency, dates, provider reference ids). Card, UPI and bank details are entered on the payment provider&apos;s own page and never reach us.</li>
              <li>When you create an account, we save what kind of place you came from (such as a search engine, a social network or one of our own links), the name of that link and the first page you opened. We use this only to see which of our posts and pages help people find us. Until you join, it stays in your browser tab. We don&apos;t use a cookie for it, we don&apos;t save your IP address with it, and it is deleted with your account.</li>
              <li>If you search without an account: we count the words and places searched each day, not who searched. We don&apos;t save your IP address, a cookie or anything about your device with them, and we leave out anything that looks like an email or a phone number. For Therapists we count only that a search was made. What you searched stays in your browser tab until you close it.</li>
              <li>Records of this notice being accepted, and of any export or erasure you request.</li>
              <li>If our team suspends your account: when, why, and the name you went by.</li>
              <li>Contact messages: name, email, topic and message when you write to us.</li>
            </ul>
          ),
        },
        {
          id: "browser-helper",
          title: "The browser helper",
          body: (
            <>
              <p>WonderWorks helper is an optional browser extension that fills application and other forms with your own details and shows how well a job fits you. It does nothing until you agree, on its own page, to what it uses:</p>
              <ul>
                <li>Your details from WonderWorks (name, contact details, work history, education, résumé, saved answers), which it puts into the form in front of you. Answers about ethnicity, disability, work permission, declarations or ID numbers are used only if you turned that group on.</li>
                <li>The address of the page with the form, and the form&apos;s questions and choices, sent to WonderWorks to work out what to fill. With &ldquo;Allow on every site&rdquo; on, it looks for such forms on your own device and sends nothing about any other page.</li>
                <li>What you type into a question it left for you: saved for next time in an application you started in WonderWorks; on any other form, only if you press Save.</li>
                <li>The text of a job page while the helper is open beside it, sent to WonderWorks to be scored, and kept only if you press Save.</li>
                <li>In an application you started in WonderWorks: that the form was sent, and the employer&apos;s confirmation text and number.</li>
                <li>On your device: a sign-in token that lasts 30 minutes, and your agreement.</li>
              </ul>
              <p>It never reads passwords, one-time codes or card details. What you put in a form goes to the site that form belongs to. Otherwise this data is shared only with the services listed under &ldquo;Who else processes it&rdquo;. Disconnect in the helper, or removing it from your browser, stops all of this.</p>
              <p>The use of information received from the helper adheres to the Chrome Web Store User Data Policy, including the Limited Use requirements: it is used only to provide and improve what the helper does, never sold, never used for advertising or to decide on credit, and never read by our team unless you ask us to, for security, or where the law requires it. The same limits apply when you use the helper in Microsoft Edge or any other browser.</p>
            </>
          ),
        },
        {
          id: "why",
          title: "Why, and on what basis",
          body: (
            <>
              <ul>
                <li>Finding, scoring and preparing jobs and applications you ask for — performing our contract with you (GDPR Art. 6(1)(b)); data you provide for that purpose (DPDP s.6 consent and s.7(a) voluntarily provided data).</li>
                <li>Drafting with AI, only when you run a drafting feature — the same basis; only the details that draft needs are sent, to the provider you chose.</li>
                <li>Reading a résumé with AI, only when you press &ldquo;Read with AI&rdquo; while filling in your Career Profile — the same basis; that résumé&apos;s text is sent to the provider you chose, and only entries actually written in it are shown to you, each for you to accept or not.</li>
                <li>Taking payments and keeping financial records — contract, and legal obligation for tax and accounting records (GDPR Art. 6(1)(c)).</li>
                <li>Security, fraud prevention and the audit trail of what Wonder did on your behalf — legitimate interests (GDPR Art. 6(1)(f)).</li>
                <li>Keeping out people our team suspended for misuse, including after they delete the account — legitimate interests (GDPR Art. 6(1)(f)). You can object by writing to us.</li>
                <li>Showing your basic Network profile to other members, so people can find and connect with each other — legitimate interests (GDPR Art. 6(1)(f)). You can leave the Network at any time.</li>
                <li>Seeing which of our posts and pages help people find us, from where new members came from — legitimate interests (GDPR Art. 6(1)(f)). Our team sees totals, never who.</li>
                <li>Running WonderWorks: our team can see a private list of members with your name, email, company, account details and counts of what you use, never what you write &mdash; legitimate interests (GDPR Art. 6(1)(f)).</li>
                <li>Seeing which Skill Up courses work and which need improving — legitimate interests (GDPR Art. 6(1)(f)). Our team sees totals, never who did what.</li>
                <li>Notifications on a device — only after you turn them on, and you can turn them off at any time.</li>
              </ul>
              <p>There is no advertising, no tracking across other sites, no profiling for anyone else and no sale of data. Automated scoring of jobs is shown to you with its reasons; it never makes a decision about you that has legal or similarly significant effect.</p>
            </>
          ),
        },
        {
          id: "third-parties",
          title: "Who else processes it",
          body: <Table head={["Service", "Purpose", "Data involved"]} rows={SUB_PROCESSORS.map((s) => [s.name, s.purpose, s.data])} />,
        },
        {
          id: "transfers",
          title: "Transfers outside India and the EU",
          body: <p>Some of these services process data outside India and the EU/UK — for example AI and payment providers in the United States. Data goes only to the services listed above, under their data processing terms, and only what each one needs. The DPDP Act allows such transfers except to countries the Government of India restricts; we will stop any transfer that becomes restricted.</p>,
        },
        {
          id: "retention",
          title: "How long we keep it",
          body: (
            <>
              <Table head={["Data", "Kept for", "Basis"]} rows={RETENTION.map((r) => [r.data, r.period, r.basis])} />
              <p>Expired contact messages are deleted by a daily job. Deleting your account removes everything except what is listed above as kept longer: the records the law requires, and, for an account deleted while suspended, a one-way code of its email.</p>
            </>
          ),
        },
        {
          id: "your-rights",
          title: "Your rights, and how to use them",
          body: (
            <>
              <ul>
                <li>
                  <strong>Access and portability</strong> — Profile → Your data → <em>Download my data</em> gives you everything stored for your account as one JSON file, straight away.
                </li>
                <li>
                  <strong>Correction</strong> — edit your Career Profile, applications and settings at any time. For anything you can&apos;t edit yourself (such as your sign-in email), contact us.
                </li>
                <li>
                  <strong>Erasure</strong> — Profile → Your data → <em>Delete account</em> deletes your account and data immediately, keeping only the records listed above.
                </li>
                <li>
                  <strong>Withdrawing consent, objecting or restricting processing</strong> — turn off the feature (notifications, AI drafting, a saved key), or delete your account. Withdrawal doesn&apos;t affect processing that already happened.
                </li>
                <li>
                  <strong>Nominating someone</strong> (DPDP s.14) to exercise these rights if you die or become unable to — tell us who through the contact below.
                </li>
                <li>
                  <strong>Complaints</strong> — contact our grievance officer first; we answer within 30 days. You can also complain to your data protection authority in the EU/UK, or, once our grievance process is exhausted, to the Data Protection Board of India.
                </li>
              </ul>
            </>
          ),
        },
        {
          id: "grievance",
          title: "Grievance officer and privacy contact",
          body: contact.email ? (
            <p>
              {contact.name ? `${contact.name} — ` : ""}
              <a href={`mailto:${contact.email}`} className="font-medium text-brand-600 underline">
                {contact.email}
              </a>
              . You can also use the <Link href="/contact" className="font-medium text-brand-600 underline">contact form</Link> with the topic &ldquo;Privacy request&rdquo;.
            </p>
          ) : (
            <p>
              Use the <Link href="/contact" className="font-medium text-brand-600 underline">contact form</Link> and choose the topic &ldquo;Privacy request&rdquo;. Requests are stored and answered within 30 days.
            </p>
          ),
        },
        {
          id: "children",
          title: "Children",
          body: <p>WonderWorks is for people aged {MINIMUM_AGE} and over, so students can look for part-time work, internships and scholarships. Signed-in users confirm their age when they accept this notice; anyone under {ADULT_AGE} confirms that a parent or guardian agrees to them using WonderWorks, and that confirmation is recorded. WonderWorks shows no advertising and doesn&apos;t profile anyone for advertising. If you believe someone under {MINIMUM_AGE}, or under {ADULT_AGE} without a parent or guardian&apos;s agreement, has an account, contact us and we will delete it.</p>,
        },
        {
          id: "security",
          title: "Security and breaches",
          body: (
            <p>
              How we protect data is described on the <Link href="/security" className="font-medium text-brand-600 underline">security page</Link>. If a personal-data breach happens, we will tell the affected people without undue delay, notify the Data Protection Board of India, and notify the competent EU/UK supervisory authority within 72 hours where the GDPR requires it — saying what happened, what data was involved and what we are doing about it.
            </p>
          ),
        },
        {
          id: "changes",
          title: "Changes to this notice",
          body: <p>Each version has a number (above). You agree to it once, when you first sign in, and that is recorded. When we change it materially, we tell you in the app what changed. We ask you to agree again only when a change needs your consent.</p>,
        },
      ]}
    />
  );
}
