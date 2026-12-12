// SBHS Core API: one definition per endpoint (40 unique paths), all read-only GETs through sbhsGet.
// Response schemas were not supplied, so results are typed as unknown JSON and shown through
// the generic record helpers in ./records.ts; no field is invented.
import { isRecord } from "../record";
import { sbhsGet, type SbhsGetOptions } from "./client";
import { SBHS_CORE_API_BASE_URL } from "./config";

export type CoreGroup = "Administration" | "Assessments" | "Enrolments" | "Timetable" | "Attendance" | "Award Scheme" | "Clipboard";

const CORE_PARAMS = ["username", "studentId", "schoolYear", "date", "id", "dateId", "teamId"] as const;
export type CoreParam = (typeof CORE_PARAMS)[number];
const isCoreParam = (v: unknown): v is CoreParam => CORE_PARAMS.some((p) => p === v);

export interface CoreEndpoint {
  key: string;
  group: CoreGroup;
  /** Path template relative to the API base, e.g. "students/{studentId}/enrolments". */
  path: string;
  params: CoreParam[];
  /** True when the endpoint lists items rather than returning one. */
  collection: boolean;
  /** For a single-item endpoint: the collection whose items supply its {id}. */
  idFrom?: string;
}

const e = (key: string, group: CoreGroup, path: string, collection: boolean, idFrom?: string): CoreEndpoint => ({
  key, group, path, collection, ...(idFrom && { idFrom }),
  params: Array.from(path.matchAll(/\{(\w+)\}/g), (m) => m[1]).filter(isCoreParam),
});

export const CORE_ENDPOINTS: CoreEndpoint[] = [
  e("userAccount", "Administration", "sentral/user-accounts/{username}", false),
  e("classAssessments", "Assessments", "students/{studentId}/assessments/class-assessments", true),
  e("examinations", "Assessments", "students/{studentId}/assessments/examinations", true),
  e("enrolments", "Enrolments", "students/{studentId}/enrolments", true),
  e("enrolmentsYear", "Enrolments", "students/{studentId}/enrolments/{schoolYear}", true),
  e("studentTimetable", "Enrolments", "students/{studentId}/timetable", false),
  e("timetableDates", "Timetable", "students/{studentId}/timetable/dates", true),
  e("timetableDate", "Timetable", "students/{studentId}/timetable/dates/{date}", false),
  e("timetableClasses", "Timetable", "students/{studentId}/timetable/classes", true),
  e("schoolTimetableDate", "Timetable", "timetable/{date}", false),
  e("absenceReasons", "Attendance", "attendance/absence-reasons", true),
  e("absenceReason", "Attendance", "attendance/absence-reasons/{id}", false, "absenceReasons"),
  e("absences", "Attendance", "students/{studentId}/attendance/absences", true),
  e("absence", "Attendance", "students/{studentId}/attendance/absences/{id}", false, "absences"),
  e("scanIns", "Attendance", "students/{studentId}/attendance/scan-ins", true),
  e("scanIn", "Attendance", "students/{studentId}/attendance/scan-ins/{dateId}", false, "scanIns"),
  e("awards", "Award Scheme", "award-scheme/awards", true),
  e("award", "Award Scheme", "award-scheme/awards/{id}", false, "awards"),
  e("awardCategories", "Award Scheme", "award-scheme/categories", true),
  e("awardCategory", "Award Scheme", "award-scheme/categories/{id}", false, "awardCategories"),
  e("housePoints", "Award Scheme", "award-scheme/house-points", true),
  e("nominations", "Award Scheme", "award-scheme/nominations", true),
  e("nomination", "Award Scheme", "award-scheme/nominations/{id}", false, "nominations"),
  e("prizes", "Award Scheme", "award-scheme/prizes", true),
  e("prize", "Award Scheme", "award-scheme/prizes/{id}", false, "prizes"),
  e("studentAwards", "Award Scheme", "students/{studentId}/award-scheme/awards", true),
  e("studentBadges", "Award Scheme", "students/{studentId}/award-scheme/badges", true),
  e("studentDecorations", "Award Scheme", "students/{studentId}/award-scheme/decorations", true),
  e("studentPrizes", "Award Scheme", "students/{studentId}/award-scheme/prizes", true),
  e("studentRollover", "Award Scheme", "students/{studentId}/award-scheme/rollover", false),
  e("clipboardSessions", "Clipboard", "students/{studentId}/clipboard/sessions", true),
  e("clipboardActivities", "Clipboard", "clipboard/activities", true),
  e("clipboardActivity", "Clipboard", "clipboard/activities/{id}", false, "clipboardActivities"),
  e("clipboardDepartments", "Clipboard", "clipboard/departments", true),
  e("clipboardDepartment", "Clipboard", "clipboard/departments/{id}", false, "clipboardDepartments"),
  e("clipboardTeam", "Clipboard", "clipboard/teams/{id}", false, "studentTeams"),
  e("clipboardAttendance", "Clipboard", "students/{studentId}/clipboard/attendance", true),
  e("preExplainedAbsences", "Clipboard", "students/{studentId}/clipboard/pre-explained-absences", true),
  e("studentTeams", "Clipboard", "students/{studentId}/clipboard/teams", true),
  e("studentTeam", "Clipboard", "students/{studentId}/clipboard/teams/{teamId}", false, "studentTeams"),
];

export const coreEndpoint = (key: string): CoreEndpoint => {
  const found = CORE_ENDPOINTS.find((x) => x.key === key);
  if (!found) throw new Error(`Unknown SBHS endpoint ${key}`);
  return found;
};

/** Fills a path template; every value is URL-encoded and none may be missing or empty. */
export function buildCorePath(ep: CoreEndpoint, values: Partial<Record<CoreParam, string>>): string {
  return ep.path.replace(/\{(\w+)\}/g, (_, name: string) => {
    const v = isCoreParam(name) ? values[name] : undefined;
    if (v === undefined || v === "") throw new Error(`${ep.path} needs ${name}.`);
    return encodeURIComponent(v);
  });
}

/** Only SBHS Core addresses can receive the student's bearer token. */
export async function fetchIri(iri: string): Promise<unknown> {
  const url = new URL(iri, SBHS_CORE_API_BASE_URL);
  const base = new URL(SBHS_CORE_API_BASE_URL);
  if (url.origin !== base.origin || !url.pathname.startsWith(base.pathname) || url.username || url.password) {
    throw new Error("The linked record's address isn't on SBHS's Core API.");
  }
  return sbhsGet(url.toString(), {}, true, { base: SBHS_CORE_API_BASE_URL, accept: "application/ld+json" });
}

const pick = (v: unknown) => (typeof v === "string" && v ? v : null);

/**
 * The address of the next page, only when the response names one itself
 * (`next`, `links.next` or `meta.next`), on the same API host. No paging scheme is assumed.
 */
export function nextPageUrl(body: unknown, base: string): string | null {
  if (!isRecord(body)) return null;
  const o = body;
  const nested = (k: string) => {
    const inner = o[k];
    return isRecord(inner) ? pick(inner["next"]) : null;
  };
  const view = o["hydra:view"];
  const hydraView = isRecord(view) ? pick(view["hydra:next"]) : null;
  // The Core API (API Platform JSON-LD) names the next page in view.next.
  const raw = nested("view") ?? hydraView ?? pick(o["next"]) ?? nested("links") ?? nested("meta");
  if (!raw) return null;
  try {
    const url = new URL(raw, base);
    return url.origin === new URL(base).origin ? url.toString() : null;
  } catch {
    return null;
  }
}

/** The list inside a response: the array itself, or the array under member (Core API JSON-LD), hydra:member, data, items or results. */
export function itemsOf(body: unknown): unknown[] | null {
  if (Array.isArray(body)) return body;
  if (!isRecord(body)) return null;
  for (const k of ["member", "hydra:member", "data", "items", "results"]) {
    const list: unknown = body[k];
    if (Array.isArray(list)) return list;
  }
  return null;
}

const MAX_PAGES = 20;

/** Fetches one endpoint. Collections follow server-named next pages and are merged into one list. */
export async function fetchCore(key: string, values: Partial<Record<CoreParam, string>> = {}, query: Record<string, string> = {}, opts: SbhsGetOptions = {}): Promise<unknown> {
  const options: SbhsGetOptions = { ...opts, base: SBHS_CORE_API_BASE_URL, accept: "application/ld+json" };
  const ep = coreEndpoint(key);
  const path = buildCorePath(ep, values);
  const first = await sbhsGet(path, query, true, options);
  if (!ep.collection) return first;
  const list = itemsOf(first);
  if (!list) return first;
  const all = [...list];
  let next = nextPageUrl(first, SBHS_CORE_API_BASE_URL);
  const seen = new Set<string>();
  for (let i = 1; next && i < MAX_PAGES && !seen.has(next); i++) {
    seen.add(next);
    const page = await sbhsGet(next, {}, true, options);
    const items = itemsOf(page);
    if (!items) throw new Error(`A further page of ${ep.path} wasn't a list.`);
    all.push(...items);
    next = nextPageUrl(page, SBHS_CORE_API_BASE_URL);
  }
  return all;
}
