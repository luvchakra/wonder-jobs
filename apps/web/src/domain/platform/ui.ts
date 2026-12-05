/**
 * Which look the whole product wears (owner, 2026-11-28: "the new ui should be optional, keep a config in platform
 * level to switch to second ui. if i don't like it, i should be able to change to first ui").
 *
 * 1 is the first UI (the WonderWorks identity as it has been); 2 is the second (white, one accent, flat cards, pills,
 * a floating bottom bar). The choice is the platform's, the same for everyone, set in Admin → Settings. It changes
 * only how things look and are laid out: never a route, what is fetched, who may do what, or what an action does.
 *
 * 3 is the third (owner, 2026-12-05: "bright colors, modern sleek UI, and premium look; make it selectable in
 * settings"): the second UI's layout in its own colours, a violet-to-pink accent on soft, shadowed, glassy surfaces.
 *
 * A platform admin can also try a UI on one device before switching everyone (`UI_PREVIEW_KEY`).
 */
export type UiVersion = 1 | 2 | 3;

export const UI_DEFAULT: UiVersion = 1;
export const UI_LABEL: Record<UiVersion, string> = { 1: "First UI", 2: "Second UI", 3: "Third UI" };

export interface UiConfig {
  version: UiVersion;
  updatedAt?: string;
  updatedBy?: string;
}

/** Every UI, in the order Admin → Settings → Look offers them. */
export const UI_VERSIONS: readonly UiVersion[] = [1, 2, 3];

export const isUiVersion = (v: unknown): v is UiVersion => v === 1 || v === 2 || v === 3;

/**
 * How a UI is laid out: the first UI's way (1) or the second's (2: the large-title header, the module row, the
 * floating bottom bar, the ui2 parts). The third UI wears the second's layout, so a component asks this (through
 * `useSecondLayout()`), never `=== 2`.
 */
export const uiLayout = (v: UiVersion): 1 | 2 => (v === 1 ? 1 : 2);

/** The saved choice, or the first UI for anything missing or unusable: a bad value never changes the look. */
export function cleanUi(raw: unknown): UiConfig {
  const r = (raw ?? {}) as Partial<UiConfig>;
  return { version: isUiVersion(r.version) ? r.version : UI_DEFAULT, ...(typeof r.updatedAt === "string" ? { updatedAt: r.updatedAt } : {}), ...(typeof r.updatedBy === "string" ? { updatedBy: r.updatedBy } : {}) };
}

/** localStorage: the platform's choice as this browser last heard it (applied before first paint), and one device's preview. */
export const UI_STORED_KEY = "wj.look";
export const UI_PREVIEW_KEY = "wj.look.preview";

/** What this device shows: its own preview when one is set, else the platform's choice. */
export function effectiveUi(platform: unknown, preview: unknown): UiVersion {
  const p = Number(preview);
  if (isUiVersion(p)) return p;
  const v = Number(platform);
  return isUiVersion(v) ? v : UI_DEFAULT;
}

/**
 * Runs in <head> before anything paints: puts the look this browser last knew on <html data-ui>, so a reload never
 * flashes the other one. Plain ES5, no imports; it must never throw (private mode, storage off).
 */
export const UI_EARLY_APPLY = `try{var p=localStorage.getItem(${JSON.stringify(UI_PREVIEW_KEY)}),s=localStorage.getItem(${JSON.stringify(UI_STORED_KEY)}),v=p==="1"||p==="2"||p==="3"?p:s;if(v==="2"||v==="3")document.documentElement.setAttribute("data-ui",v)}catch(e){}`;
