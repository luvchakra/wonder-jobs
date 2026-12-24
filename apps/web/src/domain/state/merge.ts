/**
 * Two copies of one account document made into one, so changes made on two devices are both kept (WJ-1300).
 *
 * `base` is the copy both started from, `mine` the one being saved, `theirs` what the account holds now. What only one
 * side changed is taken from that side, removals included; lists and records are compared entry by entry. Only when both
 * changed the very same value does one win: the one being saved, or whichever `RULES` says is safer or further along.
 * Something removed on one side and changed on the other is kept.
 *
 * Pure: used by the browser's sync (store/remoteStorage.ts) and by the server's own writes (server/clientState.ts).
 */

type Rec = Record<string, unknown>;
type Side = "mine" | "theirs";
/** Which side wins when both changed the same thing. */
type Pick2 = (mine: unknown, theirs: unknown, mineParent: unknown, theirsParent: unknown) => Side;

interface Rules {
  /** Values never mixed from two copies (a job, a finished run): one side's or the other's, whole. "*" is any key. */
  whole?: [path: string, pick?: Pick2][];
  /** Keys that only make sense together, by the path of the record holding them. */
  together?: [path: string, keys: string[], pick?: Pick2][];
  /** Lists whose entries are the same one when this field is. Others are matched by `ENTRY_KEYS`. */
  by?: [path: string, key: string][];
  after?: (merged: Rec, copies: Rec[]) => Rec;
}

const isRec = (v: unknown): v is Rec => typeof v === "object" && v !== null && !Array.isArray(v);

/** Same JSON, whatever the order of the keys (the database reorders them); a key set to undefined counts as absent. */
export function sameJson(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((x, i) => sameJson(x, b[i]));
  if (!isRec(a) || !isRec(b)) return false;
  for (const k in a) if (!sameJson(a[k], b[k])) return false;
  for (const k in b) if (b[k] !== undefined && a[k] === undefined) return false;
  return true;
}

const text = (v: unknown, key: string) => (isRec(v) && typeof v[key] === "string" ? (v[key] as string) : "");
const later =
  (key: string): Pick2 =>
  (m, t) =>
    text(t, key) > text(m, key) ? "theirs" : "mine";
/** The side whose record has the newest event. */
const lastEvent = (v: unknown) => (isRec(v) && Array.isArray(v.events) ? v.events.reduce<string>((at, e) => (text(e, "at") > at ? text(e, "at") : at), "") : "");
const newestEvent: Pick2 = (m, t) => (lastEvent(t) > lastEvent(m) ? "theirs" : "mine");
/** The value nearer the start of `order`. */
const firstOf =
  (order: string[]): Pick2 =>
  (m, t) => {
    const rank = (v: unknown) => (order.includes(v as string) ? order.indexOf(v as string) : order.length);
    return rank(t) < rank(m) ? "theirs" : "mine";
  };

/** What every id in `ids` needs from `field`, from the merged copy or, when one side had dropped it, from any copy. */
function keepFor(field: string, ids: Iterable<string>, merged: Rec, copies: Rec[]): Rec {
  const sources = [merged, ...copies].map((c) => (isRec(c[field]) ? (c[field] as Rec) : {}));
  const out: Rec = {};
  for (const id of ids) {
    const from = sources.find((s) => s[id] !== undefined);
    if (from) out[id] = from[id];
  }
  return out;
}
const keysOf = (v: unknown) => (isRec(v) ? Object.keys(v) : []);

const MODULE_RULES: Rules = {
  whole: [["items.*"], ["closed.*"], ["lastRun", later("at")]],
  together: [["responses.*", ["stage", "at", "status"], (_m, _t, mine, theirs) => later("at")(mine, theirs, null, null)]],
  // A listing one device let go of stays while the other still has it saved or in Pipeline.
  after: (merged, copies) => ("items" in merged ? { ...merged, items: keepFor("items", new Set([...keysOf(merged.saved), ...keysOf(merged.responses)]), merged, copies) } : merged),
};

const RULES: Record<string, Rules> = {
  "wj.career": {
    whole: [["baseResume"], ["courseLastLessons.*", later("at")]],
    together: [["savedResumes.*", ["document", "pageCount"]]],
  },
  "wj.jobs": {
    whole: [["jobs.*"], ["matches.*"], ["quality.*"], ["aiFits.*"], ["aiRelevance.*"], ["closed.*"]],
    // One search's results are one list: two devices' lists are never mixed.
    together: [["", ["order", "searchedFor", "beforeWords", "wordsCatalog"]]],
    after: (merged, copies) => {
      const order = Array.isArray(merged.order) ? (merged.order as string[]) : [];
      const kept = new Set([...order, ...keysOf(merged.saved)]);
      const out = { ...merged };
      for (const f of ["jobs", "matches", "quality"]) if (f in merged) out[f] = keepFor(f, kept, merged, copies);
      for (const f of ["aiFits", "aiRelevance"]) if (f in merged) out[f] = keepFor(f, order, merged, copies);
      return out;
    },
  },
  "wj.applications": {
    // "Never submit for me" always wins.
    whole: [["applications.*.status", (_m, _t, mine, theirs) => newestEvent(mine, theirs, null, null)], ["applications.*.autoSubmit", firstOf(["off", "on"])]],
    by: [["applications.*.artifacts", "type"]],
    after: (merged) => (isRec(merged.applications) ? { ...merged, applications: oneCardPerJob(merged.applications) } : merged),
  },
  "wj.automation": {
    // Two devices set the same permission differently: the stricter one stands.
    whole: [["policy.*", firstOf(["off", "ask", "automatic"])], ["defaultLevel", firstOf(["assist", "guided", "autonomous", "continuous"])]],
  },
  "wj.actions": {
    // Something sent stays sent, so it's never sent again.
    together: [["actions.*", ["status", "executedAt", "error"], (_m, _t, mine, theirs) => firstOf(["succeeded", "executing", "failed", "cancelled", "confirmed", "draft"])(text(mine, "status"), text(theirs, "status"), null, null)]],
  },
  "wj.workflow": { whole: [["runs.*", newestEvent]] },
  "wj.ai": { together: [["config", ["activeProvider", "activeModel"]]] },
};
const rulesOf = (store: string): Rules => RULES[store] ?? (store.startsWith("wj.m.") ? MODULE_RULES : {});

/**
 * Both devices started on the same job before either knew of the other's application. The one with nothing on it yet
 * folds into the other; when both hold work, both stay.
 */
function oneCardPerJob(apps: Rec): Rec {
  const bare = (a: Rec) => ["saved", "preparing"].includes(String(a.status)) && ![a.artifacts, a.followUps].some((l) => Array.isArray(l) && l.length) && !a.practice && !a.interviewRounds && !a.nextAction && !a.autoSubmit;
  const out = { ...apps };
  const first = new Map<unknown, string>();
  for (const [id, a] of Object.entries(apps).sort(([, x], [, y]) => text(x, "createdAt").localeCompare(text(y, "createdAt")))) {
    if (!isRec(a) || !a.jobId) continue;
    const otherId = first.get(a.jobId);
    const other = otherId === undefined ? undefined : (out[otherId] as Rec);
    if (otherId === undefined || !other) {
      first.set(a.jobId, id);
    } else if (bare(a)) {
      // Preparing is further on than Saved.
      if (other.status === "saved" && a.status === "preparing") out[otherId] = { ...other, status: "preparing" };
      delete out[id];
    } else if (bare(other)) {
      delete out[otherId];
      first.set(a.jobId, id);
    }
  }
  return out;
}

/** What makes two entries of a list the same entry, first that fits every entry. */
const ENTRY_KEYS: ((e: Rec) => string | null)[] = [
  (e) => (typeof e.id === "string" ? e.id : null),
  (e) => (typeof e.jobId === "string" ? `${e.jobId}|${String(e.kind ?? "")}` : null),
  (e) => (typeof e.key === "string" ? `${e.key}|${String(e.question ?? "")}` : null),
  (e) => (typeof e.name === "string" ? e.name.trim().toLowerCase() : null),
];

interface Ctx {
  rules: Rules;
  /** Set when there's no shared start: whose value stands where both hold one. */
  prefer: "mine" | "defaults" | null;
}

const matches = (pattern: string, path: string[]) => {
  const p = pattern === "" ? [] : pattern.split(".");
  return p.length === path.length && p.every((x, i) => x === "*" || x === path[i]);
};

const NOTHING = [0, "", null, false, new Date(0).toISOString()] as unknown[];
const isEmpty = (v: unknown) => NOTHING.includes(v) || (Array.isArray(v) ? v.length === 0 : isRec(v) && Object.keys(v).length === 0);

function merge3(base: unknown, mine: unknown, theirs: unknown, ctx: Ctx, path: string[], parents: [unknown, unknown]): unknown {
  if (sameJson(mine, theirs) || sameJson(base, theirs)) return mine;
  if (sameJson(base, mine)) return theirs;
  if (mine === undefined) return theirs;
  if (theirs === undefined) return mine;
  const whole = ctx.rules.whole?.find(([p]) => matches(p, path));
  if (whole?.[1] && ctx.prefer !== "defaults") return whole[1](mine, theirs, ...parents) === "mine" ? mine : theirs;
  if (!whole && isRec(mine) && isRec(theirs)) return mergeRecords(isRec(base) ? base : {}, mine, theirs, ctx, path);
  if (!whole && Array.isArray(mine) && Array.isArray(theirs)) {
    const list = mergeLists(Array.isArray(base) ? base : [], mine, theirs, ctx, path);
    if (list) return list;
  }
  if (path.at(-1) === "updatedAt" && typeof mine === "string" && typeof theirs === "string") return theirs > mine ? theirs : mine;
  // No shared start to compare with: a blank never replaces a value, and a page's own defaults never replace the account's.
  if (ctx.prefer) return isEmpty(theirs) ? mine : isEmpty(mine) || ctx.prefer === "defaults" ? theirs : mine;
  return mine;
}

function mergeRecords(base: Rec, mine: Rec, theirs: Rec, ctx: Ctx, path: string[]): Rec {
  const out: Rec = {};
  for (const k of new Set([...Object.keys(mine), ...Object.keys(theirs)])) {
    const v = merge3(base[k], mine[k], theirs[k], ctx, [...path, k], [mine, theirs]);
    if (v !== undefined) out[k] = v;
  }
  for (const [p, keys, pick] of ctx.rules.together ?? []) {
    if (!matches(p, path)) continue;
    const part = (r: Rec) => Object.fromEntries(keys.map((k) => [k, r[k]]));
    const [b, m, t] = [part(base), part(mine), part(theirs)];
    const side: Side = sameJson(b, m) ? "theirs" : sameJson(b, t) ? "mine" : ctx.prefer === "defaults" ? "theirs" : (pick?.(m, t, mine, theirs) ?? "mine");
    for (const k of keys) {
      const v = (side === "mine" ? mine : theirs)[k];
      if (v === undefined) delete out[k];
      else out[k] = v;
    }
  }
  return out;
}

/** Entry by entry, or null when the entries can't be told apart (numbers, repeats): then the list is one value. */
function mergeLists(base: unknown[], mine: unknown[], theirs: unknown[], ctx: Ctx, path: string[]): unknown[] | null {
  const index = keyedBy([base, mine, theirs], ctx.rules.by?.find(([p]) => matches(p, path))?.[1]);
  if (!index) return null;
  const [b, m, t] = index;
  const kept = new Map<string, unknown>();
  for (const k of new Set([...m.keys(), ...t.keys()])) {
    const v = merge3(b.get(k), m.get(k), t.get(k), ctx, [...path, k], [mine, theirs]);
    if (v !== undefined) kept.set(k, v);
  }
  // The order is the one that was changed (mine, when both or neither were); the other's additions go in where they stood.
  const shared = [...m.keys()].filter((k) => b.has(k));
  const reordered = !sameJson(shared, [...b.keys()].filter((k) => m.has(k)));
  const [first, second] = reordered || !b.size ? [m, t] : [t, m];
  const order = [...first.keys()].filter((k) => kept.has(k));
  const placed = new Set(order);
  let before: string | null = null;
  for (const k of second.keys()) {
    if (!kept.has(k)) continue;
    if (!placed.has(k)) {
      order.splice(before === null ? 0 : order.indexOf(before) + 1, 0, k);
      placed.add(k);
    }
    before = k;
  }
  return order.map((k) => kept.get(k));
}

function keyedBy(lists: unknown[][], field?: string): Map<string, unknown>[] | null {
  const all = lists.flat();
  const tryKey = (key: (e: unknown) => string | null) => {
    const maps: Map<string, unknown>[] = [];
    for (const list of lists) {
      const map = new Map<string, unknown>();
      for (const e of list) {
        const k = key(e);
        if (k === null || map.has(k)) return null;
        map.set(k, e);
      }
      maps.push(map);
    }
    return maps;
  };
  if (all.every((e) => typeof e === "string")) return tryKey((e) => e as string);
  if (!all.every(isRec)) return null;
  for (const key of [...(field ? [(e: Rec) => (typeof e[field] === "string" ? (e[field] as string) : null)] : []), ...ENTRY_KEYS]) {
    const maps = tryKey((e) => key(e as Rec));
    if (maps) return maps;
  }
  return tryKey((e) => JSON.stringify(Object.entries(e as Rec).sort(([a], [b]) => a.localeCompare(b))));
}

/**
 * One store's state from two copies. `base` is null when it isn't known what both started from: everything on either
 * side is then kept, and where the same value differs `prefer` says whose stands ("defaults": mine was made without ever
 * reading the account, so only what it added counts).
 */
export function mergeState(store: string, base: unknown, mine: unknown, theirs: unknown, prefer: "mine" | "defaults" = "mine"): unknown {
  if (!isRec(mine) || !isRec(theirs)) return mine ?? theirs;
  const rules = rulesOf(store);
  const known = isRec(base);
  const merged = merge3(known ? base : undefined, mine, theirs, { rules, prefer: known ? null : prefer }, [], [null, null]);
  return rules.after && isRec(merged) ? rules.after(merged, [mine, theirs, ...(known ? [base] : [])]) : merged;
}

type Doc = { state?: unknown; version?: number };

/** The same for a stored document (`{ state, version }`, as zustand's `persist` writes it). */
export function mergeDocs(store: string, base: unknown, mine: unknown, theirs: unknown, prefer: "mine" | "defaults" = "mine"): unknown {
  if (!isRec(mine) || !isRec(theirs)) return mine ?? theirs;
  const [m, t] = [mine as Doc, theirs as Doc];
  // Saved by two releases of the app that keep this store differently: the newer shape stands.
  if ((m.version ?? 0) !== (t.version ?? 0)) return (m.version ?? 0) > (t.version ?? 0) ? mine : theirs;
  return { ...mine, state: mergeState(store, isRec(base) ? (base as Doc).state : null, m.state, t.state, prefer) };
}
