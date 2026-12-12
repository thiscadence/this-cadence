// Runs every Core API endpoint once, independently, for the signed-in student and records the outcome.
// The report holds path templates, outcomes, counts and field names only: never tokens, IDs or values.
import { SbhsError } from "./client";
import { CORE_ENDPOINTS, fetchCore, itemsOf, type CoreEndpoint, type CoreParam } from "./core";
import { idOfItem } from "./records";

export const CHECK_STATUSES = ["pass", "empty", "auth", "forbidden", "invalid-id", "not-found", "server", "network", "error", "skipped"] as const;
export type CheckStatus = (typeof CHECK_STATUSES)[number];

export const STATUS_LABEL: Record<CheckStatus, string> = {
  pass: "Data",
  empty: "Empty",
  auth: "401",
  forbidden: "403",
  "invalid-id": "Bad ID",
  "not-found": "404",
  server: "5xx",
  network: "Network",
  error: "Error",
  skipped: "Skipped",
};

export interface CheckResult {
  key: string;
  path: string;
  status: CheckStatus;
  httpStatus: number | null;
  count: number | null;
  ms: number;
  note: string;
  /** Field names of the first record (no values), to confirm the schema. */
  fields: string[];
  /** What kind of value each field holds across the records (no values): shows how records link to each other. */
  shapes: string[];
}

export interface CheckContext {
  username: string | null;
  studentId: string | null;
  date: string;
  year: string;
}

const kindOf = (v: unknown): string => {
  if (v === null || v === undefined) return "empty";
  if (typeof v === "string") return v.trim() === "" ? "empty text" : v.startsWith("/api/") ? "address of another record" : "text";
  if (typeof v === "number") return "number";
  if (typeof v === "boolean") return "yes/no";
  if (Array.isArray(v)) return v.length ? "list" : "empty list";
  return `record (${Object.keys(v).filter((k) => !k.startsWith("@")).join(", ")})`;
};

/**
 * For each field, the kinds of value found across the records and how many records hold each kind,
 * e.g. "name: text ×3, empty text ×21" or "activity: address of another record ×24". Never a value.
 */
export function fieldShapes(items: unknown[]): string[] {
  const tally = new Map<string, Map<string, number>>();
  const add = (field: string, kind: string) => { const m = tally.get(field) ?? new Map<string, number>(); m.set(kind, (m.get(kind) ?? 0) + 1); tally.set(field, m); };
  for (const item of items) {
    if (typeof item !== "object" || item === null || Array.isArray(item)) { add("(item)", kindOf(item)); continue; }
    for (const [k, v] of Object.entries(item)) if (!k.startsWith("@")) add(k, kindOf(v));
  }
  return [...tally].map(([field, kinds]) => `${field}: ${[...kinds].map(([kind, n]) => `${kind} ×${n}`).join(", ")}`);
}

const ID_PREFS: Record<string, string[]> = {
  scanIn: ["dateId", "date", "id"],
  studentTeam: ["teamId", "id"],
  clipboardTeam: ["teamId", "id"],
};

type Fetcher = typeof fetchCore;
type ListState = { ok: true; list: unknown[] } | { ok: false; reason: string };

export async function runEndpointChecks(ctx: CheckContext, onResult: (r: CheckResult) => void, fetcher: Fetcher = fetchCore): Promise<CheckResult[]> {
  const lists: Record<string, ListState> = {};
  const out: CheckResult[] = [];
  // Collections first, so single-item endpoints can take a real id from them.
  const order = [...CORE_ENDPOINTS].toSorted((a, b) => Number(!a.collection) - Number(!b.collection));
  for (const ep of order) {
    let r: CheckResult;
    try {
      r = await checkOne(ep, ctx, lists, fetcher);
    } catch {
      r = { key: ep.key, path: ep.path, httpStatus: null, count: null, ms: 0, fields: [], shapes: [], status: "error", note: "The check itself failed." };
    }
    out.push(r);
    onResult(r);
  }
  return out;
}

/** Picks an id from a collection response, checking that it really is a list of records with an id field. */
export function pickId(state: ListState | undefined, from: string, prefer: string[]): { id: string } | { skip: string } | { invalid: string } {
  if (!state) return { skip: `${from} was not checked` };
  if (!state.ok) return { skip: `${from} failed (${state.reason}), so no id is available` };
  if (state.list.length === 0) return { skip: `${from} returned no records to take an id from` };
  const records = state.list.filter((x) => typeof x === "object" && x !== null && !Array.isArray(x));
  if (!records.length) return { invalid: `${from} items aren't records, so no id can be read` };
  for (const r of records) {
    const id = idOfItem(r, prefer);
    if (id && id.trim()) return { id };
  }
  return { invalid: `${from} records have no ${prefer.join("/")} field` };
}

export function classify(e: unknown): { status: CheckStatus; httpStatus: number | null; note: string } {
  if (!(e instanceof SbhsError)) return { status: "error", httpStatus: null, note: "Unexpected response shape or client error." };
  const s = e.status;
  if (e.detail) {
    const status: CheckStatus = s >= 500 ? "server" : "error";
    return { status, httpStatus: s >= 500 ? 200 : s, note: `${s >= 500 ? "200 with an SBHS crash page" : "Reply isn't JSON"}: ${e.detail}.` };
  }
  if (s === 0) return { status: "network", httpStatus: null, note: "No response: network failure or blocked by CORS." };
  if (s === 401) return { status: "auth", httpStatus: 401, note: "401: sign-in token refused (after one refresh)." };
  if (s === 403) return { status: "forbidden", httpStatus: 403, note: "403: signed in, but this endpoint isn't permitted (possibly a missing scope)." };
  if (s === 404) return { status: "not-found", httpStatus: 404, note: "404: not found." };
  if (s === 400 || s === 422) return { status: "invalid-id", httpStatus: s, note: `${s}: SBHS rejected a path value.` };
  if (s >= 500) return { status: "server", httpStatus: s, note: `${s}: SBHS server error (after retries).` };
  if (s >= 200 && s < 300) return { status: "error", httpStatus: s, note: "Reply wasn't readable JSON." };
  return { status: "error", httpStatus: s, note: `HTTP ${s}.` };
}

async function checkOne(ep: CoreEndpoint, ctx: CheckContext, lists: Record<string, ListState>, fetcher: Fetcher): Promise<CheckResult> {
  const base = { key: ep.key, path: ep.path, httpStatus: null, count: null, ms: 0, fields: [] as string[], shapes: [] as string[] };
  const values: Partial<Record<CoreParam, string>> = { date: ctx.date, schoolYear: ctx.year };
  if (ctx.username) values.username = ctx.username;
  if (ctx.studentId) values.studentId = ctx.studentId;

  if (ep.params.includes("studentId") && !ctx.studentId) return { ...base, status: "skipped", note: "Skipped: studentId couldn't be verified for this sign-in." };
  if (ep.params.includes("username") && !ctx.username) return { ...base, status: "skipped", note: "Skipped: the sign-in has no verified username." };

  let idFromCollection = false;
  if (ep.idFrom) {
    const picked = pickId(lists[ep.idFrom], ep.idFrom, ID_PREFS[ep.key] ?? ["id"]);
    if ("skip" in picked) return { ...base, status: "skipped", note: `Skipped: ${picked.skip}.` };
    if ("invalid" in picked) return { ...base, status: "invalid-id", note: `No valid id: ${picked.invalid}.` };
    for (const p of ["id", "dateId", "teamId"] as const) if (ep.params.includes(p)) values[p] = picked.id;
    idFromCollection = true;
  }

  const t = performance.now();
  try {
    const data = await fetcher(ep.key, values, {}, { endSessionOnRevoked: false });
    const ms = Math.round(performance.now() - t);
    const list = Array.isArray(data) ? data : itemsOf(data);
    if (ep.collection) {
      if (!list) {
        lists[ep.key] = { ok: false, reason: "reply wasn't a list" };
        const fields = typeof data === "object" && data !== null ? Object.keys(data) : [];
        return { ...base, ms, httpStatus: 200, fields, status: "error", note: "200, but the reply isn't a list." };
      }
      lists[ep.key] = { ok: true, list };
    }
    const first = list ? list[0] : data;
    const fields = typeof first === "object" && first !== null && !Array.isArray(first) ? Object.keys(first) : [];
    const count = list ? list.length : null;
    if (count === 0) return { ...base, ms, httpStatus: 200, count, fields, status: "empty", note: "200, empty collection." };
    if (!ep.collection && (data === null || data === undefined)) return { ...base, ms, httpStatus: 200, status: "empty", note: "200, empty reply." };
    return { ...base, ms, httpStatus: 200, count, fields, shapes: fieldShapes(list ?? [data]), status: "pass", note: count !== null ? `200, ${count} records.` : "200, record received." };
  } catch (e) {
    const ms = Math.round(performance.now() - t);
    const c = classify(e);
    if (ep.collection) lists[ep.key] = { ok: false, reason: c.httpStatus ? String(c.httpStatus) : c.status };
    const note = idFromCollection && c.status === "not-found" ? "404 for an id taken from its collection." : c.note;
    return { ...base, ms, httpStatus: c.httpStatus, status: c.status, note };
  }
}
