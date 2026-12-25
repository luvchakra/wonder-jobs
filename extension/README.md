# WonderWorks helper (Chrome extension)

The browser half of **Apply with Wonder** (JobsApply). It fills an employer's
application form with what the candidate approved in WonderWorks, stops for
questions only the candidate should answer, and presses a page's own Next button.
It presses the employer's final Submit only when the candidate turned on "Submit
applications" (account default, or "Submit for me" on one application — WJ-249),
once every required field on the page is filled; otherwise the candidate submits.
It never submits a form programmatically or sends a key press; the only presses are
those two guarded `.click()` calls, which
`apps/web/src/server/jobsApply/extension.test.ts` holds it to.

## Apply with Wonder (session mode)

1. The candidate starts Apply with Wonder on a job. The web page asks the
   bridge to pair with the session id only; the bridge fetches a
   **session-scoped** token (`POST /api/jobs-apply/sessions/:id/token`, cookie
   auth) and hands it to the service worker. The token binds tenant + session +
   a nonce, lasts 30 minutes, and is revoked the moment the candidate presses
   Stop or Cancel (the nonce rotates).
2. On the employer's page the content script reads the form's **structure** —
   labels, types, options, whether a field has something in it. It never reads
   a password, one-time-code or payment field; it only notices that one exists
   (sign-in, verification, payment → pause/stop).
3. WonderWorks classifies and maps the fields (`domain/jobs-apply`), and returns
   values only for fields the helper may fill: safe fields matched with high
   confidence to the candidate's own profile, the selected résumé, and answers
   the candidate approved. Sensitive and legal questions are never filled.
4. The helper fills on detection where the candidate's "Fill forms" setting
   resolves to run (Automatic, the default since 0.4.0, at any level but
   "Help me"), else when they click **Fill N fields**; it highlights what needs
   them and reports results. An unexpected domain pauses; Stop stops.
5. When the candidate presses the employer's submit button and a confirmation
   page appears, the helper reports it as evidence. Only the candidate's "Yes,
   application submitted" in WonderWorks marks it submitted.

Only the service worker holds tokens, and it only calls
`/api/jobs-apply/extension/{session,inspect,fill-plan,events,file}`.

## Without a session

On a form with no application behind it, the helper asks the service worker for
the candidate's "Fill forms" setting (`fillMode`, from `/api/extension/profile`,
kept five minutes) before anything about the page is sent:

- **run** (Automatic, the default): it fills at once, and again when the form
  shows a new step (at most six times a page). The request is marked
  `?auto=1`, and WonderWorks answers it only if `resolveCapability` still says
  run (`server/jobsApply/quickFill.ts`).
- **ask**: the "Fill with WonderWorks" button, as before.
- **skip** (Off): the button stays on the built-in boards (pressing it says
  where to turn filling on); other sites show nothing.

In this mode the helper presses nothing: no Next, no Submit.

## Forms on every site

Off until the candidate presses **Allow on every site** in the side panel,
which requests the optional `https://*/*` permission (Chrome's own prompt;
**Turn off for every site** gives it back). While granted, the service worker
registers `content/autofill.js` for every https page (top frame only, never
WonderWorks' own pages). There the script stays out of the way unless the page
has a form asking for a person's own details: at least three typed fields, two
of them asking for something like a name, email, phone, address or résumé;
never a search box, and never a sign-in or sign-up page. That is decided on the
page from the fields' own words. Only then are the form's labels sent, and it
is filled by the same setting as above.

## What it fills, and what it deliberately doesn't

| Field | Where it comes from |
| --- | --- |
| First / last / full name | Career Profile `name` |
| Email | Career Profile email, else the WonderWorks account's own email address |
| Phone, LinkedIn | Career Profile contact details, when present |
| Resume (file upload) | The prepared resume for *that posting*, generated as a real `.docx` |
| Cover letter (textarea or file) | The prepared cover letter for that posting |

Anything the Career Profile doesn't hold is **not** filled; the panel lists it
rather than guessing, the same rule as the rest of the product.

If the page isn't a posting WonderWorks has an application for, only the base
profile is filled and the panel says why.

## Supported sites

Runs automatically on **Greenhouse**, **Lever**, **Ashby** and **Workday**
(`*.myworkdayjobs.com`). On an employer's own careers site that's part of an
Apply with Wonder session, the popup offers **Allow on this site**, which
requests that one origin from the optional `https://*/*` permission. Every
site at once is only ever the candidate's own choice (above).

## How it connects (no password, no key to paste)

1. A content script on WonderWorks' own pages calls `GET /api/extension/token`
   with the normal session cookie.
2. That returns a short-lived bearer token (30 minutes) for this account, which the
   service worker stores. It reads the profile and application materials, scores and
   saves the job in the side panel, and keeps answers the candidate chose to save.
3. On an employer's site the content script asks the service worker for data;
   only the worker ever holds the token, and only it talks to WonderWorks.

The token grants read access to the two autofill endpoints and nothing else,
isn't stored server-side, and stops working when it ages out. Signing in to
WonderWorks again mints a new one automatically.

## Install (unpacked)

Until it is on the Chrome Web Store, install it directly:

1. Download and unzip the extension (or clone this repo and use `extension/`).
2. Open `chrome://extensions`.
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and pick the `extension/` folder.
5. On the page the helper opens, choose **Agree and turn on**.
6. Open WonderWorks and sign in; the extension connects itself.

`http://localhost:3000/*` is in `host_permissions` so the extension works
against a local WonderWorks during development. `pack-extension.mjs --store` leaves it
out of the store package.

## Files

| File | Role |
| --- | --- |
| `manifest.json` | MV3 manifest: permissions and which scripts run where |
| `background.js` | Service worker — holds the token, the only thing that calls WonderWorks |
| `welcome/*` | What the helper uses and the agreement to it; nothing else works before that |
| `content/wonderjobs-bridge.js` | Runs on WonderWorks; mints the token |
| `content/autofill.js` | Runs on employers' sites; finds fields, fills them, shows the panel |
| `content/read-job.js` | Read-only: the job on the tab the side panel reads (schema.org JobPosting, LinkedIn, Naukri, else the page's main text) |
| `popup/*` | The side panel (and the popup on Chrome without one): the job on this tab — score, Save, status — connection, and "fill this tab" |

## Repacking after a change

```bash
npm run pack:extension   # from the repo root
```

That rewrites `apps/web/public/wonderjobs-extension.zip`, which is what the
site's `/extension` page serves.
