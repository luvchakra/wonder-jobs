import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * APPLY-053 / EXT-010: the browser helper never submits a form programmatically or simulates a key press,
 * anywhere. It presses exactly two kinds of button, each in one place under its own gate: a page's own
 * next-page button after its step classifier calls it "next" (owner decision WJ-239), and the employer's
 * final button only under `plan.submit` — the candidate's "Submit applications" setting (owner decision
 * WJ-249) — after checking the page is complete and reporting APPLICATION_SUBMITTED first. This scans every
 * script the extension ships and runs the classifier itself.
 */
const ROOT = path.resolve(__dirname, "../../../../../extension");

function scripts(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = path.join(dir, f);
    if (statSync(p).isDirectory()) return scripts(p);
    return p.endsWith(".js") ? [p] : [];
  });
}

describe("browser helper — structural no-submit guarantee", () => {
  const files = scripts(ROOT);
  it("ships scripts to scan", () => {
    expect(files.map((f) => path.relative(ROOT, f)).sort()).toEqual(expect.arrayContaining(["background.js", "content/autofill.js", "content/wonderjobs-bridge.js", "popup/popup.js"]));
  });
  for (const pattern of [/\.submit\(/, /requestSubmit/, /new\s+(KeyboardEvent|SubmitEvent|MouseEvent|PointerEvent)/, /dispatchEvent\(\s*new\s+Event\(\s*["'](submit|click)["']/, /\.form\s*\.\s*submit/]) {
    it(`no script contains ${pattern}`, () => {
      for (const f of files) expect(readFileSync(f, "utf8"), path.relative(ROOT, f)).not.toMatch(pattern);
    });
  }
  it("presses exactly two buttons, each in one place: next after the classifier says next; final only under plan.submit", () => {
    for (const f of files) {
      const src = readFileSync(f, "utf8");
      const presses = src.match(/\.click\(\s*\)/g) ?? [];
      if (!f.endsWith(path.join("content", "autofill.js"))) expect(presses, path.relative(ROOT, f)).toHaveLength(0);
      else {
        expect(presses).toHaveLength(2);
        expect(src).toMatch(/if \(stepKind\(label\) === "next"\) button\.click\(\);/);
        expect(src).toMatch(/if \(stepKind\(label\) === "final" && state\.submit\) button\.click\(\);/);
      }
    }
  });
  it("submits only from plan.submit (in the cloud also plan.cloudSubmit), on a complete page, once, reporting before the press", () => {
    const src = readFileSync(path.join(ROOT, "content/autofill.js"), "utf8");
    // state.submit is only ever set from WonderWorks' plan.
    const sets = [...src.matchAll(/state\.submit = ([^;]+);/g)].map((m) => m[1]);
    expect(sets.length).toBeGreaterThan(0);
    for (const v of sets) expect(v).toMatch(/^(false|\(!IN_CLOUD \|\| !!r\.data\.(plan\.)?cloudSubmit\) && !!r\.data\.(plan\.)?submit)$/);
    // In the cloud browser (a server-hosted page) only when WonderWorks' plan says cloudSubmit: a background fill
    // whose candidate pressed "Submit this application" for that application (WJ-311). The server test holds that.
    expect(src).toMatch(/const IN_CLOUD = !!\(window\.chrome && window\.chrome\.runtime && window\.chrome\.runtime\.__wonder\);/);
    expect(src).toMatch(/if \(state\.submit && !waiting\.length && final\.length === 1 && pageComplete\(final\[0\]\)\) return submitFinal\(/);
    const fn = src.slice(src.indexOf("async function submitFinal("), src.indexOf("// Learning:"));
    expect(fn.indexOf("if (state.submitted) return;")).toBeGreaterThan(-1);
    expect(fn.indexOf('sendEvent({ type: "APPLICATION_SUBMITTED"')).toBeLessThan(fn.indexOf("button.click()"));
  });
  it("the step classifier never calls a submit, apply, send, finish or confirm button \"next\"", () => {
    const src = readFileSync(path.join(ROOT, "content/autofill.js"), "utf8");
    const block = src.slice(src.indexOf("/* step-classifier:start */"), src.indexOf("/* step-classifier:end */"));
    const stepKind = new Function(`${block}; return stepKind;`)() as (label: string) => "next" | "final" | null;
    for (const label of ["Next", "Continue", "Save and continue", "Save & Continue", "Next step", "Continue to review", "Proceed", "Next ›"]) expect(stepKind(label), label).toBe("next");
    for (const label of ["Submit", "Submit application", "Apply", "Apply now", "Send", "Send application", "Finish", "Complete", "Confirm", "Done", "Continue to submit", "Continue to apply", "Save and submit", "Pay now", "Sign and submit"]) expect(stepKind(label), label).toBe("final");
    for (const label of ["Back", "Cancel", "Upload", "Choose file", "Review application", "Save", "Clear", ""]) expect(stepKind(label), label).toBeNull();
    // A portal's account buttons are never a step the helper presses (WJ-316): only WonderWorks' sign-in does.
    for (const label of ["Sign In", "Log in", "Create Account", "Register", "Sign up"]) expect(stepKind(label), label).toBeNull();
  });
  it("the content script never reads a password, one-time-code or payment field's value", () => {
    const src = readFileSync(path.join(ROOT, "content/autofill.js"), "utf8");
    expect(src).toMatch(/if \(type === "password" \|\| type === "otp"\) continue;/);
    expect(src).toMatch(/if \(type === "password" \|\| type === "otp"\) return undefined; \/\/ never looked at/);
    expect(src).toMatch(/startsWith\("cc-"\)\) continue;/);
  });
  it("only the service worker holds tokens, and it only calls the JobsApply helper endpoints", () => {
    const bg = readFileSync(path.join(ROOT, "background.js"), "utf8");
    expect(bg).toMatch(/JOBSAPPLY_PATHS = \/\^\\\/api\\\/jobs-apply\\\/extension\\\/\(session\|inspect\|fill-plan\|events\|file\)/);
    const content = readFileSync(path.join(ROOT, "content/autofill.js"), "utf8");
    expect(content).not.toMatch(/authorization|Bearer/i);
  });
  it("the manifest asks only for narrow permissions (§46)", () => {
    const m = JSON.parse(readFileSync(path.join(ROOT, "manifest.json"), "utf8"));
    // sidePanel: the helper's home beside the page (owner decision 2026-10-11, WJ-304).
    expect(m.permissions.sort()).toEqual(["activeTab", "scripting", "sidePanel", "storage"]);
    expect(m.host_permissions).not.toContain("<all_urls>");
    expect(m.host_permissions).not.toContain("https://*/*");
    expect(m.optional_host_permissions).toEqual(["https://*/*"]);
  });

  it("does nothing before the person agrees to what it uses: one gate in the worker, and every page script asks first", () => {
    const bg = readFileSync(path.join(ROOT, "background.js"), "utf8");
    // Every message goes through the gate; only asking, agreeing and showing the page are let past it.
    expect(bg).toMatch(/const BEFORE_AGREEING = new Set\(\["agreement", "agree", "showWelcome"\]\);/);
    expect(bg).toMatch(/Promise\.resolve\(BEFORE_AGREEING\.has\(message\.type\) \|\| agreed\(\)\)\s*\.then\(\(ok\) => \(ok \? handler\(/);
    // Agreement comes only from the helper's own page, never from a script on someone's site.
    expect(bg).toMatch(/async agree\(_payload, sender\) \{\s*if \(!sender\?\.url\?\.startsWith\(chrome\.runtime\.getURL\("welcome\/"\)\)\) return \{ ok: false \};/);
    const content = readFileSync(path.join(ROOT, "content/autofill.js"), "utf8");
    const boot = content.slice(content.indexOf("async function boot()"));
    expect(boot.indexOf('ask("agreement")')).toBeGreaterThan(-1);
    expect(boot.indexOf('ask("agreement")')).toBeLessThan(boot.indexOf('ask("jobsApplyFor"'));
    const bridge = readFileSync(path.join(ROOT, "content/wonderjobs-bridge.js"), "utf8");
    expect(bridge.indexOf("if (!(await helperAgreed())) return;")).toBeLessThan(bridge.indexOf("/api/extension/token"));
  });
  it("Disconnect takes the agreement back, so nothing reconnects by itself", () => {
    expect(readFileSync(path.join(ROOT, "background.js"), "utf8")).toMatch(/local\.remove\(\[STORAGE_KEY, SESSIONS_KEY, AGREEMENT_KEY, "wj\.brand"\]\)/);
  });
  it("follows a job board only through tabs WonderWorks opened, and only until the form is found (WJ-1551)", () => {
    const bg = readFileSync(path.join(ROOT, "background.js"), "utf8");
    expect(bg).toMatch(/if \(bound && \(await readSessions\(\)\)\[bound\]\?\.board\) await bindTab\(tab\.id, bound\);/);
    expect(bg).toMatch(/if \(sender\?\.tab\?\.id == null \|\| !\(await readSessions\(\)\)\[sessionId\]\?\.board\) return \{ ok: false \};/);
    expect(bg).toMatch(/known\.board = false;/);
  });
  it("names only WonderWorks' current address", () => {
    for (const f of [...files, path.join(ROOT, "manifest.json"), path.join(ROOT, "popup/popup.html"), path.join(ROOT, "welcome/welcome.html")]) expect(readFileSync(f, "utf8"), path.relative(ROOT, f)).not.toMatch(/jobs\.wonderapps\.biz/);
  });

  it("the side panel's job reader only reads: it presses, types and submits nothing", () => {
    const src = readFileSync(path.join(ROOT, "content/read-job.js"), "utf8");
    expect(src).not.toMatch(/\.click\(|\.submit\(|requestSubmit|dispatchEvent|\.value\s*=|\.checked\s*=|innerHTML\s*=|\.focus\(|fetch\(|chrome\.runtime|localStorage|document\.cookie/);
  });
});
