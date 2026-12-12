// Hooks for the SBHS Core API. Responses stay in this browser's memory only.
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";

import { identityStore } from "./sbhs/auth";
import { assessmentEvents, classAssessments, examinations, mergeAssessments, type Assessment } from "./assessments";
import { datedClasses, subjectsByCode, type DatedClass } from "./next-class";
import { sbhsGet } from "./sbhs/client";
import { addDays, useToday } from "./time";
import type { SchoolEvent } from "./types";
import { coreEndpoint, fetchCore, type CoreParam } from "./sbhs/core";
import { activitiesNeeded, fillActivities } from "./clipboard-activities";
import { resolveStudentId, usernameFromClaims, type StudentIdResult } from "./sbhs/student-id";
import { useConnected } from "./school-data";

import { buildScheme, type Scheme } from "./awards";
import {
  activitiesById, enrolledSubjects, firstScanIn, issuedAwards, issuedPrizes, issuedRecords, nominationRules, prizeRules,
  rolloverNominations, schemeAwards, schemeCategories, sessionEvents,
  type IssuedAward, type NominationRule, type SchemeAward, type SchemeCategory,
} from "./student-display";
import type { ScanIn } from "./timetable";

const HOUR = 3_600_000;

function useMounted() {
  const [m, setM] = useState(false);
  useEffect(() => setM(true), []);
  return m;
}

/** True when real SBHS data can be requested: signed in. */
export function useLive(): boolean {
  const connected = useConnected();
  const mounted = useMounted();
  return mounted && connected;
}

export function useIdentity() {
  return identityStore.use();
}

/** Core API query; runs only while signed in and once every path value is known. */
export function useCore(key: string, values: Partial<Record<CoreParam, string>> = {}, options: { enabled?: boolean; staleTime?: number; query?: Record<string, string> } = {}) {
  const live = useLive();
  const ep = coreEndpoint(key);
  const ready = ep.params.every((p) => !!values[p]);
  return useQuery({
    queryKey: ["sbhs", "core", key, values, options.query ?? {}] as const,
    queryFn: () => fetchCore(key, values, options.query),
    enabled: live && ready && (options.enabled ?? true),
    staleTime: options.staleTime ?? 15 * 60_000,
    retry: false,
    refetchOnWindowFocus: false,
  });
}

/** The signed-in student's Sentral account and the studentId resolved from verified data. */
export function useStudent(): { studentId: string | null; result: StudentIdResult; username: string | null; account: ReturnType<typeof useCore> } {
  const identity = useIdentity();
  const claims = identity?.claims ?? {};
  const username = usernameFromClaims(claims);
  const account = useCore("userAccount", username ? { username } : {}, { staleTime: HOUR });
  const live = useLive();
  // Only the explicit studentId field is kept from userinfo; the rest of the reply is dropped here.
  const userinfo = useQuery({
    queryKey: ["sbhs", "userinfo-student-id"] as const,
    queryFn: async () => {
      const id = resolveStudentId({}, undefined, await sbhsGet("details/userinfo.json", {}, true));
      return id.status === "resolved" ? { studentId: id.studentId } : null;
    },
    enabled: live,
    staleTime: HOUR,
    retry: false,
    refetchOnWindowFocus: false,
  });
  let result = resolveStudentId(claims, account.data, userinfo.data ?? undefined);
  if (result.status === "unresolved" && userinfo.isPending && userinfo.fetchStatus !== "idle") {
    result = { status: "unresolved", reason: "Your SBHS student details haven't loaded yet." };
  } else if (result.status === "unresolved" && account.error) {
    result = { status: "unresolved", reason: `Your SBHS account details couldn't be loaded: ${account.error.message}` };
  }
  if (identity?.status === "missing" && result.status === "unresolved") {
    result = { status: "unresolved", reason: "This sign-in didn't include a verified SBHS identity. Log out and sign in again." };
  }
  return { studentId: result.status === "resolved" ? result.studentId : null, result, username, account };
}

/** A student-specific endpoint; waits for the studentId. */
export function useStudentCore(key: string, studentId: string | null, extra: Partial<Record<CoreParam, string>> = {}) {
  return useCore(key, studentId ? { studentId, ...extra } : extra);
}

/**
 * Clipboard records whose activity arrived as an address or without a name, completed from clipboard/activities
 * (requested only then). Until that list answers, and if it fails, the records are returned as SBHS sent them.
 */
export function useWithActivities(data: unknown): unknown {
  const needed = useMemo(() => read(data, activitiesNeeded) ?? false, [data]);
  const activitiesQ = useCore("clipboardActivities", {}, { enabled: needed, staleTime: HOUR });
  return useMemo(() => {
    const names = needed ? read(activitiesQ.data, activitiesById) : null;
    return names ? fillActivities(data, names) : data;
  }, [data, needed, activitiesQ.data]);
}

/** Shared Clipboard collection for Calendar, My Day and the Clipboard page. */
export function useClipboardEvents() {
  const { studentId, result } = useStudent();
  const q = useStudentCore("clipboardSessions", studentId);
  const filled = useWithActivities(q.data);
  let data: import("./types").SchoolEvent[] | undefined;
  let error = q.error;
  if (filled !== undefined) {
    try { data = sessionEvents(filled); } catch (e) { error = e instanceof Error ? e : new Error("Clipboard sessions could not be read."); }
  }
  return { ...q, data, error, studentId, result };
}

/** Reads a loaded reply; null while it hasn't loaded or when SBHS sent a shape that can't be read. */
function read<T>(data: unknown, fn: (d: unknown) => T): T | null {
  if (data === undefined) return null;
  try { return fn(data); } catch { return null; }
}

/** The first scan-in SBHS recorded on `date`, from the same list the Attendance page loads. Null when there is none. */
export function useFirstScanIn(date: string | null): ScanIn | null {
  const { studentId } = useStudent();
  const q = useStudentCore("scanIns", studentId);
  return useMemo(() => (date ? read(q.data, (d) => firstScanIn(d, date)) : null), [q.data, date]);
}

/**
 * The subjects the student can file homework under: SBHS's timetable classes for the signed-in student
 * (students/{studentId}/timetable/classes, without administrative entries).
 */
export function useEnrolledSubjects(): { subjects: string[]; loading: boolean; error: Error | null } {
  const live = useLive();
  const { studentId } = useStudent();
  const classes = useStudentCore("timetableClasses", studentId);
  return useMemo(() => {
    const subjects = read(classes.data, enrolledSubjects);
    return { subjects: subjects ?? [], loading: live && classes.data === undefined && !classes.error, error: classes.error ?? (classes.data !== undefined && subjects === null ? new Error("SBHS's class list could not be read.") : null) };
  }, [live, classes.data, classes.error]);
}

/** The student's dated classes for the next four weeks, loaded only while enabled. */
export function useUpcomingClasses(enabled: boolean): { classes: DatedClass[] | null; error: Error | null; loading: boolean } {
  const live = useLive();
  const today = useToday();
  const { studentId } = useStudent();
  const until = today ? addDays(today, 28) : "";
  const datesQ = useCore("timetableDates", studentId ? { studentId } : {}, { enabled: enabled && !!today, query: { "date[after]": today ?? "", "date[before]": until } });
  const classesQ = useStudentCore("timetableClasses", studentId);
  return useMemo(() => {
    if (!live) return { classes: null, error: null, loading: false };
    const classes = read(datesQ.data, (d) => datedClasses(d, read(classesQ.data, subjectsByCode) ?? {}));
    const error = datesQ.error ?? classesQ.error ?? (datesQ.data !== undefined && classes === null ? new Error("SBHS's timetable days could not be read.") : null);
    return { classes, error, loading: classes === null && !error };
  }, [live, datesQ.data, datesQ.error, classesQ.data, classesQ.error]);
}

export interface AssessmentList {
  /** Null until both SBHS lists have answered (or failed). */
  items: Assessment[] | null;
  events: SchoolEvent[];
  /** Which list didn't load, in the student's words. */
  problems: string[];
  loading: boolean;
  refetch: () => void;
}

/** Class assessments and examinations from SBHS, merged into one list without repeats. Signed-in students only. */
export function useAssessments(): AssessmentList & { studentId: string | null; result: StudentIdResult } {
  const { studentId, result } = useStudent();
  const aQ = useStudentCore("classAssessments", studentId);
  const eQ = useStudentCore("examinations", studentId);
  return useMemo(() => {
    const refetch = () => { void aQ.refetch(); void eQ.refetch(); };
    const a = read(aQ.data, classAssessments), e = read(eQ.data, examinations);
    const aDone = aQ.data !== undefined || !!aQ.error, eDone = eQ.data !== undefined || !!eQ.error;
    const problems = [
      aQ.error ? `Class assessments didn't load: ${aQ.error.message}` : aQ.data !== undefined && a === null ? "SBHS's class assessments could not be read." : "",
      eQ.error ? `Examinations didn't load: ${eQ.error.message}` : eQ.data !== undefined && e === null ? "SBHS's examinations could not be read." : "",
    ].filter(Boolean);
    const items = aDone && eDone ? mergeAssessments(a ?? [], e ?? []) : null;
    return { items, events: items ? assessmentEvents(items) : [], problems, loading: !!studentId && !(aDone && eDone), refetch, studentId, result };
  }, [aQ, eQ, studentId, result]);
}

export interface AwardScheme {
  /** True when this comes from SBHS (signed in). */
  live: boolean;
  /** Null until the records the sums need have loaded. */
  scheme: Scheme | null;
  /** SBHS's nomination rules, for the plan's projections. */
  rules: NominationRule[];
  error: Error | null;
  loading: boolean;
  badges: IssuedAward[] | null;
  decorations: IssuedAward[] | null;
  refetch: () => void;
}

/**
 * The student's award scheme, from SBHS's own records: issued awards, nomination rules, categories, the prize
 * list, issued prizes and the carried-over nomination count. `details` adds badges and decorations (Awards page only).
 */
export function useAwardScheme(details = false): AwardScheme {
  const live = useLive();
  const { studentId } = useStudent();
  const values = studentId ? { studentId } : {};
  const issuedQ = useCore("studentAwards", values);
  const rulesQ = useCore("nominations", {}, { staleTime: HOUR });
  const categoriesQ = useCore("awardCategories", {}, { staleTime: HOUR });
  const prizeListQ = useCore("prizes", {}, { staleTime: HOUR });
  const prizesQ = useCore("studentPrizes", values);
  const rolloverQ = useCore("studentRollover", values);
  const badgesQ = useCore("studentBadges", values, { enabled: details });
  const decorationsQ = useCore("studentDecorations", values, { enabled: details });
  return useMemo((): AwardScheme => {
    const refetch = () => { for (const x of [issuedQ, rulesQ, categoriesQ, prizeListQ, prizesQ, rolloverQ]) void x.refetch(); };
    if (!live) {
      return { live: false, scheme: null, rules: [], error: null, loading: false, badges: null, decorations: null, refetch };
    }
    const categories = read(categoriesQ.data, schemeCategories) ?? {};
    const rules = read(rulesQ.data, (d) => nominationRules(d, categories)) ?? [];
    let scheme: Scheme | null = null;
    let error: Error | null = issuedQ.error;
    // The sums wait for the issued awards and the nomination rules; the other lists refine them as they arrive.
    if (issuedQ.data !== undefined && (rulesQ.data !== undefined || rulesQ.error)) {
      try {
        scheme = buildScheme({
          issued: issuedRecords(issuedQ.data, { rules, categories }),
          rules,
          categories: Object.values(categories),
          prizes: read(prizeListQ.data, prizeRules) ?? [],
          issuedPrizes: read(prizesQ.data, issuedPrizes) ?? [],
          rollover: read(rolloverQ.data, rolloverNominations),
        });
      } catch (e) { error = e instanceof Error ? e : new Error("Your award records could not be read."); }
    }
    return {
      live: true, scheme, rules, error: error ?? (scheme ? rulesQ.error : null), loading: !scheme && !error,
      badges: read(badgesQ.data, issuedAwards), decorations: read(decorationsQ.data, issuedAwards), refetch,
    };
  }, [live, issuedQ, rulesQ, categoriesQ, prizeListQ, prizesQ, rolloverQ, badgesQ.data, decorationsQ.data]);
}

/** SBHS's whole award list with its categories (award-scheme/awards, award-scheme/categories), for the award plan. */
export function useSchemeList(): { awards: SchemeAward[] | null; categories: SchemeCategory[]; error: Error | null; loading: boolean; refetch: () => void } {
  const awardsQ = useCore("awards", {}, { staleTime: HOUR });
  const categoriesQ = useCore("awardCategories", {}, { staleTime: HOUR });
  return useMemo(() => {
    const categories = read(categoriesQ.data, schemeCategories) ?? {};
    const awards = read(awardsQ.data, (d) => schemeAwards(d, categories).filter((a) => !a.archived));
    const error = awardsQ.error ?? (awardsQ.data !== undefined && awards === null ? new Error("SBHS's award list could not be read.") : null);
    return { awards, categories: Object.values(categories), error, loading: awardsQ.data === undefined && !awardsQ.error, refetch: () => void awardsQ.refetch() };
  }, [awardsQ, categoriesQ.data]);
}
