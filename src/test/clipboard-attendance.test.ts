import { describe, expect, it } from "vitest";

import { attendanceByGroup, attendanceRecords, barTone, dayStatus, preExplainedDates } from "@/lib/clipboard-attendance";
import { adaptDayTimetable as adaptDay } from "@/lib/sbhs/adapters";

const rec = (date: string, activity: string, absent: boolean, explained = false, team: unknown = null) => ({
  id: `${date}-${activity}`, absent, explained,
  session: { title: activity, startDateTime: `${date}T15:30:00`, activity: { name: activity, hexColour: "#ff0000", department: { name: "Sport" } } },
  team,
});

describe("Clipboard attendance", () => {
  it("works out each activity's percentage from attended out of all marked sessions", () => {
    const list = attendanceRecords({ member: [
      rec("2026-12-01", "Basketball - Summer", false), rec("2026-12-02", "Basketball - Summer", true),
      rec("2026-12-03", "Basketball - Summer", false), rec("2026-12-04", "Basketball - Summer", false),
      rec("2026-12-05", "Debating", false),
      { session: { startDateTime: "2026-12-06T10:00:00", activity: { name: "Debating" } } },
    ] });
    expect(attendanceByGroup(list).map((g) => [g.name, g.attended, g.total, g.percent])).toEqual([["Basketball - Summer", 3, 4, 75], ["Debating", 1, 1, 100]]);
  });
  it("colours bars green from 90%, amber from 70% and red below", () => {
    expect([93, 89, 80, 50].map(barTone)).toEqual(["good", "fair", "fair", "low"]);
  });
  it("colours a day as present, some missed, absent, explained or pre-explained", () => {
    const [a, b] = attendanceRecords([rec("2026-12-01", "X", false), rec("2026-12-01", "Y", true)]);
    const [ex] = attendanceRecords([rec("2026-12-02", "X", true, true)]);
    expect(dayStatus([a!], false)).toBe("present");
    expect(dayStatus([a!, b!], false)).toBe("some");
    expect(dayStatus([b!], false)).toBe("absent");
    expect(dayStatus([ex!], false)).toBe("explained");
    expect(dayStatus([], true)).toBe("pre");
    expect(dayStatus([], false)).toBeNull();
    expect([...preExplainedDates([{ startDateTime: "2026-12-07T08:00:00", endDateTime: "2026-12-09T15:00:00" }])]).toEqual(["2026-12-07", "2026-12-08", "2026-12-09"]);
  });
});

describe("Timetable changes", () => {
  it("flags only rooms and teachers that SBHS lists as changed", () => {
    const day = adaptDay({
      date: "2026-12-14",
      timetable: { timetable: { periods: { "1": { title: "EN", room: "101", fullTeacher: "Ms A" }, "2": { title: "MA", room: "202", fullTeacher: "Mr B" } } }, subjects: {} },
      roomVariations: { "1": { roomTo: "305" } },
      classVariations: { "2": { type: "replacement", casualSurname: "Mr C" } },
    });
    expect([day.lessons["1"]?.room, day.lessons["1"]?.roomChanged, day.lessons["1"]?.teacherChanged]).toEqual(["305", true, undefined]);
    expect([day.lessons["2"]?.teacher, day.lessons["2"]?.teacherChanged, day.lessons["2"]?.roomChanged]).toEqual(["Mr C", true, undefined]);
  });
});
