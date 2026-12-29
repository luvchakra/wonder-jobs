# Microsoft Edge Add-ons: the browser helper

Checked against Microsoft's registration, publishing and policy pages on 2026-12-28
(learn.microsoft.com/microsoft-edge/extensions). Registration is free.

`node scripts/pack-extension.mjs --edge` writes `dist/wonderworks-helper-edge-<version>.zip`: the Chrome Web Store package with
"Chrome" written as "Microsoft Edge" in its words. The code is otherwise the same, so one version number covers both.

Everything in `docs/CHROME_WEB_STORE.md` applies here too (listing text, permission reasons, privacy answers, pictures). Only the
differences are below.

## What Edge asks that Chrome doesn't

| Rule | How it's met |
|---|---|
| 1.1.2: the listing and the extension must not name another browser | `--edge`; no text or picture in the listing names one |
| 1.1.4: at most seven search terms (30 characters each, 21 words in all) | Search terms below |
| 1.3: every step needed to test it, and a reason when no test account is given | Notes for certification below |
| 1.5.2: a privacy policy that fits the Edge version | `/privacy#browser-helper` says the same limits apply in Microsoft Edge |
| A square logo, at least 128 × 128 (300 × 300 advised) | `logo-300.png` |

## Account

Partner Center, with a personal Microsoft account (not a work one). The country and the account type can't be changed later.
Microsoft's agreement says an extension offered in relation to a business must use a Company account, which needs business
documents or a D-U-N-S number. For an Individual account, Microsoft's team has said it knows no way to hide the public contact
details (github.com/microsoft/MicrosoftEdge-Extensions/issues/719), so the owner reads the form before pressing Finish.

## Fields that differ

- **Visibility:** Public. **Markets:** all. **Category:** Productivity. **Mature content:** no.
- **Website:** https://works.wonderapps.biz/extension · **Support contact:** connect@wonderapps.biz
- **Search terms:** job application autofill · job form filler · resume autofill · apply for jobs · job tracker · job match score · career
- **Notes for certification:**

```
No test account is included, because anyone can create a free one in about a minute and no payment is asked.

1. Install. A page opens saying what the helper uses. Choose "Agree and turn on". Until then it does nothing.
2. Create a free account at https://works.wonderapps.biz and add a name, phone number and a few skills to the Career Profile.
3. Open any application form on Greenhouse or Lever. The helper fills the matching fields and lists what it left. It does not submit.
4. On any job page, click the helper's icon. The side panel shows how well the job fits and offers Save.
5. "Disconnect" in the side panel turns everything off until you agree again.
```

## After approval

Edge users need a link of their own: the site's install buttons know only `NEXT_PUBLIC_EXTENSION_STORE_URL` (Chrome).
