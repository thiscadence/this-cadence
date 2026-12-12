// Student-facing projections use only the fields in SBHS Core's OpenAPI schemas.
import { isRecord } from "./record";
import { itemsOf } from "./sbhs/core";
import { SCHOOL_TZ, addDays, formatTime, fullDate, shortDate, sydneyParts } from "./time";
import type { SchoolEvent } from "./types";

export type DisplayView = "sessions" | "clipboardAttendance" | "absences" | "scans" | "classes" | "awards" | "nominations" | "prizes" | "preAbsences";
export const object = (v: unknown): Record<string, unknown> => (isRecord(v) ? v : {});
const text = (v: unknown): string => typeof v === "string" || typeof v === "number" ? String(v) : "";
export const nameOf = (v: unknown): string => text(object(v)["name"]);
export function records(data: unknown): Record<string, unknown>[] {
  const list = itemsOf(data);
  if (!list) throw new Error("SBHS did not return the expected collection.");
  return list.map(object);
}
/** Offset timestamps are instants; unzoned values are Sydney wall times, not the device timezone. */
export function localStamp(value: unknown): { date: string; time: string } {
  const raw = text(value);
  if (!/^\d{4}-\d{2}-\d{2}/.test(raw)) return { date: "", time: "" };
  if (/[zZ]$|[+-]\d{2}:?\d{2}$/.test(raw)) {
    const d = new Date(raw);
    if (!Number.isFinite(d.getTime())) return { date: "", time: "" };
    const s = sydneyParts(d);
    return { date: s.date, time: `${String(Math.floor(s.seconds / 3600)).padStart(2, "0")}:${String(Math.floor(s.seconds % 3600 / 60)).padStart(2, "0")}` };
  }
  return { date: raw.slice(0, 10), time: raw.length >= 16 ? raw.slice(11, 16) : "" };
}
/**
 * The exact moment SBHS recorded, in Sydney local time with seconds: "27 November 2026, 3:42:07 pm".
 * Offset timestamps are converted to Sydney; unzoned values are already Sydney wall times. "" when SBHS sends none.
 */
export function exactStamp(value: unknown): string {
  const raw = text(value);
  if (!/^\d{4}-\d{2}-\d{2}/.test(raw)) return "";
  if (/[zZ]$|[+-]\d{2}:?\d{2}$/.test(raw)) {
    const d = new Date(raw);
    if (!Number.isFinite(d.getTime())) return "";
    const time = new Intl.DateTimeFormat("en-AU", { timeZone: SCHOOL_TZ, hour: "numeric", minute: "2-digit", second: "2-digit", hour12: true }).format(d);
    return `${fullDate(sydneyParts(d).date)}, ${time.replace(/\u202f|\u00a0/g, " ").toLowerCase()}`;
  }
  const m = /T(\d{2}):(\d{2})(?::(\d{2}))?/.exec(raw);
  if (!m) return fullDate(raw.slice(0, 10));
  const h = Number(m[1]);
  return `${fullDate(raw.slice(0, 10))}, ${h % 12 === 0 ? 12 : h % 12}:${m[2]}:${m[3] ?? "00"} ${h >= 12 ? "pm" : "am"}`;
}
/**
 * The exact time of day SBHS recorded, in Sydney: "9:21:07.482 am". Seconds and fractions of a second appear
 * only when SBHS sent them; nothing is padded or rounded.
 */
const two = (n: number) => String(n).padStart(2, "0");
export function exactTime(value: unknown): string {
  const raw = text(value);
  const m = /^\d{4}-\d{2}-\d{2}[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?/.exec(raw);
  if (!m) return "";
  let h = Number(m[1]), min = m[2] ?? "00", sec = m[3];
  if (/[zZ]$|[+-]\d{2}:?\d{2}$/.test(raw)) {
    const d = new Date(raw);
    if (!Number.isFinite(d.getTime())) return "";
    const s = sydneyParts(d).seconds;
    h = Math.floor(s / 3600);
    min = two(Math.floor((s % 3600) / 60));
    if (sec !== undefined) sec = two(s % 60);
  }
  const seconds = sec === undefined ? "" : `:${sec}${m[4] ? `.${m[4]}` : ""}`;
  return `${h % 12 === 0 ? 12 : h % 12}:${min}${seconds} ${h >= 12 ? "pm" : "am"}`;
}
/** Device codes such as "Z8137B102" identify a scanner to SBHS's systems; they are never shown as its name. */
const DEVICE_CODE = /^(?=.*\d)[A-Z0-9_-]{6,}$/;
const readable = (v: unknown): string => { const s = text(v).trim(); return s && !DEVICE_CODE.test(s) ? s : ""; };
/**
 * The scanner's name from an attendance/scan-in: its kiosk's location and description, else a kiosk name that
 * is a name rather than a device code. "" when SBHS sends none.
 */
export function scannerName(r: Record<string, unknown>): string {
  const kiosk = object(r["kiosk"]);
  const location = readable(kiosk["location"]), description = readable(kiosk["description"]);
  if (location || description) return location && description && description.toLowerCase() !== location.toLowerCase() ? `${location} (${description})` : location || description;
  return readable(kiosk["kioskName"]) || readable(r["kioskName"]);
}
export const NO_SCANNER_NAME = "Scanner name not supplied by SBHS";
export function when(v: unknown): string {
  const s = localStamp(v);
  return s.date ? `${shortDate(s.date)}${s.time ? ` at ${formatTime(s.time)}` : ""}` : "—";
}
export function sessionEvents(data: unknown): SchoolEvent[] {
  return records(data).flatMap((r, i) => {
    const start = localStamp(r["startDateTime"]), end = localStamp(r["endDateTime"]);
    const title = text(r["title"]) || nameOf(r["activity"]);
    if (!start.date || !title) throw new Error("A Clipboard session is missing its title or start date.");
    const out: SchoolEvent[] = [];
    for (let date = start.date; date <= (end.date || start.date); date = addDays(date, 1)) {
      const sameDay = date === start.date && end.date === start.date && start.time && end.time > start.time;
      out.push({ id: `clipboard-${text(r["id"]) || i}-${date}`, date, time: date === start.date ? start.time : "", ...(sameDay ? { end: end.time } : {}), title, detail: nameOf(r["activity"]), type: "clipboard" });
    }
    return out;
  });
}
/** A time of day in Sydney ("10:55") from a timestamp or a bare time; empty when SBHS sends none. */
function clock(v: unknown): string {
  const raw = text(v);
  return /^\d{2}:\d{2}/.test(raw) ? raw.slice(0, 5) : localStamp(raw).time;
}
/** The last part of an API address such as "/api/core/clipboard/teams/12". */
const idFromIri = (v: unknown): string => {
  if (typeof v !== "string") return "";
  try {
    const path = new URL(v, "https://api.sbhs.net.au/api/core/").pathname;
    // A `.well-known/genid` address is a placeholder, not a record address: it carries no id.
    return path.includes("/.well-known/genid/") ? "" : decodeURIComponent(path.split("/").filter(Boolean).pop() ?? "");
  } catch { return ""; }
};
/** "Part day" or "Whole day" from SBHS's absence type; any other wording is shown as SBHS wrote it. */
export function absenceLabel(type: unknown, extended: unknown): string {
  for (const raw of [text(type), text(extended)]) {
    const t = raw.toLowerCase();
    if (/part/.test(t)) return "Part day";
    if (/whole|full|all[ _-]?day/.test(t)) return "Whole day";
  }
  const raw = (text(extended) || text(type)).replace(/[_-]+/g, " ").trim();
  return raw ? raw.charAt(0).toUpperCase() + raw.slice(1) : "";
}
/** The points category an award counts towards: sent with the award, or looked up by id in SBHS's category list. */
function awardCategory(award: unknown, names: Record<string, string>): string {
  const c = object(award)["category"];
  if (typeof c === "string") return names[idFromIri(c)] ?? "";
  return text(object(c)["name"]) || names[text(object(c)["id"])] || "";
}
/**
 * The award an issued award points to. SBHS sends it inside the issued award; where it sends only the
 * award's address or leaves out its points, the same award (matched by id) is read from SBHS's award list.
 */
function awardRecord(award: unknown, byId: Record<string, Record<string, unknown>>): Record<string, unknown> {
  if (typeof award === "string") return byId[idFromIri(award)] ?? {};
  const own = object(award), listed = byId[text(own["id"]) || idFromIri(own["@id"])];
  return listed ? { ...listed, ...Object.fromEntries(Object.entries(own).filter(([, v]) => v !== null && v !== "")) } : own;
}
/** The exact points SBHS records on the award; empty when it records none (never worked out here). */
const awardPoints = (award: Record<string, unknown>): string => (typeof award["points"] === "number" && Number.isFinite(award["points"]) ? String(award["points"]) : "");
/** SBHS's award list (award-scheme/awards) by award id. */
export function awardsById(data: unknown): Record<string, Record<string, unknown>> {
  const out: Record<string, Record<string, unknown>> = {};
  for (const r of records(data)) { const id = text(r["id"]) || idFromIri(r["@id"]); if (id) out[id] = r; }
  return out;
}
/** True when some issued award doesn't carry its own name, category or points, so SBHS's award list is needed. */
export function awardsNeedList(data: unknown): boolean {
  return records(data).some((r) => {
    const a = r["award"];
    if (typeof a === "string") return true;
    const o = object(a);
    return !nameOf(o) || typeof o["points"] !== "number" || o["category"] === undefined || o["category"] === null;
  });
}
/** Absence reasons that are timetable arrangements rather than a reason for being away; the row stays, the reason is left empty. */
const HIDDEN_REASONS = new Set(["flexible"]);
/** Flexible Late is a timetable arrangement, not an absence: those records are left out altogether. */
export function isFlexibleLate(r: Record<string, unknown>): boolean {
  const reason = object(r["reason"]);
  const reasons = [text(reason["description"]), text(reason["code"])].map((v) => v.trim());
  const types = [text(r["type"]), text(r["typeExtended"])].map((v) => v.trim());
  if ([...reasons, ...types].some((v) => /^flex(i|ible)?[ _-]?late$/i.test(v))) return true;
  // A late arrival whose reason SBHS records as Flexible is the authorised Flexible Late.
  return types.some((v) => /\blate\b/i.test(v)) && reasons.some((v) => /^flex(i|ible)?$/i.test(v));
}
/**
 * Timetable entries that are administration rather than a subject the student is enrolled in:
 * the year adviser group ("7YA EFM — Year Adviser") and roll call ("RC 7E — Roll Call RC").
 */
export function isAdministrativeClass(r: Record<string, unknown>): boolean {
  const code = text(r["classCode"]).trim(), course = text(r["courseName"]).trim();
  return /^year advis[eo]r/i.test(course) || /^roll call/i.test(course) || /^RC\b/i.test(code) || /^\d{1,2}YA\b/i.test(code);
}
/** The subjects a student is enrolled in, from SBHS's timetable classes: course names, without administrative entries. */
export function enrolledSubjects(data: unknown): string[] {
  const names = records(data).filter((r) => !isAdministrativeClass(r)).map((r) => text(r["courseName"]).trim() || text(r["classCode"]).trim()).filter(Boolean);
  return [...new Set(names)].toSorted((a, b) => a.localeCompare(b));
}
const absenceReason = (v: unknown): string => { const d = text(object(v)["description"]).trim(); return HIDDEN_REASONS.has(d.toLowerCase()) ? "" : d; };
const stampKey = (v: unknown) => { const s = localStamp(v); return s.date ? `${s.date}T${s.time}` : ""; };
/** Lists that read newest first, and the timestamp each one is ordered by. */
const NEWEST_FIRST: Partial<Record<DisplayView, (r: Record<string, unknown>) => string>> = {
  awards: (r) => stampKey(r["date"]),
  absences: (r) => stampKey(r["date"]),
  scans: (r) => stampKey(r["timestamp"]),
  clipboardAttendance: (r) => stampKey(object(r["session"])["startDateTime"]) || stampKey(object(r["roll"])["timeMarked"]),
};
/** "Yes" or "No" only when SBHS sent a true/false value; otherwise empty. */
const yesNo = (v: unknown): string => (v === true ? "Yes" : v === false ? "No" : "");
export function displayRows(data: unknown, view: DisplayView, ctx: { categoryNames?: Record<string, string>; awards?: Record<string, Record<string, unknown>> } = {}): Record<string, string>[] {
  const order = NEWEST_FIRST[view];
  const list = order ? [...records(data)].toSorted((a, b) => order(b).localeCompare(order(a))) : records(data);
  return list.flatMap((r): Record<string, string>[] => {
    switch (view) {
      case "sessions": return [{ "Session": text(r["title"]) || nameOf(r["activity"]), "Starts": when(r["startDateTime"]), "Ends": when(r["endDateTime"]) }];
      // One row per attendance record: the activity, the session it was for, and exactly when the roll was marked.
      case "clipboardAttendance": {
        const session = object(r["session"]), roll = object(r["roll"]);
        const start = localStamp(session["startDateTime"]), end = localStamp(session["endDateTime"]);
        const title = text(session["title"]).trim(), activity = nameOf(session["activity"]).trim() || nameOf(object(r["team"])["activity"]).trim();
        const team = text(object(r["team"])["name"]).trim();
        const times = start.time ? `, ${formatTime(start.time)}${end.time && end.date === start.date ? ` – ${formatTime(end.time)}` : ""}` : "";
        const marked = exactStamp(roll["timeMarked"]), edited = exactStamp(roll["timeEdited"]), updated = exactStamp(r["updatedTimestamp"]);
        return [{
          "Activity": activity,
          "Session": [title && title !== activity ? title : "", team && team !== title ? team : ""].filter(Boolean).join(" · "),
          "Session time": start.date ? `${fullDate(start.date)}${times}` : "",
          // roll.timeMarked is when the roll was marked. Without it, the record's own updatedTimestamp is shown, labelled as such.
          "Marked": marked ? `${marked}${edited && edited !== marked ? ` (edited ${edited})` : ""}` : updated ? `Record last updated ${updated}` : "",
          "Attendance": r["absent"] === true ? (r["explained"] === true ? "Absent (explained)" : "Absent") : r["absent"] === false ? "Present" : "",
        }];
      }
      case "scans": return [{ "When scanned": when(r["timestamp"]), "Scanner": scannerName(r) || NO_SCANNER_NAME }];
      case "absences": {
        if (isFlexibleLate(r)) return [];
        const date = localStamp(r["date"]).date, from = clock(r["timeStart"]), until = clock(r["timeEnd"]);
        return [{
          "Date": date ? fullDate(date) : "",
          "Type": absenceLabel(r["type"], r["typeExtended"]),
          "Times": from && until && from !== until ? `${from}–${until}` : "",
          "Reason": absenceReason(r["reason"]),
        }];
      }
      case "classes": return isAdministrativeClass(r) ? [] : [{ "Class Code": text(r["classCode"]), "Course Name": text(r["courseName"]), "Year Group": text(r["yearGroup"]), "Faculty": text(r["faculty"]) }];
      case "awards": {
        const date = localStamp(r["date"]).date, award = awardRecord(r["award"], ctx.awards ?? {});
        return [{ "Date": date ? fullDate(date) : "", "Award": nameOf(award), "Points category": awardCategory(award, ctx.categoryNames ?? {}), "Points": awardPoints(award) }];
      }
      case "nominations": { const name = nameOf(r["nomination"]); return name ? [{ "Year": localStamp(r["date"]).date.slice(0, 4) || "Year not given", "Nomination": name }] : []; }
      case "prizes": return [{ "Date": when(r["date"]), "Prize": nameOf(r["prize"]) }];
      case "preAbsences": return [{ "From": when(r["startDateTime"]), "Until": when(r["endDateTime"]), "Reason": text(r["reason"]), "Away from school": yesNo(r["isAbsenceFromSchool"]), "Explained": yesNo(r["isExplained"]) }];
    }
  });
}
/** A colour SBHS sent that a browser can draw (hex or a plain colour name); anything else is ignored. */
function cssColour(v: unknown): string | null {
  const raw = text(v).trim();
  if (/^#?([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(raw)) return raw.startsWith("#") ? raw : `#${raw}`;
  return /^[a-z]{3,20}$/i.test(raw) ? raw.toLowerCase() : null;
}
/** One year's house totals, highest first, each with the colour SBHS gives the house. */
export function housePoints(data: unknown, year: string): { name: string; points: number; colour: string | null }[] {
  return records(data).filter((r) => String(r["context"]) === year).map((r) => {
    if (typeof r["points"] !== "number" || !nameOf(r)) throw new Error("House points are missing a house name or numerical points.");
    return { name: nameOf(r), points: r["points"], colour: cssColour(r["color"]) };
  }).toSorted((a, b) => b.points - a.points);
}
export const refId = (v: unknown): string => (typeof v === "string" ? idFromIri(v) : text(object(v)["id"]) || idFromIri(object(v)["@id"]));
/** SBHS's Clipboard activities by id, each with its name and the department it belongs to. */
export function activitiesById(data: unknown): Record<string, { name: string; department: string; departmentId: string }> {
  const out: Record<string, { name: string; department: string; departmentId: string }> = {};
  for (const r of records(data)) {
    const id = text(r["id"]) || idFromIri(r["@id"]);
    if (id) out[id] = { name: text(r["name"]).trim(), department: nameOf(r["department"]).trim(), departmentId: refId(r["department"]) };
  }
  return out;
}
/** The earliest scan-in SBHS recorded on one Sydney date. Null when there is none; nothing is filled in. */
export function firstScanIn(data: unknown, date: string): { time: string; exact: string; kiosk: string; response: string } | null {
  let first: { time: string; exact: string; kiosk: string; response: string } | null = null;
  let firstKey = "";
  for (const r of records(data)) {
    const at = localStamp(r["timestamp"]);
    if (at.date !== date || !at.time) continue;
    const key = text(r["timestamp"]);
    if (first && (at.time > first.time || (at.time === first.time && key >= firstKey))) continue;
    const response = Array.isArray(r["response"]) ? r["response"].map(text).filter(Boolean).join(", ") : "";
    first = { time: at.time, exact: exactTime(r["timestamp"]), kiosk: scannerName(r), response };
    firstKey = key;
  }
  return first;
}
export interface IssuedAward { name: string; date: string; nomination: string }
/** Issued awards, badges and decorations share one shape; rows without an award name are left out. */
export function issuedAwards(data: unknown): IssuedAward[] {
  return records(data).flatMap((r) => {
    const name = nameOf(r["award"]);
    return name ? [{ name, date: localStamp(r["date"]).date, nomination: nameOf(r["nomination"]) }] : [];
  });
}
export interface IssuedPrize { name: string; date: string; nominationsRequired: number | null }
export function issuedPrizes(data: unknown): IssuedPrize[] {
  return records(data).flatMap((r) => {
    const prize = object(r["prize"]), name = nameOf(prize), needed = prize["nominationsRequired"];
    return name ? [{ name, date: localStamp(r["date"]).date, nominationsRequired: typeof needed === "number" ? needed : null }] : [];
  });
}
/** The nomination count SBHS carried over, only when it sends a whole number. */
export function rolloverNominations(data: unknown): number | null {
  const n = object(data)["nominationCount"];
  return typeof n === "number" && Number.isInteger(n) && n >= 0 ? n : null;
}
/** SBHS's award categories, as id to name. */
export function categoryNamesById(data: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  for (const r of records(data)) { const id = text(r["id"]), name = text(r["name"]); if (id && name) out[id] = name; }
  return out;
}

// ---- Award scheme records, with the field names of SBHS Core's OpenAPI schemas ----

/** award-scheme/category: id, name, group, archived, type. */
export interface SchemeCategory { id: string; name: string; group: number | null; type: string; archived: boolean }
/** award-scheme/award: id, name, points, category, tier, archived. */
export interface SchemeAward { id: string; name: string; points: number | null; category: SchemeCategory | null; tier: number | null; archived: boolean }
/** award-scheme/nomination: the rule for one nomination: points required in a category group (`fromGroup`). */
export interface NominationRule { id: string; name: string; fromGroup: number | null; pointsRequired: number | null; tier: number | null; category: SchemeCategory | null }
/** award-scheme/issued-award: one award SBHS issued to the student. `nomination` is set only when the issued award is a nomination. */
export interface IssuedRecord { id: string; date: string; award: SchemeAward | null; nomination: NominationRule | null }
/** award-scheme/prize: id, tier, name, nominationsRequired. */
export interface PrizeRule { id: string; name: string; tier: number | null; nominationsRequired: number | null }

const int = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

function schemeCategory(raw: unknown, categories: Record<string, SchemeCategory>): SchemeCategory | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === "string") return categories[idFromIri(raw)] ?? null;
  const o = object(raw), id = refId(o), listed = categories[id];
  const name = text(o["name"]).trim();
  if (!name && !id) return null;
  return { id, name: name || listed?.name || "", group: int(o["group"]) ?? listed?.group ?? null, type: text(o["type"]) || listed?.type || "", archived: o["archived"] === true };
}
/** SBHS's award categories (award-scheme/categories) by id. */
export function schemeCategories(data: unknown): Record<string, SchemeCategory> {
  const out: Record<string, SchemeCategory> = {};
  for (const r of records(data)) { const c = schemeCategory(r, {}); if (c?.id) out[c.id] = c; }
  return out;
}
function schemeAward(raw: unknown, awards: Record<string, SchemeAward>, categories: Record<string, SchemeCategory>): SchemeAward | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === "string") return awards[idFromIri(raw)] ?? null;
  const o = object(raw), id = refId(o), listed = awards[id];
  return {
    id,
    name: text(o["name"]).trim() || listed?.name || "",
    points: int(o["points"]) ?? listed?.points ?? null,
    category: schemeCategory(o["category"], categories) ?? listed?.category ?? null,
    tier: int(o["tier"]) ?? listed?.tier ?? null,
    archived: o["archived"] === true,
  };
}
/** SBHS's award list (award-scheme/awards) as typed awards, in the order SBHS sends them. */
export function schemeAwards(data: unknown, categories: Record<string, SchemeCategory> = {}): SchemeAward[] {
  return records(data).flatMap((r) => { const a = schemeAward(r, {}, categories); return a && a.name ? [a] : []; });
}
function nominationRule(raw: unknown, rules: Record<string, NominationRule>, categories: Record<string, SchemeCategory>): NominationRule | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === "string") return rules[idFromIri(raw)] ?? { id: idFromIri(raw), name: "", fromGroup: null, pointsRequired: null, tier: null, category: null };
  const o = object(raw), id = refId(o), listed = rules[id];
  return {
    id,
    name: text(o["name"]).trim() || listed?.name || "",
    fromGroup: int(o["fromGroup"]) ?? listed?.fromGroup ?? null,
    pointsRequired: int(o["pointsRequired"]) ?? listed?.pointsRequired ?? null,
    tier: int(o["tier"]) ?? listed?.tier ?? null,
    category: schemeCategory(o["category"], categories) ?? listed?.category ?? null,
  };
}
/** SBHS's nomination rules (award-scheme/nominations). */
export function nominationRules(data: unknown, categories: Record<string, SchemeCategory> = {}): NominationRule[] {
  return records(data).flatMap((r) => { const n = nominationRule(r, {}, categories); return n ? [n] : []; });
}
/**
 * The student's issued awards (students/{studentId}/award-scheme/awards), newest first. Linked records sent
 * as addresses are completed from SBHS's own lists (matched by id); nothing else is filled in.
 */
export function issuedRecords(data: unknown, ctx: { awards?: SchemeAward[]; rules?: NominationRule[]; categories?: Record<string, SchemeCategory> } = {}): IssuedRecord[] {
  const awards = Object.fromEntries((ctx.awards ?? []).map((a) => [a.id, a]));
  const rules = Object.fromEntries((ctx.rules ?? []).map((n) => [n.id, n]));
  return records(data).map((r, i): IssuedRecord => ({
    id: text(r["id"]) || `row-${i}`,
    date: localStamp(r["date"]).date,
    award: schemeAward(r["award"], awards, ctx.categories ?? {}),
    nomination: nominationRule(r["nomination"], rules, ctx.categories ?? {}),
  })).toSorted((a, b) => b.date.localeCompare(a.date));
}
/** SBHS's prize list (award-scheme/prizes), lowest requirement first. */
export function prizeRules(data: unknown): PrizeRule[] {
  return records(data).flatMap((r): PrizeRule[] => {
    const name = text(r["name"]).trim();
    return name ? [{ id: text(r["id"]), name, tier: int(r["tier"]), nominationsRequired: int(r["nominationsRequired"]) }] : [];
  }).toSorted((a, b) => (a.nominationsRequired ?? Infinity) - (b.nominationsRequired ?? Infinity) || (a.tier ?? 0) - (b.tier ?? 0));
}
