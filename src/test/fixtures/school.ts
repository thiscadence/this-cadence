// Fictional fixtures for automated tests and development only; never imported by the application.
import { addDays, daysBetween, startOfWeek, weekdayIndex } from "../../lib/time";
import type {
  Bell, CycleDay, DayInfo, Homework, Lesson, NoticeList, Participation, PersonalEvent, Profile, SchoolEvent, Terms,
} from "../../lib/types";

export const DEMO_PROFILE: Profile = {
  givenName: "Alex",
  surname: "Demo",
  yearGroup: "7",
  rollClass: "",
  email: "",
};

/** Made-up bell times. */
export const DEMO_BELLS: Bell[] = [
  { id: "1", label: "1", start: "09:00", end: "10:00", kind: "class" },
  { id: "2", label: "2", start: "10:05", end: "11:05", kind: "class" },
  { id: "R", label: "Recess", start: "11:05", end: "11:22", kind: "break" },
  { id: "3", label: "3", start: "11:25", end: "12:25", kind: "class" },
  { id: "4", label: "4", start: "12:30", end: "13:30", kind: "class" },
  { id: "MTL1", label: "Lunch 1", start: "13:30", end: "13:50", kind: "break" },
  { id: "MTL2", label: "Lunch 2", start: "13:50", end: "14:07", kind: "break" },
  { id: "5", label: "5", start: "14:10", end: "15:10", kind: "class" },
  { id: "EoD", label: "End of Day", start: "15:10", end: null, kind: "other" },
];

const SUBJECTS: Array<[string, string, string]> = [
  ["7 English E", "R Hartley", "404"],
  ["7 Values Education 1", "A Brennan", "506"],
  ["7 Mathematics E", "W Okafor", "108"],
  ["7 History E", "M Castellanos", "402"],
  ["7 Science E", "V Lindqvist", "302"],
  ["7 Geography E", "S Marlowe", "211"],
  ["7 PDHPE E", "D Farrow", "Gym"],
  ["7 Music E", "K Yamada", "201"],
  ["7 Visual Arts E", "P Devlin", "105"],
  ["7 Technology E", "T Abara", "701"],
];

export function demoLessons(dayNumber: number): Record<string, Lesson> {
  const out: Record<string, Lesson> = {};
  for (let p = 1; p <= 5; p++) {
    // Day 7 runs through the subjects in order; other days rotate through them.
    const index = dayNumber === 7 ? p - 1 : (dayNumber * 3 + p * 7) % SUBJECTS.length;
    const subject = SUBJECTS[index];
    if (!subject) continue;
    out[String(p)] = { period: String(p), title: subject[0], teacher: subject[1], room: subject[2], note: "" };
  }
  return out;
}

export function demoCycle(): CycleDay[] {
  const names = ["Mon", "Tue", "Wed", "Thu", "Fri"];
  return Array.from({ length: 15 }, (_, i) => ({
    dayNumber: i + 1,
    dayName: `${names[i % 5] ?? ""}${"ABC"[Math.floor(i / 5)] ?? ""}`,
    lessons: demoLessons(i + 1),
  }));
}

export function demoNotices(today: string): NoticeList {
  return {
    date: today,
    notices: [
      {
        id: "demo-1", title: "Sample notice: Library opening hours", author: "Sample author", audience: "All years",
        body: "This is a sample notice shown in demo mode. Real notices appear here once an SBHS account is connected.",
        isMeeting: false, meeting: "", years: [], dates: [], priority: 0,
      },
      {
        id: "demo-2", title: "Sample notice: Chess club meeting", author: "Sample author", audience: "Years 7–9",
        body: "A sample meeting notice, to show how meetings are marked.", isMeeting: true, meeting: "Lunch",
        years: ["7", "8", "9"], dates: [], priority: 0,
      },
      {
        id: "demo-3", title: "Sample notice: Uniform reminder", author: "Sample author", audience: "All years",
        body: "Another sample notice. None of this content comes from the school.", isMeeting: false, meeting: "",
        years: [], dates: [], priority: 0,
      },
    ],
  };
}

export function demoEvents(today: string): SchoolEvent[] {
  return [
    { id: "demo-e1", date: today, time: "15:30", title: "Sample event: After-school activity", detail: "", type: "sample" },
    { id: "demo-e2", date: addDays(today, 3), time: "", title: "Sample event: Year assembly", detail: "", type: "sample" },
    { id: "demo-e3", date: addDays(today, 9), time: "09:00", title: "Sample event: Excursion", detail: "", type: "sample" },
  ];
}

const DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri"];

/** Every weekday is a school day in the demo, on a made-up three-week cycle. */
export function demoDay(date: string): DayInfo {
  const weekday = weekdayIndex(date);
  if (weekday >= 5) return { date, term: 0, week: 0, weekType: "", dayNumber: 0, dayName: "weekend" };
  const weeks = Math.floor(daysBetween("2024-01-01", startOfWeek(date)) / 7);
  const cycleWeek = ((weeks % 3) + 3) % 3;
  const weekType = "ABC"[cycleWeek] ?? "A";
  return {
    date, term: 1, week: (((weeks % 10) + 10) % 10) + 1, weekType,
    dayNumber: cycleWeek * 5 + weekday + 1, dayName: `${DAY_NAMES[weekday] ?? ""}${weekType}`,
  };
}

/** No term dates: the demo has no school calendar of its own to quote. */
export const DEMO_TERMS: Terms = { terms: [], publicHolidays: {}, developmentDays: {} };

export function demoParticipation(year: string): Participation[] {
  const row = (activity: string, category: string, categoryName: string, points: number, pointsCap: number | null): Participation =>
    ({ year, activity, category, categoryName, points, pointsCap });
  return [
    row("Sample: Debating team", "1", "Sample co-curricular", 20, 30),
    row("Sample: Chess club", "1", "Sample co-curricular", 10, null),
    row("Sample: Winter sport", "2", "Sample sport", 25, 40),
    row("Sample: Library monitor", "3", "Sample service", 8, null),
  ];
}

const homework = (id: string, title: string, subject: string, dueDate: string, priority: Homework["priority"], completed = false): Homework => ({
  id, title, subject, description: "Sample homework for the demo preview.", dueDate, completed, priority,
  source: "manual", canvasCourseId: null, canvasAssignmentId: null,
});

/** What the Homework page starts with in the demo preview. */
export function demoHomework(today: string): Homework[] {
  return [
    homework("demo-h1", "Sample: Essay draft", "English", addDays(today, 1), "high"),
    homework("demo-h2", "Sample: Algebra worksheet", "Mathematics", addDays(today, 3), "normal"),
    homework("demo-h3", "Sample: Lab report", "Science", addDays(today, 6), "low"),
    homework("demo-h4", "Sample: Map exercise", "Geography", addDays(today, -1), "normal", true),
  ];
}

/** What the personal calendar starts with in the demo preview. */
export function demoPersonalEvents(today: string): PersonalEvent[] {
  const next = addDays(today, 2);
  return [
    { id: "demo-p1", title: "Sample: Study group", start: `${today}T16:00:00`, end: `${today}T17:00:00`, allDay: false, calendar: "personal", category: "study", notes: "" },
    { id: "demo-p2", title: "Sample: Music lesson", start: `${next}T17:30:00`, end: `${next}T18:15:00`, allDay: false, calendar: "personal", category: "music", notes: "" },
  ];
}
