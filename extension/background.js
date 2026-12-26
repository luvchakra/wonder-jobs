/**
 * Service worker: the only place that holds the WonderWorks bearer token and
 * the only place that talks to the WonderWorks API. Content scripts on
 * employers' sites ask it for data by message, so a page never sees the token.
 */
import { WONDERJOBS_ORIGINS } from "./config.js";

const STORAGE_KEY = "wj.connection";

/* ------------------------------------------------------------- Agreement */

/**
 * The helper does nothing with anyone's details until they agree, on its own page (welcome/), to what it uses
 * and why. Until then every request but the ones in BEFORE_AGREEING is refused here, so nothing is read, sent or
 * filled. Raise the version when what the helper uses changes: everyone is then asked again.
 */
const AGREEMENT_KEY = "wj.agreement";
const AGREEMENT_VERSION = 1;
const WELCOME_SHOWN_KEY = "wj.welcomeshown";
const BEFORE_AGREEING = new Set(["agreement", "agree", "showWelcome"]);

async function agreed() {
  const stored = await chrome.storage.local.get(AGREEMENT_KEY).catch(() => ({}));
  return stored[AGREEMENT_KEY]?.version === AGREEMENT_VERSION;
}

/** The page that says what the helper uses and asks for agreement. Unless they asked for it, at most once while the browser is open. */
async function showWelcome(asked = false) {
  if (!asked && (await chrome.storage.session.get(WELCOME_SHOWN_KEY).catch(() => ({})))[WELCOME_SHOWN_KEY]) return;
  await chrome.storage.session.set({ [WELCOME_SHOWN_KEY]: true }).catch(() => undefined);
  await chrome.tabs.create({ url: chrome.runtime.getURL("welcome/welcome.html") });
}

chrome.runtime.onInstalled.addListener(async () => {
  if (!(await agreed())) await showWelcome();
});

async function readConnection() {
  const stored = await chrome.storage.local.get(STORAGE_KEY);
  return stored[STORAGE_KEY] ?? null;
}

async function writeConnection(connection) {
  await chrome.storage.local.set({ [STORAGE_KEY]: connection });
}

/** A token with at least a minute left on it, or null — the bridge content script refreshes it whenever a WonderWorks tab is open. */
async function liveConnection() {
  const connection = await readConnection();
  if (!connection?.token) return null;
  if ((connection.expiresAt ?? 0) * 1000 <= Date.now() + 60_000) return null;
  return connection;
}

/**
 * Ask WonderWorks for a fresh token without a tab being involved. This only
 * works while the browser still has a valid WonderWorks session cookie, which
 * is exactly the "reuse your existing sign-in" model — no separate password,
 * no long-lived secret stored here.
 */
async function refreshFromSession() {
  for (const origin of WONDERJOBS_ORIGINS) {
    try {
      const res = await fetch(`${origin}/api/extension/token`, { credentials: "include", cache: "no-store" });
      if (!res.ok) continue;
      const body = await res.json();
      if (!body?.token) continue;
      const connection = { origin, token: body.token, expiresAt: body.expiresAt, connectedAt: Date.now() };
      await writeConnection(connection);
      return connection;
    } catch {
      // That origin isn't reachable (nobody runs the app locally, say) — try the next one.
    }
  }
  return null;
}

async function connection() {
  return (await liveConnection()) ?? (await refreshFromSession());
}

async function api(path, body) {
  const conn = await connection();
  if (!conn) return { error: "not_connected" };
  const init = (token) => ({ method: body ? "POST" : "GET", headers: { authorization: `Bearer ${token}`, ...(body ? { "content-type": "application/json" } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}), cache: "no-store" });
  const res = await fetch(`${conn.origin}${path}`, init(conn.token));
  if (res.status === 401) {
    // The token aged out between checks; one retry with a fresh one.
    const fresh = await refreshFromSession();
    if (!fresh) return { error: "not_connected" };
    const retry = await fetch(`${fresh.origin}${path}`, init(fresh.token));
    if (!retry.ok) return { error: "request_failed", status: retry.status };
    return { data: await retry.json() };
  }
  if (!res.ok) return { error: "request_failed", status: res.status };
  return { data: await res.json() };
}

/* -------------------------------------------------------------- JobsApply */

/**
 * Apply with Wonder sessions this browser is paired with. Each holds a *session-scoped* token
 * (tenant + session + nonce, 30 minutes) that only this worker ever sees: content scripts ask the
 * worker to call WonderWorks on their behalf, and only the JobsApply helper endpoints are allowed.
 */
const SESSIONS_KEY = "wj.jobsapply.sessions";
const JOBSAPPLY_PATHS = /^\/api\/jobs-apply\/extension\/(session|inspect|fill-plan|events|file)(\?kind=(resume|cover_letter))?$/;

async function readSessions() {
  const stored = await chrome.storage.local.get(SESSIONS_KEY);
  const all = stored[SESSIONS_KEY] ?? {};
  const now = Date.now() / 1000;
  for (const [id, s] of Object.entries(all)) if (!s?.token || s.expiresAt <= now) delete all[id];
  return all;
}
async function writeSessions(all) {
  await chrome.storage.local.set({ [SESSIONS_KEY]: all });
}

const hostOf = (url) => {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
};
const hostMatches = (host, domain) => host === domain || host.endsWith(`.${domain}`);

/**
 * Tabs that are part of a session. A page the application redirects to on an unrelated host still
 * belongs to the session, so the helper can report the move and pause (§72) — it never reads or
 * fills that page.
 */
const TABS_KEY = "wj.jobsapply.tabs";
async function tabSession(tabId) {
  const stored = await chrome.storage.session.get(TABS_KEY).catch(() => ({}));
  return (stored[TABS_KEY] ?? {})[tabId] ?? null;
}
async function bindTab(tabId, sessionId) {
  const stored = await chrome.storage.session.get(TABS_KEY).catch(() => ({}));
  const all = stored[TABS_KEY] ?? {};
  all[tabId] = sessionId;
  await chrome.storage.session.set({ [TABS_KEY]: all }).catch(() => undefined);
}

/**
 * Jobs listed on a job board: the application opens the board, and the candidate's own press of Apply there leads to
 * the employer's form, often in a new tab. The tab WonderWorks opened belongs to the application, and so does a tab
 * opened from it, until the form is found. Only tab numbers are kept, for as long as the browser is open; no address is read.
 */
chrome.tabs.onCreated.addListener(async (tab) => {
  if (tab.id == null || tab.openerTabId == null) return;
  const bound = await tabSession(tab.openerTabId);
  if (bound && (await readSessions())[bound]?.board) await bindTab(tab.id, bound);
});
chrome.tabs.onRemoved.addListener(async (tabId) => {
  const all = (await chrome.storage.session.get(TABS_KEY).catch(() => ({})))[TABS_KEY] ?? {};
  if (!(tabId in all)) return;
  delete all[tabId];
  await chrome.storage.session.set({ [TABS_KEY]: all }).catch(() => undefined);
});

/** The paired session whose destination (or a related / approved host) this page is on. */
async function sessionFor(url) {
  let host;
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
  const all = await readSessions();
  const hits = Object.values(all).filter((s) => [s.domain, ...(s.relatedDomains ?? []), ...(s.approvedDomains ?? [])].some((d) => d && hostMatches(host, d)));
  hits.sort((a, b) => (b.pairedAt ?? 0) - (a.pairedAt ?? 0));
  return hits[0] ?? null;
}

async function injectInto(tabId) {
  try {
    await chrome.scripting.executeScript({ target: { tabId, allFrames: true }, files: ["content/brand.js", "content/autofill.js"] });
    return true;
  } catch {
    return false; // no permission for that host yet, or a page scripts can't run on
  }
}

/**
 * Chrome only puts content scripts into pages loaded after the helper is installed or updated, and an
 * update cuts the old copies off. Put the bridge back into WonderWorks tabs that are already open, so
 * they see the helper without a reload.
 */
chrome.runtime.onInstalled.addListener(async () => {
  const matches = chrome.runtime.getManifest().content_scripts?.find((c) => c.js?.includes("content/wonderjobs-bridge.js"))?.matches ?? [];
  const tabs = matches.length ? await chrome.tabs.query({ url: matches }).catch(() => []) : [];
  for (const tab of tabs) {
    if (tab.id === undefined) continue;
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["content/wonderjobs-bridge.js"] }).catch(() => {});
  }
});

/** On a paired session's destination that isn't in the static content-script list, inject the helper — only where the candidate granted access. */
chrome.tabs.onUpdated.addListener(async (tabId, info, tab) => {
  if (info.status !== "complete" || !tab.url || !/^https:/.test(tab.url) || !(await agreed())) return;
  const s = await sessionFor(tab.url);
  if (!s) return;
  const origin = new URL(tab.url).origin;
  const granted = await chrome.permissions.contains({ origins: [`${origin}/*`] });
  await chrome.action.setBadgeText({ tabId, text: granted ? "" : "!" });
  if (granted) await injectInto(tabId);
});

async function jobsApplyCall({ sessionId, path, method = "GET", body }, sender) {
  if (typeof path !== "string" || !JOBSAPPLY_PATHS.test(path)) return { error: "not_allowed" };
  const all = await readSessions();
  const s = all[sessionId];
  if (!s) return { error: "not_connected" };
  let res;
  try {
    res = await fetch(`${s.origin}${path}`, { method, headers: { authorization: `Bearer ${s.token}`, ...(body !== undefined ? { "content-type": "application/json" } : {}) }, body: body !== undefined ? JSON.stringify(body) : undefined, cache: "no-store" });
  } catch {
    return { error: "network" };
  }
  if (res.status === 401) {
    // Expired, stopped from WonderWorks, or ended: forget the token. Reopening from WonderWorks pairs again.
    delete all[sessionId];
    await writeSessions(all);
    return { error: "revoked" };
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) return { error: "request_failed", status: res.status, data };
  if (data?.approvedDomains && all[sessionId]) {
    const known = all[sessionId];
    known.approvedDomains = data.approvedDomains;
    if (known.board && data.destination && data.destination.type !== "aggregator") {
      // The board led to the employer's form: that is the application now, in this tab alone. The board itself, and
      // a careers page that only frames the form, are left alone rather than reported as somewhere unexpected.
      const around = sender?.frameId && sender.tab?.url ? hostOf(sender.tab.url) : null;
      known.aside = [known.domain, ...(known.relatedDomains ?? []), ...(around ? [around] : [])].filter((h) => !hostMatches(data.destination.domain, h));
      known.domain = data.destination.domain;
      known.relatedDomains = data.destination.relatedDomains ?? [];
      known.board = false;
      await chrome.storage.session.set({ [TABS_KEY]: sender?.tab?.id != null ? { [sender.tab.id]: sessionId } : {} }).catch(() => undefined);
    }
    await writeSessions(all);
  }
  return { data };
}

/* ------------------------------------------------------------ Every site */

/**
 * Forms on any site (owner, 2026-11-28: "automatically fill applications forms and other forms"). The helper is
 * built into four application systems; everywhere else it works only once the candidate allows every site in the
 * side panel (Chrome's own permission prompt, theirs to take back there or in Chrome). While that stands, the form
 * script is registered for every https page: it stays quiet unless the page has a form asking for a person's own
 * details, and fills only by the candidate's "Fill forms" setting. Top frame only; WonderWorks' own pages never.
 */
const EVERY_SITE = "https://*/*";
const EVERYWHERE_ID = "wj-every-site";
const FILL_MODE_KEY = "wj.fillmode";

async function syncEverywhere() {
  const granted = (await agreed()) && (await chrome.permissions.contains({ origins: [EVERY_SITE] }).catch(() => false));
  const registered = await chrome.scripting.getRegisteredContentScripts({ ids: [EVERYWHERE_ID] }).catch(() => []);
  if (granted && !registered.length) {
    const builtIn = chrome.runtime.getManifest().content_scripts?.flatMap((c) => c.matches ?? []).filter((m) => m.startsWith("https://")) ?? [];
    await chrome.scripting
      .registerContentScripts([{ id: EVERYWHERE_ID, matches: [EVERY_SITE], excludeMatches: builtIn, js: ["content/brand.js", "content/autofill.js"], runAt: "document_idle", allFrames: false, persistAcrossSessions: true }])
      .catch(() => undefined);
  }
  if (!granted && registered.length) await chrome.scripting.unregisterContentScripts({ ids: [EVERYWHERE_ID] }).catch(() => undefined);
}
chrome.permissions.onAdded.addListener(() => void syncEverywhere());
chrome.permissions.onRemoved.addListener(() => void syncEverywhere());
chrome.runtime.onStartup.addListener(() => void syncEverywhere());
chrome.runtime.onInstalled.addListener(() => void syncEverywhere());

/* ------------------------------------------------------------ Side panel */

/**
 * The toolbar icon opens the side panel (docs/EXTENSION_BEYOND_AUTOFILL.md) and records which tab was
 * clicked: that click is what lets the panel read the job on that tab (activeTab), once. Chrome without
 * the side panel keeps the old popup.
 */
if (chrome.sidePanel?.open) {
  chrome.action.onClicked.addListener((tab) => {
    chrome.sidePanel.open({ windowId: tab.windowId }).catch(() => undefined);
    if (tab.id != null) chrome.storage.session.set({ "wj.clicked": { tabId: tab.id, at: Date.now() } }).catch(() => undefined);
  });
} else {
  chrome.action.setPopup({ popup: "popup/popup.html?popup=1" });
}

/** After a Save, open WonderWorks tabs take the job from the server copy (the message carries ids only). */
async function tellWonderJobsTabs(message) {
  const tabs = await chrome.tabs.query({ url: WONDERJOBS_ORIGINS.map((o) => `${o}/*`) }).catch(() => []);
  for (const t of tabs) if (t.id != null) chrome.tabs.sendMessage(t.id, message).catch(() => undefined);
}

const handlers = {
  /** Whether the person agreed to what the helper uses. Asked by every script before it does anything. */
  async agreement() {
    return { ok: await agreed() };
  },
  /** Their press of "Agree and turn on", taken only from the helper's own page. */
  async agree(_payload, sender) {
    if (!sender?.url?.startsWith(chrome.runtime.getURL("welcome/"))) return { ok: false };
    await chrome.storage.local.set({ [AGREEMENT_KEY]: { version: AGREEMENT_VERSION, at: new Date().toISOString() } });
    await syncEverywhere();
    // WonderWorks tabs already open connect now, without a reload.
    await tellWonderJobsTabs({ type: "agreed" });
    return { ok: true };
  },
  async showWelcome({ asked }) {
    await showWelcome(!!asked);
    return { ok: true };
  },
  /** Called by the bridge content script running on WonderWorks itself. */
  async storeToken({ origin, token, expiresAt }) {
    if (!token || !origin) return { ok: false };
    await writeConnection({ origin, token, expiresAt, connectedAt: Date.now() });
    return { ok: true };
  },
  async status() {
    const conn = await connection();
    if (!conn) return { connected: false };
    const profile = await api("/api/extension/profile");
    if (profile.error) return { connected: false };
    return { connected: true, origin: conn.origin, profile: profile.data };
  },
  async profile() {
    return api("/api/extension/profile");
  },
  async application({ url }) {
    return api(`/api/extension/application?url=${encodeURIComponent(url)}`);
  },
  /**
   * A page with no Apply with Wonder application: the form's structure in, what the candidate's own data fills out.
   * `auto` marks a fill the helper started itself on finding a form; WonderWorks answers it only when the
   * candidate's "Fill forms" setting says to fill without asking.
   */
  async quickPlan({ form, auto }) {
    return api(`/api/extension/quick-plan${auto ? "?auto=1" : ""}`, form);
  },
  /**
   * The candidate's "Fill forms" setting: "run" (fill a form on finding it), "ask" (wait for their press) or "skip"
   * (off). Asked before any page's form is sent anywhere, and kept for five minutes so a page costs no request of
   * its own. Not connected, or no answer: "ask" — never a fill nobody pressed.
   */
  async fillMode() {
    const kept = (await chrome.storage.session.get(FILL_MODE_KEY).catch(() => ({})))[FILL_MODE_KEY];
    if (kept && Date.now() - kept.at < 5 * 60_000) return { mode: kept.mode };
    const profile = await api("/api/extension/profile");
    if (profile.error) return { mode: "ask", connected: profile.error !== "not_connected" };
    const mode = ["run", "ask", "skip"].includes(profile.data?.fill) ? profile.data.fill : "ask";
    await chrome.storage.session.set({ [FILL_MODE_KEY]: { mode, at: Date.now() } }).catch(() => undefined);
    return { mode };
  },
  /** For the side panel: whether the helper may work on every site, and the setting it fills by. */
  async everywhereStatus() {
    return { granted: await chrome.permissions.contains({ origins: [EVERY_SITE] }).catch(() => false), mode: (await handlers.fillMode()).mode };
  },
  /** Only on the candidate's Save: answers they typed on the form, kept for the next form. */
  async remember({ items }) {
    return api("/api/extension/remember", { items });
  },
  /** The job the side panel read from the candidate's tab: scored against their Career Profile, with the company logo from WorksLake. Reads only. */
  async jobRead({ page }) {
    return api("/api/extension/job/read", page);
  },
  /** The candidate pressed Save in the side panel. */
  async jobSave({ page }) {
    const r = await api("/api/extension/job/save", page);
    if (r.data?.created && r.data.application?.id) await tellWonderJobsTabs({ type: "jobSaved", jobId: r.data.jobId, applicationId: r.data.application.id });
    return r;
  },
  /** Disconnect also takes the agreement back, so nothing reconnects until they agree again. */
  async disconnect() {
    await chrome.storage.local.remove([STORAGE_KEY, SESSIONS_KEY, AGREEMENT_KEY, "wj.brand"]);
    await chrome.storage.session.remove([FILL_MODE_KEY, TABS_KEY]).catch(() => undefined);
    await syncEverywhere();
    return { ok: true };
  },
  /** From the bridge on WonderWorks: a session token minted with the candidate's own cookie. */
  async jobsApplyPair({ origin, sessionId, token, expiresAt, destination }) {
    if (!origin || !sessionId || !token || !destination?.domain) return { ok: false };
    const all = await readSessions();
    all[sessionId] = { origin, sessionId, token, expiresAt, domain: destination.domain, relatedDomains: destination.relatedDomains ?? [], board: destination.type === "aggregator", aside: all[sessionId]?.aside ?? [], approvedDomains: [], pairedAt: Date.now() };
    await writeSessions(all);
    // A tab already on the destination (opened before pairing finished) picks the session up now.
    const tabs = await chrome.tabs.query({});
    for (const t of tabs) {
      if (t.id && t.url && (await sessionFor(t.url))?.sessionId === sessionId) chrome.tabs.sendMessage(t.id, { type: "jobsApplyPaired", sessionId }).catch(() => injectInto(t.id));
    }
    return { ok: true };
  },
  /** From the bridge: WonderWorks just opened this application's page. For a job board, remember which tab that is. */
  async jobsApplyOpened({ sessionId }, sender) {
    if (sender?.tab?.id == null || !(await readSessions())[sessionId]?.board) return { ok: false };
    const opened = (await chrome.tabs.query({})).filter((t) => t.openerTabId === sender.tab.id).sort((a, b) => Number(b.active) - Number(a.active) || b.id - a.id)[0];
    if (!opened) return { ok: false };
    await bindTab(opened.id, sessionId);
    return { ok: true };
  },
  async jobsApplyFor({ url }, sender) {
    const tabId = sender?.tab?.id;
    const s = await sessionFor(url);
    if (s) {
      if (tabId != null) await bindTab(tabId, s.sessionId);
      return { sessionId: s.sessionId };
    }
    // Same tab, different host: the application moved somewhere unexpected.
    const bound = tabId != null ? await tabSession(tabId) : null;
    const known = bound ? (await readSessions())[bound] : null;
    if (!known) return null;
    // Opened from a job board: this may be the employer's form its Apply link leads to.
    if (known.board) return { sessionId: bound, board: true };
    if ((known.aside ?? []).some((h) => hostMatches(hostOf(url) ?? "", h))) return null;
    return { sessionId: bound, offDestination: true };
  },
  jobsApplyCall,
  /**
   * The popup's Fill on a page no application knows — a job board's redirect that landed on another
   * site. Offers the candidate's most recent Apply with Wonder application for this tab. Binding only
   * makes the page ask: the session stays paused, and nothing is read, until the candidate chooses
   * "Continue here" on the page.
   */
  async adoptTab({ tabId, url }) {
    if (tabId == null || !url || (await sessionFor(url))) return { sessionId: null };
    const all = await readSessions();
    const bound = await tabSession(tabId);
    if (bound && all[bound]) return { sessionId: bound };
    const live = Object.values(all)
      .filter((s) => (s.expiresAt ?? 0) * 1000 > Date.now())
      .sort((a, b) => (b.pairedAt ?? 0) - (a.pairedAt ?? 0))[0];
    if (!live) return { sessionId: null };
    await bindTab(tabId, live.sessionId);
    return { sessionId: live.sessionId };
  },
  /** For the popup: is this tab an Apply with Wonder destination, and may the helper run here? */
  async tabStatus({ url }) {
    const s = url ? await sessionFor(url) : null;
    if (!s) return { session: false };
    const origin = new URL(url).origin;
    return { session: true, origin, granted: await chrome.permissions.contains({ origins: [`${origin}/*`] }) };
  },
  async injectTab({ tabId }) {
    return { ok: await injectInto(tabId) };
  },
};

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  const handler = handlers[message?.type];
  if (!handler) return false;
  Promise.resolve(BEFORE_AGREEING.has(message.type) || agreed())
    .then((ok) => (ok ? handler(message.payload ?? {}, _sender) : { error: "not_agreed" }))
    .then(sendResponse)
    .catch((error) => sendResponse({ error: "failed", detail: String(error?.message ?? error) }));
  return true; // keep the message channel open for the async reply
});
