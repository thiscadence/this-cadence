// Data adapters: turn raw SBHS responses into the app's own objects.
// Only fields SBHS returns are read; anything unrecognised is an error, never a guess.
import { sydneyParts } from "../time";
import type {
  Bell, CycleDay, DayInfo, DayLessons, Lesson, NoticeList, Participation, Profile, SchoolEvent, Terms,
} from "../types";

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => typeof x === "object" && x !== null && !Array.isArray(x);
const str = (x: unknown): string => (typeof x === "string" ? x.trim() : typeof x === "number" ? String(x) : "");
const obj = (x: unknown): Obj => (isObj(x) ? x : {});
const strings = (x: unknown): string[] => (Array.isArray(x) ? x.map(str).filter(Boolean) : []);
const ISO_DATE = /^\d{4}-\d{2}-\d{2}/;

/** SBHS sends dates as YYYY-MM-DD or as a Unix timestamp; anything else is treated as unknown. */
function isoDate(x: unknown): string {
  const s = str(x);
  if (ISO_DATE.test(s)) return s.slice(0, 10);
  if (/^\d{9,10}$/.test(s)) return sydneyParts(new Date(Number(s) * 1000)).date;
  return "";
}

class AdapterError extends Error {
  constructor(what: string) {
    super(`SBHS sent ${what} in a format This Cadence doesn't recognise.`);
  }
}

export function adaptBells(raw: unknown): Bell[] {
  if (!isObj(raw)) throw new AdapterError("bell times");
  const bells = raw["bells"];
  if (!Array.isArray(bells)) return [];
  return bells.flatMap((b): Bell[] => {
    if (!isObj(b)) return [];
    const start = str(b["startTime"]) || str(b["time"]);
    if (!start) return [];
    const type = str(b["type"]);
    return [{
      id: str(b["period"]) || str(b["bell"]),
      label: str(b["bell"]),
      start,
      end: str(b["endTime"]) || null,
      kind: type === "T" ? "class" : type === "R" ? "break" : "other",
    }];
  });
}

export function adaptDays(raw: unknown): Record<string, DayInfo> {
  const out: Record<string, DayInfo> = {};
  for (const [date, d] of Object.entries(obj(raw))) {
    if (!isObj(d)) continue;
    out[date] = {
      date,
      term: Number(d["term"]) || 0,
      week: Number(d["week"]) || 0,
      weekType: str(d["weekType"]),
      dayNumber: Number(d["dayNumber"]) || 0,
      dayName: str(d["dayName"]),
    };
  }
  return out;
}

function adaptPeriods(periods: Obj, subjects: Obj): Record<string, Lesson> {
  const out: Record<string, Lesson> = {};
  for (const [key, p] of Object.entries(periods)) {
    if (!isObj(p)) continue;
    const code = str(p["title"]);
    if (!code) continue;
    const subject = obj(subjects[str(p["year"]) + code] ?? subjects[code]);
    out[key] = {
      period: key,
      title: str(subject["title"]) || code,
      teacher: str(p["fullTeacher"]) || str(subject["fullTeacher"]) || str(p["teacher"]),
      room: str(p["room"]),
      note: "",
    };
  }
  return out;
}

export function adaptTerms(raw: unknown): Terms {
  const root = obj(raw);
  if (!isObj(root["terms"])) throw new AdapterError("the term dates");
  const days = (x: unknown) => {
    const out: Record<string, string> = {};
    for (const [date, label] of Object.entries(obj(x))) if (ISO_DATE.test(date)) out[date.slice(0, 10)] = str(label);
    return out;
  };
  return {
    terms: Object.entries(root["terms"])
      .flatMap(([key, t]) => {
        const start = isoDate(obj(obj(t)["start"])["date"]);
        const end = isoDate(obj(obj(t)["end"])["date"]);
        return start && end ? [{ term: Number(key) || 0, start, end }] : [];
      })
      .toSorted((a, b) => a.start.localeCompare(b.start)),
    publicHolidays: days(root["publicHolidays"]),
    developmentDays: days(root["developmentDays"]),
  };
}

export function adaptDayTimetable(raw: unknown): DayLessons {
  const root = obj(raw);
  const date = isoDate(root["date"]);
  const outer = root["timetable"];
  // No timetable for this student or day: SBHS sends nothing, false or an empty list.
  if (outer === undefined || outer === null || outer === false || (Array.isArray(outer) && outer.length === 0)) {
    return { date, dayName: "", routine: "", lessons: {} };
  }
  if (!isObj(outer)) throw new AdapterError("the day's timetable");
  const inner = obj(outer["timetable"]);
  const periods = inner["periods"];
  if (periods !== undefined && periods !== null && !isObj(periods) && !Array.isArray(periods)) {
    throw new AdapterError("the day's timetable");
  }
  const subjects = isObj(outer["subjects"]) ? outer["subjects"] : obj(inner["subjects"]);
  const routine = str(inner["routine"]);
  const lessons = isObj(periods) ? adaptPeriods(periods, subjects) : {};

  // Roll call sits beside the periods; it is shown against the roll call bell ("RC").
  const rollcall = isObj(inner["rollcall"]) ? inner["rollcall"] : obj(outer["rollcall"]);
  const rollTeacher = str(rollcall["fullTeacher"]) || str(rollcall["teacher"]);
  const rollRoom = str(rollcall["room"]);
  if ((rollTeacher || rollRoom) && (routine === "" || /r/i.test(routine))) {
    lessons["RC"] = { period: "RC", title: "Roll call", teacher: rollTeacher, room: rollRoom, note: "" };
  }

  if (root["shouldDisplayVariations"] !== false) {
    for (const [key, v] of Object.entries(obj(root["roomVariations"]))) {
      const lesson = lessons[key];
      const roomTo = str(obj(v)["roomTo"]);
      if (lesson && roomTo) {
        lesson.room = roomTo;
        lesson.roomChanged = true;
        lesson.note = lesson.note ? `${lesson.note} · Room change` : "Room change";
      }
    }
    for (const [key, v] of Object.entries(obj(root["classVariations"]))) {
      const lesson = lessons[key];
      const type = str(obj(v)["type"]);
      if (!lesson) continue;
      if (type === "nocover") lesson.note = "No teacher";
      if (type === "replacement") {
        lesson.teacher = str(obj(v)["casualSurname"]) || lesson.teacher;
        lesson.teacherChanged = true;
        lesson.note = lesson.note ? `${lesson.note} · Substitute` : "Substitute";
      }
    }
  }
  return { date, dayName: str(inner["dayname"]), routine, lessons };
}

export function adaptCycle(raw: unknown): CycleDay[] {
  const root = obj(raw);
  if (!isObj(root["days"])) throw new AdapterError("the cycle timetable");
  const subjects = obj(root["subjects"]);
  return Object.entries(root["days"])
    .flatMap(([key, d]): CycleDay[] =>
      isObj(d) ? [{ dayNumber: Number(key) || 0, dayName: str(d["dayname"]), lessons: adaptPeriods(obj(d["periods"]), subjects) }] : [],
    )
    .toSorted((a, b) => a.dayNumber - b.dayNumber);
}

/** Notices arrive as HTML; only their text is shown. */
function htmlToText(html: string): string {
  const spaced = html.replace(/<\/(p|div|li|h\d)>|<br\s*\/?>/gi, "$&\n");
  const doc = new DOMParser().parseFromString(spaced, "text/html");
  return (doc.body.textContent ?? "").replace(/\n{3,}/g, "\n\n").trim();
}

/** The daily notices SBHS lists for one day. */
export function adaptNotices(raw: unknown): NoticeList {
  const root = obj(raw);
  const list = root["notices"];
  if (!Array.isArray(list)) throw new AdapterError("the notices");
  return {
    date: isoDate(root["date"]),
    notices: list.flatMap((n) => {
      if (!isObj(n)) return [];
      const title = str(n["title"]);
      if (!title) return [];
      const isMeeting = n["isMeeting"] === true || n["isMeeting"] === 1 || n["isMeeting"] === "1";
      return [{
        id: str(n["id"]) || title,
        title,
        body: htmlToText(str(n["content"])),
        author: str(n["authorName"]),
        audience: str(n["displayYears"]),
        isMeeting,
        meeting: isMeeting
          ? [str(n["meetingDate"]), str(n["meetingTime"]), str(n["meetingLocation"])].filter(Boolean).join(" · ")
          : "",
        years: strings(n["years"]),
        dates: strings(n["dates"]).map((d) => isoDate(d) || d),
        priority: Number(n["relWeight"] ?? n["priority"]) || 0,
      }];
    }).toSorted((a, b) => b.priority - a.priority),
  };
}

export function adaptEvents(raw: unknown): SchoolEvent[] {
  if (!Array.isArray(raw)) throw new AdapterError("the school calendar");
  const out: SchoolEvent[] = [];
  raw.forEach((day, i) => {
    const date = str(obj(obj(day)["info"])["date"]);
    const items = obj(day)["items"];
    if (!date || !Array.isArray(items)) return;
    items.forEach((item, j) => {
      if (!isObj(item)) return;
      const title = str(item["title"]) || str(item["subject"]) || str(item["activity"]);
      if (!title) return;
      out.push({
        id: `${date}-${i}-${j}`,
        date,
        time: /^\d{1,2}:\d{2}/.test(str(item["time"])) ? str(item["time"]).slice(0, 5).padStart(5, "0") : "",
        title,
        detail: str(item["description"]),
        type: str(item["type"]),
      });
    });
  });
  return out;
}

export function adaptProfile(raw: unknown): Profile {
  const o = obj(raw);
  if (!str(o["givenName"]) && !str(o["surname"])) throw new AdapterError("your profile");
  return {
    givenName: str(o["givenName"]),
    surname: str(o["surname"]),
    yearGroup: str(o["yearGroup"]),
    rollClass: str(o["rollClass"]),
    email: str(o["email"]),
  };
}

export function adaptParticipation(raw: unknown): Participation[] {
  // Nothing recorded yet: SBHS sends nothing, false or an empty list.
  if (raw === null || raw === undefined || raw === false) return [];
  // The rows arrive as a list, or as an object with one row per key.
  const rows = Array.isArray(raw) ? raw : isObj(raw) && Object.values(raw).every(isObj) ? Object.values(raw) : null;
  if (!rows) throw new AdapterError("your award scheme record");
  return rows.flatMap((p) => {
    if (!isObj(p) || !str(p["activity"])) return [];
    return [{
      year: str(p["year"]),
      activity: str(p["activity"]),
      category: str(p["category"]),
      categoryName: str(p["categoryName"]),
      points: Number(p["points"]) || 0,
      pointsCap: str(p["pointsCap"]) !== "" && Number.isFinite(Number(p["pointsCap"])) ? Number(p["pointsCap"]) : null,
    }];
  });
}
