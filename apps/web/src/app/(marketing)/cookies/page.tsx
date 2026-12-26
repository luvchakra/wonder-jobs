import type { Metadata } from "next";
import { MarketingPage } from "@/components/landing/MarketingPage";
import { brandMetadata } from "@/server/platform/brandMetadata";

const META: Metadata = { title: "Cookies", description: "The cookies WonderWorks sets and what each one is for." };
export const generateMetadata = () => brandMetadata(META);

export default function CookiesPage() {
  return (
    <MarketingPage
      eyebrow="Legal"
      title="Cookies"
      intro="WonderWorks uses a handful of first-party cookies to keep you signed in. They are all strictly necessary, so there is no consent banner: there are no analytics, advertising or cross-site tracking cookies."
      updated="December 2026"
      sections={[
        {
          id: "list",
          title: "Cookies we set",
          body: (
            <ul>
              <li>
                <strong>wj-auth</strong> (and numbered chunks): your sign-in session tokens. Readable by the app&apos;s own scripts (the sign-in library needs that), sent only over HTTPS, never to other sites (SameSite=Lax). Cleared when you sign out; otherwise it expires after 400 days. A Content Security Policy limits where the page can load scripts from and send data to.
              </li>
              <li>
                <strong>wj_user</strong>: which account this browser last used, so the app can load the right data before the server responds.
              </li>
              <li>
                <strong>wj-auth-code-verifier</strong>: a one-time value used while you sign in with Google, removed when sign-in completes.
              </li>
              <li>
                <strong>wj_uid</strong>: only on deployments running without sign-in (local development) — an HTTP-only random id that keeps that browser&apos;s data together.
              </li>
            </ul>
          ),
        },
        { id: "storage", title: "Browser storage", body: <p>The app also caches your own data in your browser&apos;s local storage so pages open instantly. It is namespaced per account and cleared on sign-out. Before you join, your browser tab also remembers what kind of place you came from and the first page you opened (see the privacy notice). That goes when you close the tab.</p> },
        { id: "youtube", title: "Videos from YouTube", body: <p>Some course pages can play a lesson from YouTube. Nothing is loaded from YouTube until you press play. After that YouTube, run by Google, receives your internet address and may store information in your browser under its own policy. We use its privacy-enhanced player.</p> },
        { id: "control", title: "Your choices", body: <p>Blocking these cookies means you can&apos;t stay signed in, but the public pages still work. You can clear them any time from your browser settings.</p> },
      ]}
    />
  );
}
