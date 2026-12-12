// Class assessments and examinations, with the field names of SBHS Core's OpenAPI schemas
// (calendar/student-class-assessment and timetable/examination). Nothing is filled in that SBHS didn't send.
import { localStamp, object, records } from "./student-display";
import type { SchoolEvent } from "./types";

export interface Assessment {
  /** Stable within this list; never shown. */
  key: string;
  kind: "assessment" | "exam";
  title: string;
  subject: string;
  /** Sydney date, YYYY-MM-DD. */
  date: string;
  /** Sydney start time HH:mm; "" when SBHS sends no time of day. */
  time: string;
  end: string;
  /** SBHS's category for a class assessment; "" for an examination or when none is sent. */
  type: string;
  /** Period, venue or rooms and the class, as SBHS sent them. */
  details: string[];
}

const text = (v: unknown): string => (typeof v === "string" || typeof v === "number" ? String(v).trim() : "");

/** Start and end of day together mean SBHS recorded a date without a time of day. */
function times(start: unknown, end: unknown): { date: string; time: string; end: string } {
  const a = localStamp(start), b = localStamp(end);
  const none = !a.time || (a.time === "00:00" && (!b.time || b.time === "00:00" || b.time === "23:59"));
  return { date: a.date, time: none ? "" : a.time, end: none || b.date !== a.date || b.time <= a.time ? "" : b.time };
}

/** students/{studentId}/assessments/class-assessments. */
export function classAssessments(data: unknown): Assessment[] {
  return records(data).flatMap((r, i): Assessment[] => {
    const t = times(r["timeStart"], r["timeEnd"]);
    const date = localStamp(r["date"]).date || t.date;
    const cls = object(r["class"]);
    const title = text(r["title"]);
    if (!date || !title) return [];
    const classCode = text(cls["classCode"]);
    const subject = text(r["subject"]) || text(cls["courseName"]);
    const period = text(r["periodStart"]), venue = text(r["venue"]);
    return [{
      key: `a-${text(r["id"]) || i}`, kind: "assessment", title, subject, date, time: t.time, end: t.end, type: text(r["category"]),
      details: [period ? `Period ${period}` : "", venue ? `Venue: ${venue}` : "", classCode && classCode !== subject ? `Class ${classCode}` : ""].filter(Boolean),
    }];
  });
}

/** students/{studentId}/assessments/examinations. */
export function examinations(data: unknown): Assessment[] {
  return records(data).flatMap((r, i): Assessment[] => {
    const t = times(r["timeStart"], r["timeEnd"]);
    const date = localStamp(r["date"]).date || t.date;
    const title = text(r["name"]);
    if (!date || !title) return [];
    const rooms = Array.isArray(r["rooms"]) ? r["rooms"].map(text).filter(Boolean) : [];
    return [{
      key: `e-${text(r["id"]) || i}`, kind: "exam", title, subject: text(r["subject"]), date, time: t.time, end: t.end, type: "",
      details: rooms.length ? [`${rooms.length === 1 ? "Room" : "Rooms"}: ${rooms.join(", ")}`] : [],
    }];
  });
}

const same = (a: Assessment) => [a.date, a.title.toLowerCase(), a.subject.toLowerCase()].join("|");

/**
 * One list, soonest first. The same assessment sent in both replies (same date, name and subject) is kept once,
 * as the examination, with the details of both.
 */
export function mergeAssessments(assessments: Assessment[], exams: Assessment[]): Assessment[] {
  const out = new Map<string, Assessment>();
  for (const a of [...exams, ...assessments]) {
    const k = same(a), seen = out.get(k);
    if (!seen) { out.set(k, a); continue; }
    out.set(k, {
      ...seen,
      time: seen.time || a.time, end: seen.end || a.end, type: seen.type || a.type,
      details: [...new Set([...seen.details, ...a.details])],
    });
  }
  return [...out.values()].toSorted((a, b) => `${a.date}T${a.time || "00:00"}`.localeCompare(`${b.date}T${b.time || "00:00"}`) || a.title.localeCompare(b.title));
}

export const assessmentLabel = (a: Assessment): string => (a.kind === "exam" ? "Examination" : a.type || "Class assessment");

/** Calendar entries: examinations and class assessments keep their own type. */
export function assessmentEvents(list: Assessment[]): SchoolEvent[] {
  return list.map((a) => ({
    id: `assessment-${a.key}`, date: a.date, time: a.time, ...(a.end ? { end: a.end } : {}),
    title: `${a.kind === "exam" ? "Exam" : "Assessment"}: ${a.title}`, detail: [a.subject, ...a.details].filter(Boolean).join(" · "), type: a.kind,
  }));
}
