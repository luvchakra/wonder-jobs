/**
 * Runs on WonderWorks' own pages, where the session cookie works. Mints a
 * short-lived bearer token and hands it to the service worker, so the
 * extension can read the candidate's prepared materials later from an
 * employer's site — where that cookie can't go.
 *
 * Silent by design: no prompt, nothing rendered. If nobody is signed in the
 * request 401s and the extension simply stays disconnected. Nothing is asked
 * for until the person has agreed, on the helper's own page, to what it uses.
 */
const helperAgreed = async () => !!(await chrome.runtime.sendMessage({ type: "agreement" }).catch(() => null))?.ok;

/** The name and colour WonderWorks is using now, for the helper's own panels (content/brand.js). Public, about nobody. */
async function keepBrand() {
  const res = await fetch(`${location.origin}/api/brand`);
  if (!res.ok) return;
  const { name, assistant, color } = await res.json();
  const word = (v) => (typeof v === "string" ? v.replace(/[<>]/g, "").slice(0, 30) : undefined);
  await chrome.storage.local.set({ "wj.brand": { name: word(name), assistant: word(assistant), color: /^#[0-9a-f]{6}$/i.test(color ?? "") ? color : undefined } });
}

async function connectHelper() {
  try {
    if (!(await helperAgreed())) return;
    void keepBrand().catch(() => undefined);
    const res = await fetch(`${location.origin}/api/extension/token`, { credentials: "include", cache: "no-store" });
    if (!res.ok) return;
    const body = await res.json();
    if (!body?.token) return;
    await chrome.runtime.sendMessage({ type: "storeToken", payload: { origin: location.origin, token: body.token, expiresAt: body.expiresAt } });
    // Let the page know, so the install/connect CTA can show "connected" without a reload.
    window.dispatchEvent(new CustomEvent("wonderjobs:extension-connected"));
  } catch {
    // The page is open but the API isn't reachable — nothing to do; the popup will say "not connected".
  }
}
void connectHelper();

/**
 * The web app asks "is the extension installed?" by dispatching this event;
 * answering it is the only thing the page can get from the extension.
 */
window.addEventListener("wonderjobs:extension-ping", () => {
  window.dispatchEvent(new CustomEvent("wonderjobs:extension-pong", { detail: { version: chrome.runtime.getManifest().version } }));
});

/**
 * Apply with Wonder pairing. The page asks with a session id only; this script fetches the
 * session-scoped helper token itself, with the candidate's own cookie, and hands it straight to the
 * service worker. The token never passes through the page's own scripts or any URL.
 */
window.addEventListener("wonderjobs:jobsapply-pair", async (event) => {
  const sessionId = event?.detail?.sessionId;
  const reply = (ok, reason) => window.dispatchEvent(new CustomEvent("wonderjobs:jobsapply-paired", { detail: { sessionId, ok, reason } }));
  if (typeof sessionId !== "string" || !/^jas_[\w-]{6,40}$/.test(sessionId)) return reply(false, "Not a session id.");
  if (!(await helperAgreed())) {
    void chrome.runtime.sendMessage({ type: "showWelcome" }).catch(() => undefined);
    return reply(false, "not_agreed");
  }
  try {
    const res = await fetch(`${location.origin}/api/jobs-apply/sessions/${encodeURIComponent(sessionId)}/token`, { method: "POST", credentials: "include", headers: { "content-type": "application/json" }, body: "{}", cache: "no-store" });
    const body = await res.json().catch(() => null);
    if (!res.ok || !body?.token) return reply(false, body?.error?.message ?? "WonderWorks refused the connection.");
    const r = await chrome.runtime.sendMessage({ type: "jobsApplyPair", payload: { origin: location.origin, sessionId, token: body.token, expiresAt: body.expiresAt, destination: body.destination } });
    reply(!!r?.ok, r?.ok ? undefined : "The helper couldn't store the connection.");
  } catch {
    reply(false, "WonderWorks couldn't be reached.");
  }
});

/** The page opened this application's tab: the worker notes which one, so a job board's own Apply link can be followed. Only the session id passes. */
window.addEventListener("wonderjobs:jobsapply-opened", (event) => {
  const sessionId = event?.detail?.sessionId;
  if (typeof sessionId === "string" && /^jas_[\w-]{6,40}$/.test(sessionId)) void chrome.runtime.sendMessage({ type: "jobsApplyOpened", payload: { sessionId } }).catch(() => undefined);
});

/**
 * The side panel saved a job (another tab, the helper's Save). The page takes it from its own account's
 * server copy; only the two ids pass through here.
 */
chrome.runtime.onMessage.addListener((message) => {
  if (message?.type === "agreed") return void connectHelper();
  if (message?.type !== "jobSaved" || typeof message.jobId !== "string" || typeof message.applicationId !== "string") return;
  window.dispatchEvent(new CustomEvent("wonderjobs:job-saved", { detail: { jobId: message.jobId, applicationId: message.applicationId } }));
});
