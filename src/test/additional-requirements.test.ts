import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/sbhs/auth", () => ({ getAccessToken: async () => "t", endSession: vi.fn(), identityStore: { use: () => null } }));

import { absenceFilters, matchesAbsenceFilter } from "@/components/attendance-panels";
import { assessmentEvents, classAssessments, examinations, mergeAssessments } from "@/lib/assessments";
import { buildCalItems } from "@/lib/calendar";
import { datedClasses, dueStamp, nextClass, subjectsByCode } from "@/lib/next-class";
import { displayRows, exactTime, firstScanIn, NO_SCANNER_NAME } from "@/lib/student-display";

describe("scanner names and exact scan-in times", () => {
  const scans = [
    { timestamp: "2026-12-10T22:21:07.482Z", kioskName: "Z8137B102", kiosk: { kioskName: "Z8137B102", location: "Main Gate", description: null }, response: ["Welcome", "On time"] },
    { timestamp: "2026-12-09T21:46:00Z", kioskName: "Z8137B007", kiosk: null },
  ];
  it("shows the scanner's name from SBHS and never its device code", () => {
    const rows = displayRows(scans, "scans");
    expect(rows.map((r) => r["Scanner"])).toEqual(["Main Gate", NO_SCANNER_NAME]);
    expect(JSON.stringify(rows)).not.toContain("Z8137");
  });
  it("keeps seconds and milliseconds exactly as SBHS sent them, and adds none it didn't send", () => {
    expect(exactTime("2026-12-10T22:21:07.482Z")).toBe("9:21:07.482 am");
    expect(exactTime("2026-12-10T22:21:07Z")).toBe("9:21:07 am");
    expect(exactTime("2026-12-11T09:21")).toBe("9:21 am");
  });
  it("finds the scan-in of an earlier day, with scanner and response", () => {
    expect(firstScanIn(scans, "2026-12-11")).toEqual({ time: "09:21", exact: "9:21:07.482 am", kiosk: "Main Gate", response: "Welcome, On time" });
    expect(firstScanIn(scans, "2026-12-10")).toEqual({ time: "08:46", exact: "8:46:00 am", kiosk: "", response: "" });
  });
});

describe("absences", () => {
  const absences = [
    { date: "2026-12-11", type: "Late", timeStart: "08:45", timeEnd: "09:21", reason: { code: "F", description: "Flexible" } },
    { date: "2026-11-27", type: "Whole day", timeStart: null, timeEnd: null, reason: { description: "School Business" } },
    { date: "2026-11-20", type: "Late", timeStart: "08:45", timeEnd: "09:05", reason: { description: "Sick" } },
    { date: "2026-11-13", type: "Late", timeStart: "08:45", timeEnd: "09:02", reason: null },
  ];
  it("leaves out an authorised Flexible Late and keeps every other absence, authorised or not", () => {
    const rows = displayRows(absences, "absences");
    expect(rows.map((r) => r["Date"])).toEqual(["27 November 2026", "20 November 2026", "13 November 2026"]);
    expect(rows[0]).toEqual({ Date: "27 November 2026", Type: "Whole day", Times: "", Reason: "School Business" });
  });
  it("filters by the types and reasons SBHS recorded", () => {
    const rows = displayRows(absences, "absences");
    expect(absenceFilters(rows)).toEqual(["Late", "School Business", "Sick", "Whole day"]);
    expect(rows.filter((r) => matchesAbsenceFilter(r, "Late")).map((r) => r["Date"])).toEqual(["20 November 2026", "13 November 2026"]);
    expect(rows.filter((r) => matchesAbsenceFilter(r, "School Business"))).toHaveLength(1);
    expect(rows.filter((r) => matchesAbsenceFilter(r, "all"))).toHaveLength(3);
  });
});

describe("Due next class", () => {
  const classes = subjectsByCode([{ classCode: "7MAT E", courseName: "Mathematics" }, { classCode: "RC 7E", courseName: "Roll Call RC" }]);
  const days = { member: [
    { date: "2026-11-09", periods: [{ period: "1", startTime: "09:00", classes: [{ classCode: "7MAT E" }] }, { period: "RC", startTime: "08:50", classes: [{ classCode: "RC 7E" }] }] },
    { date: "2026-11-10", periods: [{ period: "2", startTime: "10:05:00", classes: [{ classCode: "7ENG E", class: { courseName: "English" } }] }] },
    { date: "2026-11-11", periods: [{ period: "3", startTime: "11:25", classes: [{ classCode: "7MAT E" }] }] },
  ] };
  const list = datedClasses(days, classes);
  it("reads dated classes with the subject name and period start, without roll call", () => {
    expect(list).toEqual([
      { date: "2026-11-09", start: "09:00", subject: "Mathematics" },
      { date: "2026-11-10", start: "10:05", subject: "English" },
      { date: "2026-11-11", start: "11:25", subject: "Mathematics" },
    ]);
  });
  it("picks the next class of the subject and skips one that has already started", () => {
    expect(nextClass(list, "Mathematics", { date: "2026-11-09", seconds: 8 * 3600 })).toEqual({ date: "2026-11-09", start: "09:00", subject: "Mathematics" });
    expect(nextClass(list, "Mathematics", { date: "2026-11-09", seconds: 9 * 3600 })).toEqual({ date: "2026-11-11", start: "11:25", subject: "Mathematics" });
    expect(dueStamp("2026-11-11", "11:25")).toBe("Wed 11/11, 11:25 am");
  });
  it("skips days without that class and finds nothing when none is timetabled", () => {
    expect(nextClass(list, "English", { date: "2026-11-09", seconds: 0 })?.date).toBe("2026-11-10");
    expect(nextClass(list, "English", { date: "2026-11-10", seconds: 11 * 3600 })).toBeNull();
    expect(nextClass(list, "", { date: "2026-11-09", seconds: 0 })).toBeNull();
  });
});

describe("assessments and examinations", () => {
  const assessments = classAssessments({ member: [
    { id: "a1", date: "2026-12-15T00:00:00+11:00", title: "Essay", subject: "English", timeStart: "2026-12-15T09:00:00+11:00", timeEnd: "2026-12-15T10:00:00+11:00", periodStart: "1", venue: "404", category: "Task", class: { classCode: "7ENG E", courseName: "English" } },
    { id: "a2", date: "2026-12-16T00:00:00+11:00", title: "Yearly Exam", subject: "Mathematics", timeStart: "2026-12-16T00:00:00+11:00", timeEnd: "2026-12-16T00:00:00+11:00", category: "Exam", class: { classCode: "7MAT E" } },
  ] });
  const exams = examinations({ member: [
    { id: "e1", date: "2026-12-16T00:00:00+11:00", name: "Yearly Exam", subject: "Mathematics", timeStart: "2026-12-16T09:00:00+11:00", timeEnd: "2026-12-16T11:00:00+11:00", rooms: ["Great Hall"] },
  ] });
  it("reads name, subject, date, time, type and details, with no time where SBHS records only a date", () => {
    expect(assessments[0]).toMatchObject({ kind: "assessment", title: "Essay", subject: "English", date: "2026-12-15", time: "09:00", end: "10:00", type: "Task", details: ["Period 1", "Venue: 404", "Class 7ENG E"] });
    expect(assessments[1]?.time).toBe("");
    expect(exams[0]).toMatchObject({ kind: "exam", title: "Yearly Exam", time: "09:00", end: "11:00", details: ["Room: Great Hall"] });
  });
  it("keeps an assessment that both replies send once, as the examination", () => {
    const merged = mergeAssessments(assessments, exams);
    expect(merged.map((a) => [a.kind, a.title])).toEqual([["assessment", "Essay"], ["exam", "Yearly Exam"]]);
    expect(merged[1]).toMatchObject({ time: "09:00", type: "Exam", details: ["Room: Great Hall", "Class 7MAT E"] });
    const items = buildCalItems({ school: [], assessments: assessmentEvents(merged), personal: [], homework: [], visibility: { school: true, clipboard: true, personal: true, homework: true } });
    expect(items.map((i) => i.title)).toEqual(["Assessment: Essay", "Exam: Yearly Exam"]);
  });
});
