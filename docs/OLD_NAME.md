# Where the old name is still used, and why

The product is WonderWorks; it was called WonderJobs until 2026-10-29. On 2026-12-29 the owner asked for the old name to be changed "everywhere". What people read was changed. The names below stay because something depends on them. Add nothing to this list: anything new is called WonderWorks.

| Old name | What depends on it | Can it change? |
|---|---|---|
| GitHub repository `luvchakra/wonder-jobs` | The WonderApps portal (releases sign in with the repository's name), Vercel's Trusted Sources rule, Claude's access to the repository, `server/gateway/dispatch.ts` | Yes. The portal, Vercel and `dispatch.ts` accept `luvchakra/wonder-works` too since 2026-12-29, so the owner can rename it. GitHub forwards the old addresses, as long as nobody makes a new repository with the old name. |
| Vercel project `wonder-jobs` and its `wonder-jobs-*.vercel.app` addresses | The rollback link in `release.yml`, the portal, our notes. The live and test addresses don't use it. | Yes, in step with WonderApps. |
| Database schema `wonderjobs`, table `public._wonderjobs_migrations`, trigger `wonderjobs_sign_in_email_changed` | Every query, function and view, the build's migration check, the WonderApps portal's views | Possible, but a rename stops the live version until the new one is up. Nobody outside sees it. |
| `WONDERJOBS_AI_KEY`, `_PROVIDER`, `_MODEL`, `WONDERJOBS_CAREERS_KEY`, `_URL` | The AI values saved in Admin → Settings → Platform keys (Vercel holds none of these) | Yes: read both names, copy the values, then drop the old ones. |
| The AI provider id, `via` and other saved values `"wonderjobs"` | Members' saved settings and applications | Only with a change to stored data. Shown as "WonderWorks AI" and "Easy Apply". |
| Encryption labels `wonderjobs/…` and `wonderjobs-subject:` | Every saved key, résumé and certificate code | **Never.** Changing one makes what it protects unreadable. |
| Payment labels `wonderjobs`, `wonderjobs_plan` | Plans and offers already at Stripe and Razorpay | No: they are looked up by it. |
| Calendar ids `…@wonderjobs` | Events people already added to their calendar | No: a new id adds every event twice. |
| Browser helper: its page messages, marks and `wonderjobs-bridge.js` | Helpers already installed | Only when both names have been understood for a few versions. |
| Browser storage key `wonderjobs:install-banner` | Who has already closed the install banner | Not worth it: everyone would see it again. |
| Cloud browser app name `wonderjobs-browser-worker`, `WONDERJOBS_ORIGIN` | The retired cloud browser's code. The app itself is gone from Fly ("app not found", 2026-12-29). | Nothing to do unless the cloud browser comes back; it would then get a new name. |
| `/wonderjobs-extension.zip` | Old links to the helper's download | Kept as a redirect to `/wonderworks-helper.zip`. |
| Help's search words, the reserved portfolio address `wonderjobs` | People who still use the old name; nobody else may take it | Kept on purpose. |
| Old migrations, `docs/changes/`, `docs/IMPLEMENTATION_TRACKER.md`, dated reports' branch names | They record what happened then | Kept as history. |
