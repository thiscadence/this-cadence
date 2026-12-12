import { addDays, hmToSeconds, weekdayIndex } from "./time";
import type { CalendarVisibility, Homework, Notice, PersonalEvent, SchoolEvent, Terms } from "./types";

/**
 * Why there is no school on a date, from the term dates SBHS publishes and the name
 * SBHS gives the day ("holiday", "weekend").
 */
export function dayOffReason(date: string, terms: Terms | undefined, dayName = ""): string {
  const label = terms?.publicHolidays[date] ?? terms?.developmentDays[date];
  if (weekdayIndex(date) >= 5) return "Weekend";
  if (label) return label;
  if (terms && terms.terms.length > 0 && !terms.terms.some((t) => date >= t.start && date <= t.end)) return "School holidays";
  return dayName.toLowerCase() === "holiday" ? "Holiday" : "No school";
}

/** Term starts and ends, and weekday non-teaching days, as school calendar entries. */
export function termEvents(terms: Terms, from: string, to: string): SchoolEvent[] {
  const out: SchoolEvent[] = [];
  const add = (date: string, title: string) => {
    if (date >= from && date <= to) out.push({ id: `term-${date}-${title}`, date, time: "", title, detail: "", type: "term" });
  };
  for (const t of terms.terms) {
    add(t.start, `Term ${t.term} starts`);
    add(t.end, `Term ${t.term} ends`);
  }
  for (const [date, label] of Object.entries({ ...terms.developmentDays, ...terms.publicHolidays })) {
    if (weekdayIndex(date) < 5) add(date, label || "No school");
  }
  return out;
}

/** Notices for one year group. Notices that don't name any year are for everyone. */
export function noticesForYear(notices: Notice[], yearGroup: string): Notice[] {
  if (!yearGroup) return notices;
  return notices.filter((n) => n.years.length === 0 || n.years.includes(yearGroup));
}

export interface CalItem {
  id: string;
  refId: string;
  date: string;
  time: string;
  /** End time (HH:mm) on the same day; empty when the source gives none. */
  end: string;
  title: string;
  detail: string;
  kind: "school" | "personal" | "homework";
  color: string;
  done: boolean;
}

export const CATEGORY_COLORS: Record<string, string> = {
  personal: "var(--subject-2)",
  study: "var(--subject-5)",
  sport: "var(--subject-7)",
  music: "var(--subject-8)",
  other: "var(--subject-4)",
};

export const KIND_COLORS = { school: "var(--primary)", clipboard: "var(--subject-6)", homework: "var(--subject-3)", assessment: "var(--subject-8)", exam: "var(--subject-2)" } as const;

/** One list for the calendar; school, personal and homework entries keep their own kind. */
export function buildCalItems(input: {
  school: SchoolEvent[];
  /** Clipboard sessions; shown under their own switch, apart from the school calendar. */
  clipboard?: SchoolEvent[];
  /** Class assessments and examinations from SBHS; part of the school calendar. */
  assessments?: SchoolEvent[];
  personal: PersonalEvent[];
  homework: Homework[];
  visibility: CalendarVisibility;
}): CalItem[] {
  const items: CalItem[] = [];
  if (input.visibility.school) {
    for (const e of input.school) {
      items.push({
        id: `s-${e.id}`, refId: e.id, date: e.date, time: e.time, end: e.end ?? "", title: e.title, detail: e.detail,
        kind: "school", color: e.type === "clipboard" ? KIND_COLORS.clipboard : KIND_COLORS.school, done: false,
      });
    }
  }
  if (input.visibility.school) {
    for (const e of input.assessments ?? []) {
      items.push({
        id: `a-${e.id}`, refId: e.id, date: e.date, time: e.time, end: e.end ?? "", title: e.title, detail: e.detail,
        kind: "school", color: e.type === "exam" ? KIND_COLORS.exam : KIND_COLORS.assessment, done: false,
      });
    }
  }
  if (input.visibility.clipboard) {
    for (const e of input.clipboard ?? []) {
      items.push({
        id: `c-${e.id}`, refId: e.id, date: e.date, time: e.time, end: e.end ?? "", title: e.title, detail: e.detail,
        kind: "school", color: KIND_COLORS.clipboard, done: false,
      });
    }
  }
  if (input.visibility.personal) {
    for (const e of input.personal) {
      const first = e.start.slice(0, 10);
      const last = e.end.slice(0, 10) >= first ? e.end.slice(0, 10) : first;
      for (let day = first, n = 0; day <= last && n < 60; day = addDays(day, 1), n++) {
        items.push({
          id: `p-${e.id}-${day}`, refId: e.id, date: day,
          time: e.allDay || day !== first ? "" : e.start.slice(11, 16),
          end: e.allDay || first !== last ? "" : e.end.slice(11, 16),
          title: e.title, detail: e.notes, kind: "personal",
          color: CATEGORY_COLORS[e.category] ?? "var(--subject-2)", done: false,
        });
      }
    }
  }
  if (input.visibility.homework) {
    for (const h of input.homework) {
      items.push({
        id: `h-${h.id}`, refId: h.id, date: h.dueDate, time: h.dueTime ?? "", end: "", title: h.title, detail: h.subject,
        kind: "homework", color: KIND_COLORS.homework, done: h.completed,
      });
    }
  }
  return items.toSorted((a, b) => (a.date + (a.time || "00:00")).localeCompare(b.date + (b.time || "00:00")));
}

export interface Placed {
  item: CalItem;
  /** Minutes from midnight. */
  start: number;
  end: number;
  /** Column among the entries it overlaps, and how many columns that group needs. */
  lane: number;
  lanes: number;
}

const mins = (hm: string) => Math.round(hmToSeconds(hm) / 60);

/** One day's timed entries for a time grid: overlapping ones sit side by side. An entry with no end time is drawn one hour long. */
export function layoutDay(items: CalItem[]): Placed[] {
  const placed: Placed[] = items.filter((i) => i.time).map((item) => {
    const start = mins(item.time);
    const end = item.end ? mins(item.end) : 0;
    return { item, start, end: end > start ? end : Math.min(start + 60, 1440), lane: 0, lanes: 1 };
  }).toSorted((a, b) => a.start - b.start || a.end - b.end);
  let group: Placed[] = [];
  let groupEnd = 0;
  const close = () => {
    const lanes = Math.max(0, ...group.map((p) => p.lane)) + 1;
    for (const p of group) p.lanes = lanes;
    group = [];
  };
  for (const p of placed) {
    if (group.length && p.start >= groupEnd) close();
    const used = new Set(group.filter((q) => q.end > p.start).map((q) => q.lane));
    let lane = 0;
    while (used.has(lane)) lane++;
    p.lane = lane;
    groupEnd = group.length ? Math.max(groupEnd, p.end) : p.end;
    group.push(p);
  }
  if (group.length) close();
  return placed;
}
