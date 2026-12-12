// Typed models. User-created data lives in the browser; school data is fetched live.

export type Priority = "low" | "normal" | "high";

export interface Homework {
  id: string;
  title: string;
  subject: string;
  description: string;
  dueDate: string; // YYYY-MM-DD
  /** Due time of day (HH:mm, Sydney), set by "Due next class"; absent when only a date is due. */
  dueTime?: string | undefined;
  completed: boolean;
  priority: Priority;
  source: "manual" | "canvas";
  canvasCourseId: string | null;
  canvasAssignmentId: string | null;
}

export type EventCategory = "personal" | "study" | "sport" | "music" | "other";

export interface PersonalEvent {
  id: string;
  title: string;
  start: string; // YYYY-MM-DDTHH:mm:ss
  end: string;
  allDay: boolean;
  calendar: "personal";
  category: EventCategory;
  notes: string;
}

/** A row the student typed in themselves; every value is text. */
export type ManualItem = { id: string } & Record<string, string>;

export interface CalendarVisibility {
  school: boolean;
  /** Clipboard sessions, a calendar of their own beside the school calendar. */
  clipboard: boolean;
  personal: boolean;
  homework: boolean;
}

export type Appearance = "paper" | "ambient" | "paper-navy";
export type AccentColour = "blue" | "teal" | "green" | "amber" | "rose" | "violet";
export type TextSize = "small" | "default" | "large" | "larger";

export interface Prefs {
  theme: "light" | "dark";
  appearance: Appearance;
  accent: AccentColour;
  textSize: TextSize;
  highContrast: boolean;
  reducedMotion: boolean;
  strongFocus: boolean;
  displayName: string;
  timetableView: "daily" | "cycle";
  showWeekends: boolean;
  calendarVisibility: CalendarVisibility;
  notifications: { homework: boolean; notices: boolean };
}

export interface AwardsData {
  target: string;
  targets: ManualItem[];
  plan: ManualItem[];
  manualEntries: ManualItem[];
  houseStandings: ManualItem[];
}

/** A class's own Canvas course, pasted in by the student. */
export interface CourseLink {
  /** The class name, lower-cased, so the same class is found again. */
  id: string;
  className: string;
  courseId: string;
  url: string;
  /** SBHS's class code for the class, when it is known; community links are matched on it. */
  classCode?: string | undefined;
  /** "community" when the student confirmed a classmate's shared link instead of pasting their own. */
  source?: "own" | "community" | undefined;
}

export interface ClipboardData {
  teams: ManualItem[];
  attendance: ManualItem[];
  absences: ManualItem[];
  extracurricular: ManualItem[];
}

// ---- School data (application objects produced by the adapters) ----

export interface Bell {
  id: string;
  label: string;
  start: string; // HH:mm
  end: string | null;
  kind: "class" | "break" | "other";
}

export interface DayInfo {
  date: string;
  term: number;
  week: number;
  weekType: string;
  dayNumber: number;
  dayName: string;
}

export interface Lesson {
  period: string;
  title: string;
  teacher: string;
  room: string;
  note: string;
  /** SBHS's timetable lists a room variation for this lesson. */
  roomChanged?: boolean;
  /** SBHS's timetable lists a replacement (casual) teacher for this lesson. */
  teacherChanged?: boolean;
}

export interface CycleDay {
  dayNumber: number;
  dayName: string;
  lessons: Record<string, Lesson>;
}

export interface Notice {
  id: string;
  title: string;
  body: string;
  author: string;
  audience: string;
  isMeeting: boolean;
  meeting: string;
  /** Year groups the notice is for; empty when SBHS doesn't say. */
  years: string[];
  /** Dates the notice runs on, as SBHS sends them. */
  dates: string[];
  /** Higher numbers come first; 0 when SBHS sends no weighting. */
  priority: number;
}

export interface NoticeList {
  date: string;
  notices: Notice[];
}

export interface SchoolEvent {
  id: string;
  date: string;
  time: string;
  /** End time (HH:mm) on the same day, when the source gives one. */
  end?: string;
  title: string;
  detail: string;
  type: string;
}

export interface Profile {
  givenName: string;
  surname: string;
  yearGroup: string;
  rollClass: string;
  email: string;
}

export interface Participation {
  year: string;
  activity: string;
  category: string;
  categoryName: string;
  points: number;
  /** The points cap SBHS returns for this entry, when it returns one. */
  pointsCap: number | null;
}

/** One day's lessons as SBHS returned them, with the date SBHS says they are for. */
export interface DayLessons {
  date: string;
  dayName: string;
  routine: string;
  lessons: Record<string, Lesson>;
}

export interface Terms {
  terms: Array<{ term: number; start: string; end: string }>;
  /** Date -> the label SBHS gives that day. */
  publicHolidays: Record<string, string>;
  developmentDays: Record<string, string>;
}
