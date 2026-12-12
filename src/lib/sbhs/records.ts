// Generic reading of Core API JSON for display, without assuming a schema.
import { isRecord } from "../record";

export type Primitive = string | number | boolean | null;
export type FlatRecord = Record<string, Primitive>;

const primitive = (v: unknown): Primitive => (typeof v === "string" || typeof v === "number" || typeof v === "boolean" ? v : null);

/** Flattens one object into dotted keys of primitive values (arrays become counts). */
export function flatten(value: unknown, prefix = "", out: FlatRecord = {}, depth = 0): FlatRecord {
  if (Array.isArray(value)) {
    out[prefix || "items"] = `${value.length} item${value.length === 1 ? "" : "s"}`;
    return out;
  }
  if (!isRecord(value)) {
    out[prefix || "value"] = primitive(value);
    return out;
  }
  for (const [k, v] of Object.entries(value)) {
    if (k.startsWith("@")) continue; // JSON-LD metadata (@id, @type, @context), not record data
    const key = prefix ? `${prefix}.${k}` : k;
    if (v !== null && typeof v === "object" && !Array.isArray(v) && depth < 2) flatten(v, key, out, depth + 1);
    else if (Array.isArray(v)) out[key] = `${v.length} item${v.length === 1 ? "" : "s"}`;
    else out[key] = primitive(v);
  }
  return out;
}

/** Rows for a table: a list becomes one row per item, a single object one row. */
export function toRows(body: unknown): FlatRecord[] {
  if (Array.isArray(body)) return body.map((x) => flatten(x));
  if (body === null || body === undefined) return [];
  // A JSON-LD collection envelope: show its members, not the envelope.
  if (isRecord(body) && Array.isArray(body["member"])) return toRows(body["member"]);
  return [flatten(body)];
}

/** Column names across rows, in first-seen order, capped. */
export function columnsOf(rows: FlatRecord[], max = 8): string[] {
  const seen: string[] = [];
  for (const r of rows) for (const k of Object.keys(r)) if (!seen.includes(k)) seen.push(k);
  return seen.slice(0, max);
}

/** The value of an item's own "id" (or "<name>Id"/"dateId"/"teamId") field, for single-item lookups. */
export function idOfItem(item: unknown, prefer: string[] = ["id"]): string | null {
  if (!isRecord(item)) return null;
  const o = item;
  for (const k of prefer) {
    const v = o[k];
    if ((typeof v === "string" && v) || typeof v === "number") return String(v);
  }
  return null;
}
