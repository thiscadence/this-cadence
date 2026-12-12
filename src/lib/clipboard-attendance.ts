// The student's Clipboard attendance, worked out only from SBHS's attendance records
// (students/{studentId}/clipboard/attendance) and pre-explained absences. Nothing is filled in.
import { addDays } from "./time";
import { localStamp, nameOf, object, records } from "./student-display";

export interface AttendanceRecord {
  id: string;
  date: string;
  time: string;
  title: string;
  activity: string;
  /** The Clipboard activity ("Basketball - Summer") the record counts towards, else its department. */
  group: string;
  colour: string | null;
  team: string;
  absent: boolean;
  explained: boolean;
  comment: string;
}

const str = (v: unknown) => (typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : "");
const hex = (v: unknown) => { const s = str(v).replace(/^#?/, "#"); return /^#[0-9a-f]{6}$/i.test(s) ? s : null; };

/** One entry per SBHS attendance record that has a session date. A record without `absent` is skipped, never guessed. */
export function attendanceRecords(data: unknown): AttendanceRecord[] {
  return records(data).flatMap((r) => {
    const session = object(r["session"]), team = object(r["team"]);
    const act = object(session["activity"])["name"] ? object(session["activity"]) : object(team["activity"]);
    const start = localStamp(session["startDateTime"]);
    if (!start.date || typeof r["absent"] !== "boolean") return [];
    const activity = nameOf(act).trim();
    const group = activity || nameOf(act["department"]).trim();
    if (!group) return [];
    return [{
      id: str(r["id"]) || `${start.date}-${str(session["id"])}`,
      date: start.date, time: start.time,
      title: str(session["title"]) || activity,
      activity, group, colour: hex(act["hexColour"] ?? act["hexColor"]),
      team: str(team["name"]),
      absent: r["absent"], explained: r["explained"] === true,
      comment: str(r["comment"]),
    }];
  }).toSorted((a, b) => `${b.date}${b.time}`.localeCompare(`${a.date}${a.time}`));
}

export interface GroupAttendance { name: string; colour: string | null; attended: number; total: number; percent: number }

/** Attendance per activity: sessions attended (not marked absent) out of all marked sessions, rounded to a whole percent. */
export function attendanceByGroup(list: AttendanceRecord[]): GroupAttendance[] {
  const map = new Map<string, GroupAttendance>();
  for (const r of list) {
    const g = map.get(r.group) ?? { name: r.group, colour: r.colour, attended: 0, total: 0, percent: 0 };
    g.total += 1;
    if (!r.absent) g.attended += 1;
    g.colour ??= r.colour;
    map.set(r.group, g);
  }
  return [...map.values()].map((g) => ({ ...g, percent: Math.round((g.attended / g.total) * 100) })).toSorted((a, b) => a.name.localeCompare(b.name));
}

export type BarTone = "good" | "fair" | "low";
/** 90% or more is good, 70–89% fair, below 70% low. */
export const barTone = (percent: number): BarTone => (percent >= 90 ? "good" : percent >= 70 ? "fair" : "low");

/** Every Sydney date covered by a pre-explained absence. */
export function preExplainedDates(data: unknown): Set<string> {
  const out = new Set<string>();
  for (const r of records(data)) {
    const start = localStamp(r["startDateTime"]).date, end = localStamp(r["endDateTime"]).date || start;
    if (!start) continue;
    for (let d = start, i = 0; d <= end && i < 366; d = addDays(d, 1), i++) out.add(d);
  }
  return out;
}

export type DayStatus = "present" | "some" | "absent" | "explained" | "pre" | null;

/** A day's colour: all attended, some missed, all missed (explained or not), or only a pre-explained absence. */
export function dayStatus(onDay: AttendanceRecord[], preExplained: boolean): DayStatus {
  if (!onDay.length) return preExplained ? "pre" : null;
  const missed = onDay.filter((r) => r.absent);
  if (!missed.length) return "present";
  if (missed.length < onDay.length) return "some";
  return missed.every((r) => r.explained) ? "explained" : "absent";
}
