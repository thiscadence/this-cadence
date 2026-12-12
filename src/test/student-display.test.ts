import { describe, expect, it } from "vitest";
import { buildCalItems, layoutDay } from "@/lib/calendar";
import { absenceLabel, awardsById, awardsNeedList, displayRows, housePoints, localStamp, sessionEvents } from "@/lib/student-display";

// The comma after the weekday depends on the runtime's locale data, so both forms are accepted.
describe("student-facing SBHS projections", () => {
  it("converts instants to Sydney and preserves Sydney wall dates", () => {
    expect(localStamp("2026-12-09T04:30:00Z")).toEqual({ date: "2026-12-09", time: "15:30" });
    expect(localStamp("2026-07-09T05:30:00Z")).toEqual({ date: "2026-07-09", time: "15:30" });
    expect(localStamp("2026-12-09T15:30:00")).toEqual({ date: "2026-12-09", time: "15:30" });
  });
  it("puts all Clipboard sessions into calendar days with local times", () => {
    const events = sessionEvents({ member: [{ id: 1, title: "Training", startDateTime: "2026-12-09T04:30:00Z", endDateTime: "2026-12-10T05:30:00Z" }] });
    expect(events.map((e) => [e.title, e.date, e.time])).toEqual([["Training", "2026-12-09", "15:30"], ["Training", "2026-12-10", ""]]);
    expect(sessionEvents([])).toEqual([]);
    expect(() => sessionEvents([{ title: "Training" }])).toThrow();
  });
  it("leaves the year adviser group and roll call out of the class list", () => {
    const classes = [
      { classCode: "7YA EFM", courseName: "Year Adviser" },
      { classCode: "RC 7E", courseName: "Roll Call RC" },
      { classCode: "7MAT E", courseName: "Mathematics" },
    ];
    expect(displayRows(classes, "classes").map((r) => r["Class Code"])).toEqual(["7MAT E"]);
  });
  it("leaves Flexible Late records out of the absences and keeps the reason of every other absence", () => {
    const rows = displayRows([
      { date: "2026-11-27", type: "Whole day", timeStart: null, timeEnd: null, reason: { description: "School Business" } },
      { date: "2026-11-26", type: "partial", reason: { description: "Flexible Late" } },
    ], "absences");
    expect(rows).toEqual([{ Date: "27 November 2026", Type: "Whole day", Times: "", Reason: "School Business" }]);
  });
  it("shows the four requested class fields", () => {
    expect(displayRows([{ classCode: "11MAT1", courseName: "Maths", yearGroup: 11, faculty: "Mathematics", priority: 9 }], "classes")).toEqual([{ "Class Code": "11MAT1", "Course Name": "Maths", "Year Group": "11", Faculty: "Mathematics" }]);
  });
  it("shows readable session times and scan type without technical identifiers", () => {
    expect(displayRows([{ title: "Training", startDateTime: "2026-12-09T04:30:00Z" }], "sessions")[0]?.["Starts"]).toContain("3:30 pm");
    expect(displayRows([{ timestamp: "2026-12-09T04:30:00Z", kioskName: "Library", studentId: "private" }], "scans")[0]).toEqual({ "When scanned": expect.stringMatching(/^Wed,? 9 Dec at 3:30 pm$/), Scanner: "Library" });
  });
  it("shows each Clipboard attendance record with its activity, session and the exact Sydney time it was marked, newest first", () => {
    const rows = displayRows([
      { absent: false, session: { title: "Training", activity: { name: "Cricket" }, startDateTime: "2026-07-01T05:30:00Z", endDateTime: "2026-07-01T07:00:00Z" }, team: { name: "First XI" }, roll: { timeMarked: "2026-07-01T05:40:12Z", timeEdited: null } },
      { absent: true, explained: true, session: { title: "Rehearsal", activity: { name: "Orchestra" }, startDateTime: "2026-12-09T04:30:00Z", endDateTime: "2026-12-09T05:30:00Z" }, roll: { timeMarked: "2026-12-09T04:35:07Z", timeEdited: "2026-12-09T06:01:00Z" } },
    ], "clipboardAttendance");
    expect(rows).toEqual([
      { Activity: "Orchestra", Session: "Rehearsal", "Session time": "9 December 2026, 3:30 pm – 4:30 pm", Marked: "9 December 2026, 3:35:07 pm (edited 9 December 2026, 5:01:00 pm)", Attendance: "Absent (explained)" },
      { Activity: "Cricket", Session: "Training · First XI", "Session time": "1 July 2026, 3:30 pm – 5:00 pm", Marked: "1 July 2026, 3:40:12 pm", Attendance: "Present" },
    ]);
  });
  it("leaves the marked time empty when SBHS sends no roll time, instead of using the session time", () => {
    expect(displayRows([{ session: { title: "Training", startDateTime: "2026-12-09T04:30:00Z" }, roll: {}, absent: false }], "clipboardAttendance")[0]?.["Marked"]).toBe("");
  });
  it("shows each award with its date, name, points category and the exact points SBHS records", () => {
    const issued = [
      { date: "2026-03-02T00:00:00Z", award: { id: "A2", name: "Chess captain", points: 15, housePoints: 3, category: "/api/core/award-scheme/categories/4" } },
      { date: "2026-12-09T04:30:00Z", award: { name: "Top in Maths", points: 30, category: { id: "1", name: "Academic" } } },
      { date: "2026-01-05", award: { name: "Unknown", category: "/api/core/award-scheme/categories/99" } },
      { date: "2026-01-04", award: "/api/core/award-scheme/awards/A9" },
      { date: "2026-01-03", award: { name: "Zero", points: 0, category: { name: "Sport" } } },
    ];
    const rows = displayRows(issued, "awards", { categoryNames: { "4": "Co-curricular Performing Arts" }, awards: awardsById([{ id: "A9", name: "Swimming carnival", points: 5, category: { id: "7", name: "Sport" } }, { id: "A2", name: "Other name", points: 99 }]) });
    expect(rows).toEqual([
      { Date: "9 December 2026", Award: "Top in Maths", "Points category": "Academic", Points: "30" },
      { Date: "2 March 2026", Award: "Chess captain", "Points category": "Co-curricular Performing Arts", Points: "15" },
      { Date: "5 January 2026", Award: "Unknown", "Points category": "", Points: "" },
      { Date: "4 January 2026", Award: "Swimming carnival", "Points category": "Sport", Points: "5" },
      { Date: "3 January 2026", Award: "Zero", "Points category": "Sport", Points: "0" },
    ]);
    expect(awardsNeedList(issued)).toBe(true);
    expect(awardsNeedList(issued.slice(0, 2))).toBe(false);
  });
  it("leaves out the reason Flexible and keeps every other reason", () => {
    const rows = displayRows([
      { date: "2026-07-30", type: "partial", reason: { description: "Flexible" } },
      { date: "2026-07-29", type: "partial", reason: { description: " flexible " } },
      { date: "2026-07-28", type: "whole", reason: { description: "Leave" } },
      { date: "2026-07-27", type: "whole", reason: { description: "Flexible learning leave" } },
    ], "absences");
    expect(rows.map((r) => r["Reason"])).toEqual(["", "", "Leave", "Flexible learning leave"]);
    expect(rows).toHaveLength(4);
  });
  it("places overlapping calendar entries side by side and keeps Clipboard sessions on their date", () => {
    const school = sessionEvents([{ id: 1, title: "Training", startDateTime: "2026-12-09T04:30:00Z", endDateTime: "2026-12-09T06:00:00Z" }]);
    const items = buildCalItems({
      school, homework: [], visibility: { school: true, clipboard: true, personal: true, homework: true },
      personal: [{ id: "p", title: "Tutor", start: "2026-12-09T16:00:00", end: "2026-12-09T17:30:00", allDay: false, calendar: "personal", category: "study", notes: "" },
        { id: "q", title: "Dinner", start: "2026-12-09T18:00:00", end: "2026-12-09T19:00:00", allDay: false, calendar: "personal", category: "personal", notes: "" }],
    });
    expect(items.map((i) => [i.title, i.date, i.time, i.end])).toEqual([["Training", "2026-12-09", "15:30", "17:00"], ["Tutor", "2026-12-09", "16:00", "17:30"], ["Dinner", "2026-12-09", "18:00", "19:00"]]);
    expect(layoutDay(items).map((p) => [p.item.title, p.start, p.end, p.lane, p.lanes])).toEqual([["Training", 930, 1020, 0, 2], ["Tutor", 960, 1050, 1, 2], ["Dinner", 1080, 1140, 0, 1]]);
  });
  it("uses issued award names and nominations with their actual year", () => {
    const r = [{ date: "2026-12-09T04:30:00Z", award: { name: "Sport award" }, nomination: { name: "Sport 2" } }];
    expect(displayRows(r, "awards")[0]?.["Award"]).toBe("Sport award");
    expect(displayRows(r, "nominations")).toEqual([{ Year: "2026", Nomination: "Sport 2" }]);
    expect(displayRows([{ award: { name: "Other" } }], "nominations")).toEqual([]);
    expect(displayRows([{ date: "2026-12-09", prize: { name: "Bronze" } }], "prizes")[0]?.["Prize"]).toBe("Bronze");
  });
  it("keeps only current-year numerical house points", () => {
    expect(housePoints([{ context: 2025, name: "Old", points: 900 }, { context: 2026, name: "House", points: 42 }], "2026")).toEqual([{ name: "House", points: 42, colour: null }]);
    expect(housePoints([{ context: 2026, name: "Low", points: 5, color: "00ff00" }, { context: 2026, name: "High", points: 50, color: "#B00020" }, { context: 2026, name: "Mid", points: 20, color: "url(x)" }], "2026"))
      .toEqual([{ name: "High", points: 50, colour: "#B00020" }, { name: "Mid", points: 20, colour: null }, { name: "Low", points: 5, colour: "#00ff00" }]);
    expect(() => housePoints([{ context: 2026, name: "House", points: "42" }], "2026")).toThrow();
  });
  it("simplifies absences and pre-explained records", () => {
    expect(displayRows([{ date: "2026-07-30T00:00:00+10:00", type: "partial", timeStart: "2026-07-30T00:55:00Z", timeEnd: "2026-07-30T05:10:00Z", reason: { description: "Leave" }, studentId: "private" }], "absences"))
      .toEqual([{ Date: "30 July 2026", Type: "Part day", Times: "10:55–15:10", Reason: "Leave" }]);
    expect(displayRows([{ date: "2026-12-09", type: "Whole day", timeStart: null, timeEnd: null, reason: { description: "Sick" } }], "absences")[0]).toEqual({ Date: "9 December 2026", Type: "Whole day", Times: "", Reason: "Sick" });
    expect(absenceLabel("whole_day", null)).toBe("Whole day");
    expect(absenceLabel("late_arrival", null)).toBe("Late arrival");
    expect(absenceLabel("", null)).toBe("");
    expect(Object.keys(displayRows([{ reason: "Appointment" }], "preAbsences")[0] ?? {})).toEqual(["From", "Until", "Reason", "Away from school", "Explained"]);
  });
});
