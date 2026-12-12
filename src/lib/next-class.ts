// "Due next class": the student's next timetabled class for a subject, from dated timetable days.
import { isAdministrativeClass, localStamp, object, records } from "./student-display";
import { hmToSeconds, formatTime, weekdayIndex } from "./time";

export interface DatedClass {
  /** Sydney date, YYYY-MM-DD. */
  date: string;
  /** Start of the period, HH:mm. */
  start: string;
  subject: string;
}

const text = (v: unknown): string => (typeof v === "string" || typeof v === "number" ? String(v).trim() : "");
const clock = (v: unknown): string => { const raw = text(v); return /^\d{1,2}:\d{2}/.test(raw) ? raw.slice(0, 5).padStart(5, "0") : localStamp(raw).time; };

/** Class code to the subject name the student picks from (course name, or the code where SBHS names no course). */
export function subjectsByCode(classes: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  for (const r of records(classes)) {
    const code = text(r["classCode"]);
    if (code && !isAdministrativeClass(r)) out[code] = text(r["courseName"]) || code;
  }
  return out;
}

/**
 * Every timetabled class in students/{studentId}/timetable/dates: one entry per period and class, with the
 * date SBHS gives the day and the period's own start time. Periods without a readable date or time are left out.
 */
export function datedClasses(data: unknown, byCode: Record<string, string> = {}): DatedClass[] {
  return records(data).flatMap((day) => {
    const date = text(day["date"]).slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Array.isArray(day["periods"])) return [];
    return day["periods"].flatMap((p: unknown): DatedClass[] => {
      const period = object(p), start = clock(period["startTime"]);
      if (!start || !Array.isArray(period["classes"])) return [];
      return period["classes"].flatMap((c: unknown): DatedClass[] => {
        const entry = object(c), cls = object(entry["class"]);
        const code = text(entry["classCode"]) || text(cls["classCode"]);
        const merged = { classCode: code, courseName: text(cls["courseName"]) };
        if (isAdministrativeClass(merged)) return [];
        const subject = byCode[code] || merged.courseName || code;
        return subject ? [{ date, start, subject }] : [];
      });
    });
  });
}

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

/** The first class of `subject` that starts after `now` (Sydney date and seconds since midnight). A class already under way is skipped. */
export function nextClass(classes: DatedClass[], subject: string, now: { date: string; seconds: number }): DatedClass | null {
  const wanted = norm(subject);
  if (!wanted) return null;
  const upcoming = classes
    .filter((c) => norm(c.subject) === wanted && (c.date > now.date || (c.date === now.date && hmToSeconds(c.start) > now.seconds)))
    .toSorted((a, b) => `${a.date}T${a.start}`.localeCompare(`${b.date}T${b.start}`));
  return upcoming[0] ?? null;
}

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
/** "Mon 11/11, 11:25 am" */
export function dueStamp(date: string, time: string): string {
  const day = `${DAYS[weekdayIndex(date)] ?? ""} ${Number(date.slice(8, 10))}/${Number(date.slice(5, 7))}`;
  return time ? `${day}, ${formatTime(time)}` : day;
}
