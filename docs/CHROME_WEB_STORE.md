# Chrome Web Store: the browser helper

Checked against the store's program policies, listing, privacy and trader pages on 2026-12-25 (developer.chrome.com/docs/webstore).

`node scripts/pack-extension.mjs --store` writes the store package, `dist/wonderworks-helper-<version>.zip`: the direct download's
files without the localhost entries and the README. `.github/workflows/extension-publish.yml` packs it and, once the secrets below exist, can
upload and submit an update (*publish* is off unless ticked).

## What the store requires, and where it is met

| Rule | Where |
|---|---|
| Say what is collected and get agreement inside the product, before any of it | `extension/welcome/`; one gate in `background.js` (`BEFORE_AGREEING`). Raise `AGREEMENT_VERSION` when what the helper uses changes |
| A privacy policy that matches the helper, with a Limited Use statement | `/privacy#browser-helper` |
| Narrowest permissions, no unused ones | Manifest; `extension.test.ts` holds the list |
| No remote code, no obfuscation | All scripts ship in the package as written; the server returns data only |
| One narrow purpose | The single-purpose text below |
| No new data without a new agreement | 0.5.2 (the one to upload) also reads the name and colour the site uses, which say nothing about anyone; it follows a job board by tab number, kept on the device only while the browser is open; the answers below stay true |
| Working links | `works.wonderapps.biz` only; `jobs.wonderapps.biz` no longer answers |

## One-time setup (owner)

1. **Account:** https://chrome.google.com/webstore/devconsole, one-time US$5, 2-Step Verification on. Publisher name **Wonder Apps**,
   contact email **connect@wonderapps.biz**. The account's own email can't be changed later. A trader's legal name, address and phone
   number are shown on the listing; the trader or non-trader declaration is the owner's to make.
2. **First upload:** the API can't create an item, so *Add new item* → the package → the texts below → *Submit for review*.
3. **Automatic updates:** in Google Cloud enable the *Chrome Web Store API*, create an OAuth client and a refresh token
   (https://developer.chrome.com/docs/webstore/using-api), and add the repository secrets `CWS_PUBLISHER_ID`, `CWS_EXTENSION_ID`,
   `CWS_CLIENT_ID`, `CWS_CLIENT_SECRET`, `CWS_REFRESH_TOKEN`. The workflow uses API v2; new publishers can't call v1.
4. **Point the site at it:** once live, set `NEXT_PUBLIC_EXTENSION_STORE_URL` in Vercel to the listing URL and redeploy.

## Each release

Bump `extension/manifest.json` and `apps/web/src/content/extensionRelease.ts` (a test holds them together), run
`node scripts/pack-extension.mjs`, merge, then run *Publish browser helper* with *publish* ticked. When what the helper uses changes, update the
welcome page, the privacy notice and the answers below together.

## Store listing

- **Name** and **summary:** from the manifest (WonderWorks helper).
- **Category:** Workflow & Planning. **Language:** English.
- **Homepage URL:** https://works.wonderapps.biz/extension
- **Support URL:** https://works.wonderapps.biz/contact
- **Mature content:** no.
- **Description:**

```
WonderWorks helper fills job application forms with your own details and shows how well a job fits you, right beside the page.

You need a free WonderWorks account (https://works.wonderapps.biz).

WHAT IT DOES
• Fills your contact details, work history and education from your WonderWorks profile
• Attaches the résumé you chose, and adds the cover letter you prepared for that job
• Reuses answers you saved, such as notice period
• Marks the questions it left for you, and can remember your answer for next time
• Scores the job you are viewing against your profile, and saves it to your list when you press Save

YOU STAY IN CONTROL
• It does nothing until you read what it uses and agree
• Anything it can't match is left blank. It never makes up an answer
• Questions about ethnicity, disability, work permission, declarations and ID numbers are left to you, unless you turn that group on in WonderWorks
• It can fill a form by itself or ask you first. You choose
• In an application you start in WonderWorks, it can press the form's own Next button. It presses the final Submit only for an application where you turned that on

WHERE IT WORKS
On Greenhouse, Lever, Ashby and Workday application pages. On any other site, only when you press Fill, allow that site, or allow every site.

WHAT IT USES
Your WonderWorks details, the address and questions of the form being filled, what you type into questions it left for you, and the text of a job page while the helper is open beside it. It never reads passwords, one-time codes or card details. Your data is never sold or used for advertising.

PRICE
Installing it is free, and nothing is sold inside it. Starting an application from WonderWorks is part of its Pro and Max plans, which are free for everyone until 31 March 2027.
```

- **Pictures:** screenshots 1280×800, small tile 440×280, marquee 1400×560. The person, employer and job in them are made up.

## Privacy practices tab

**Single purpose**

> Help a person apply for jobs: fill application and registration forms with their own WonderWorks details, and show how well the job they are viewing fits them so they can save it.

**Permission justifications**

| Permission | Answer |
|---|---|
| `storage` | Keeps the person's agreement, a sign-in token that lasts 30 minutes, and the applications they have in progress, on their own device. |
| `scripting` | Runs the packaged form filler and job reader on a page the person opened the helper on or allowed. No remote code. |
| `activeTab` | When the person clicks the helper's icon, reads the job on that tab to score it, and fills the form there when they press Fill. |
| `sidePanel` | Opens the helper beside the page, so the job and its score can be read together. |
| Host permissions | works.wonderapps.biz is the person's own WonderWorks account, where their details come from. greenhouse.io, jobs.lever.co, jobs.ashbyhq.com and myworkdayjobs.com are application systems whose forms the helper fills. The optional access to other https sites is off at install. It is requested only when the person presses a button: for one employer's site, for LinkedIn and Naukri job pages, or for every site. With every site allowed, pages are checked on the device, and only a form that asks for a person's own details is sent to WonderWorks to be filled. |

**Remote code:** No, I am not using remote code.

**Data usage, tick:**

| Category | Tick | Why |
|---|---|---|
| Personally identifiable information | Yes | Name, contact details, work history and, if turned on, ID numbers, put into forms |
| Health information | Yes | Only a saved answer to a form's disability question, if the person turned that group on |
| Financial and payment information | No | Payment fields are never read or filled |
| Authentication information | Yes | A 30-minute token for the person's own WonderWorks account; passwords and codes are never read |
| Personal communications | No | |
| Location | No | No GPS, IP or region is collected; a typed city is part of the contact details |
| Web history | Yes | The addresses of application and job pages the helper is used on, nothing else |
| User activity | Yes | In an application started in WonderWorks: that Next or Submit was pressed, and answers typed into questions left for the person |
| Website content | Yes | A form's questions and choices, a job page's text, an employer's confirmation message |

**Certify, tick all three:** not sold or transferred to third parties outside the approved uses; not used for purposes unrelated to the single purpose;
not used to determine creditworthiness or for lending.

**Privacy policy URL:** https://works.wonderapps.biz/privacy#browser-helper

In January 2027 the form gains *Other user data*. Nothing above needs it.

## Test instructions tab (optional; for the reviewer)

```
1. Install. A page opens saying what the helper uses. Choose "Agree and turn on".
2. Create a free account at https://works.wonderapps.biz (no card needed) and add a name, phone number and a few skills to the Career Profile.
3. Open any application form on Greenhouse or Lever. The helper fills the matching fields and lists what it left. It does not submit.
4. On any job page, click the helper's icon. The side panel shows how well the job fits and offers Save.
5. "Disconnect" in the side panel turns everything off until you agree again.
```
