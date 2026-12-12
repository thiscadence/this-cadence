import { describe, expect, it } from "vitest";

import { dayOffReason, noticesForYear, termEvents } from "@/lib/calendar";
import { adaptDayTimetable, adaptNotices, adaptParticipation, adaptTerms } from "@/lib/sbhs/adapters";

const terms = adaptTerms({
  terms: {
    "4": { start: { date: "2026-10-12" }, end: { date: "2026-12-18" } },
    "3": { start: { date: "2026-07-20" }, end: { date: "2026-09-25" } },
  },
  publicHolidays: { "2026-10-17": "Non-teaching day", "2026-11-02": "Non-teaching day" },
  developmentDays: { "2026-11-02": "Non-teaching day" },
});

describe("term dates", () => {
  it("says why a date has no school", () => {
    expect(dayOffReason("2026-10-17", terms)).toBe("Weekend");
    expect(dayOffReason("2026-11-02", terms)).toBe("Non-teaching day");
    expect(dayOffReason("2026-10-05", terms)).toBe("School holidays");
    expect(dayOffReason("2026-11-03", terms, "holiday")).toBe("Holiday");
  });

  it("puts term starts, ends and weekday non-teaching days on the calendar", () => {
    expect(termEvents(terms, "2026-10-01", "2026-11-30").map((e) => `${e.date} ${e.title}`)).toEqual([
      "2026-10-12 Term 4 starts",
      "2026-11-02 Non-teaching day",
    ]);
  });
});

describe("day timetable", () => {
  const raw = {
    date: "2026-12-01",
    timetable: {
      timetable: {
        dayname: "TueB",
        routine: "R1T2=3T4=5",
        rollcall: { title: "07E", teacher: "ABC", room: "201" },
        periods: { "1": { title: "EnE", teacher: "RH", fullTeacher: "R Hartley", room: "404", year: "7" }, "2": { title: "MaE", room: "108", year: "7" } },
      },
      subjects: { "7EnE": { title: "7 English E" } },
    },
    roomVariations: { "1": { roomTo: "505" } },
    classVariations: { "2": { type: "replacement", casualSurname: "N Casual" } },
  };

  it("reads lessons, roll call, room changes and substitutes", () => {
    const day = adaptDayTimetable(raw);
    expect(day.date).toBe("2026-12-01");
    expect(day.lessons["1"]).toMatchObject({ title: "7 English E", teacher: "R Hartley", room: "505", note: "Room change" });
    expect(day.lessons["2"]).toMatchObject({ teacher: "N Casual", note: "Substitute" });
    expect(day.lessons["RC"]).toMatchObject({ title: "Roll call", room: "201" });
  });

  it("treats a missing timetable as a day with no lessons, and rejects an unknown shape", () => {
    expect(adaptDayTimetable({ date: "2026-12-05", timetable: false }).lessons).toEqual({});
    expect(() => adaptDayTimetable({ timetable: "nope" })).toThrow();
  });
});

describe("notices", () => {
  const list = adaptNotices({
    date: 1796043600, // 2026-12-01 in Sydney
    notices: [
      { id: 1, title: "Year 9 camp", content: "<p>Bring a hat</p>", years: ["9"], relWeight: 0 },
      { id: 2, title: "Assembly", content: "", years: ["7", "9"], relWeight: 2, isMeeting: "1", meetingDate: "2026-12-02", meetingTime: "Lunch" },
      { id: 3, title: "Canteen", content: "" },
    ],
  });

  it("uses the date SBHS returned and puts higher priority first", () => {
    expect(list.date).toBe("2026-12-01");
    expect(list.notices.map((n) => n.title)).toEqual(["Assembly", "Year 9 camp", "Canteen"]);
    expect(list.notices[0]?.meeting).toBe("2026-12-02 · Lunch");
  });

  it("keeps a year's notices and the ones for everyone", () => {
    expect(noticesForYear(list.notices, "7").map((n) => n.title)).toEqual(["Assembly", "Canteen"]);
    expect(noticesForYear(list.notices, "").length).toBe(3);
  });
});

describe("award participation", () => {
  it("reads category, category name, points and the points cap only when SBHS sends one", () => {
    const rows = adaptParticipation([
      { year: "2026", activity: "Debating", category: "3", categoryName: "Co-curricular", points: "20", pointsCap: 15 },
      { year: "2026", activity: "Chess", category: "3", categoryName: "Co-curricular", points: 5 },
    ]);
    expect(rows[0]).toMatchObject({ categoryName: "Co-curricular", category: "3", points: 20, pointsCap: 15 });
    expect(rows[1]?.pointsCap).toBeNull();
  });
});
