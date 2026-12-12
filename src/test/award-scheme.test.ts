// Mocked tests: these replies are written from the field names in SBHS Core's OpenAPI schemas, not from a real student's data.
import { describe, expect, it } from "vitest";

import { buildScheme, planEntry, projectPlan, type SchemeInput } from "@/lib/awards";
import { enrolledSubjects, issuedRecords, nominationRules, prizeRules, schemeAwards, schemeCategories } from "@/lib/student-display";
import { clashes, orderDay, type Row } from "@/lib/timetable";

const categories = schemeCategories({ member: [
  { id: "SPT", name: "Sport", group: 1, archived: false, type: "points" },
  { id: "ACA", name: "Academic", group: 2, archived: false, type: "points" },
  { id: "LDR", name: "Leadership", group: 3, archived: false, type: "points" },
] });
const rules = nominationRules({ member: [
  { id: 1, name: "Sport nomination", fromGroup: 1, pointsRequired: 30, tier: 1, award: "/api/core/award-scheme/awards/N1", category: null },
  { id: 2, name: "Academic nomination", fromGroup: 2, pointsRequired: 30, tier: 1, award: null, category: null },
  { id: 3, name: "Leadership nomination", fromGroup: 3, pointsRequired: 30, tier: 1, award: null, category: null },
] }, categories);
const prizes = prizeRules({ member: [
  { id: 2, tier: 2, name: "Silver", nominationsRequired: 8 },
  { id: 1, tier: 1, name: "Bronze", nominationsRequired: 4 },
] });
const award = (id: number, date: string, name: string, category: string, points: number, nomination: unknown = null) =>
  ({ id, date, studentId: "private", award: { id: `A${id}`, name, points, category: `/api/core/award-scheme/categories/${category}`, tier: 0, archived: false }, nomination });
const input = (issued: unknown[], extra: Partial<SchemeInput> = {}): SchemeInput =>
  ({ issued: issuedRecords({ member: issued }, { rules, categories }), rules, categories: Object.values(categories), prizes, issuedPrizes: [], rollover: null, ...extra });

describe("award scheme from SBHS records", () => {
  it("does not treat a nomination as issued just because the points are there", () => {
    const scheme = buildScheme(input([
      award(1, "2026-03-01T00:00:00+11:00", "First XI cricket", "SPT", 20),
      award(2, "2026-05-01T00:00:00+10:00", "Swimming carnival", "SPT", 45),
      award(3, "2026-06-01T00:00:00+10:00", "Sport nomination", "SPT", 0, { id: 1, name: "Sport nomination", fromGroup: 1, pointsRequired: 30, tier: 1 }),
      award(4, "2025-06-01T00:00:00+10:00", "Dux of year", "ACA", 10),
    ]));
    const sport = scheme.categories.find((c) => c.name === "Sport");
    // 65 sport points reach two nominations; SBHS has issued one, so one is pending and only one counts.
    expect(sport).toMatchObject({ points: 65, required: 90, reached: 2, issued: 1, pending: 1 });
    expect(scheme.totalNominations).toBe(1);
    expect(scheme.pendingNominations).toBe(1);
    expect(scheme.categories.find((c) => c.name === "Academic")).toMatchObject({ points: 10, required: 30, reached: 0, issued: 0, pending: 0 });
    // A category with a rule but no points yet is still listed.
    expect(scheme.categories.find((c) => c.name === "Leadership")).toMatchObject({ points: 0, required: 30 });
  });

  it("keeps nominations apart from issued awards and groups them by year with category names", () => {
    const nomination = (id: number, date: string, rule: number) => award(id, date, "Nomination", "SPT", 0, `/api/core/award-scheme/nominations/${rule}`);
    const scheme = buildScheme(input([
      award(1, "2026-03-01", "First XI cricket", "SPT", 20),
      nomination(2, "2026-04-01", 1), nomination(3, "2026-08-01", 1), nomination(4, "2026-09-01", 2), nomination(5, "2025-09-01", 1),
    ]));
    expect(scheme.awards.map((a) => a.award?.name)).toEqual(["First XI cricket"]);
    expect(scheme.awards[0]).toMatchObject({ date: "2026-03-01", award: { points: 20, category: { name: "Sport" } } });
    expect(scheme.nominations).toHaveLength(4);
    expect(scheme.nominationYears).toEqual([
      { year: "2026", total: 3, groups: [{ name: "Sport", count: 2 }, { name: "Academic", count: 1 }] },
      { year: "2025", total: 1, groups: [{ name: "Sport", count: 1 }] },
    ]);
  });

  it("works out the current tier and the next tier's requirement from SBHS's prize list", () => {
    const five = Array.from({ length: 5 }, (_, i) => award(i + 1, "2026-02-01", "Nomination", "SPT", 0, { id: 1, fromGroup: 1, pointsRequired: 30 }));
    const scheme = buildScheme(input(five));
    expect(scheme.current?.name).toBe("Bronze");
    expect(scheme.next).toMatchObject({ name: "Silver", nominationsRequired: 8 });
    expect(buildScheme(input([])).current).toBeNull();
    // SBHS's carried-over count adds nominations the issued list doesn't show, and never lowers the figure.
    expect(buildScheme(input(five, { rollover: 9 })).totalNominations).toBe(9);
    expect(buildScheme(input(five, { rollover: 2 })).totalNominations).toBe(5);
  });

  it("adds planned awards to a projection only, never to the real record", () => {
    const scheme = buildScheme(input([award(1, "2026-03-01", "First XI cricket", "SPT", 20)]));
    const list = schemeAwards({ member: [{ id: "X1", name: "Rowing eight", points: 15, category: { id: "SPT", name: "Sport", group: 1 }, tier: 0, archived: false }] }, categories);
    const plan = [planEntry(list[0]!, "p1")];
    expect(plan[0]).toMatchObject({ name: "Rowing eight", category: "Sport", points: 15 });
    const sport = projectPlan(scheme, plan, rules).find((p) => p.name === "Sport");
    expect(sport).toMatchObject({ planned: 15, points: 35, required: 60, reached: 1, extra: 1 });
    expect(scheme.categories.find((c) => c.name === "Sport")).toMatchObject({ points: 20, reached: 0 });
    expect(scheme.totalNominations).toBe(0);
  });
});

describe("homework subjects", () => {
  it("offers the student's enrolled course names, without the year adviser group or roll call", () => {
    expect(enrolledSubjects({ member: [
      { classCode: "7YA EFM", courseName: "Year Adviser" },
      { classCode: "RC 7E", courseName: "Roll Call RC" },
      { classCode: "7SCI E", courseName: "Science" },
      { classCode: "7MAT E", courseName: "Mathematics" },
      { classCode: "7MAT X", courseName: "Mathematics" },
    ] })).toEqual(["Mathematics", "Science"]);
  });
});

const row = (id: string, kind: Row["kind"], start: string, end: string | null): Row => ({ id, kind, label: id, start, end, lesson: kind === "class" ? { period: id, title: id, teacher: "", room: "", note: "" } : null });

describe("My day timeline", () => {
  const rows = [row("Maths", "class", "09:00", "10:00"), row("Lunch", "break", "12:25", "13:05"), row("Sport", "class", "13:05", "15:10"), row("End", "end", "15:10", null)];
  const ids = (extras: { id: string; time: string }[]) => orderDay(rows, extras, null).map((e) => (e.type === "row" ? e.row.id : e.type === "extra" ? e.item.id : "scan"));

  it("puts a 1:00 pm Clipboard session between the 12:25 pm lunch break and the 1:05 pm Sport class", () => {
    expect(ids([{ id: "Chess club", time: "13:00" }])).toEqual(["Maths", "Lunch", "Chess club", "Sport", "End"]);
  });
  it("sorts every activity by its own start time, whichever source it comes from", () => {
    expect(ids([{ id: "Debating", time: "15:30" }, { id: "Band", time: "07:30" }, { id: "Tutoring", time: "09:30" }, { id: "Excursion", time: "" }]))
      .toEqual(["Excursion", "Band", "Maths", "Tutoring", "Lunch", "Sport", "End", "Debating"]);
  });
  it("keeps overlapping activities, in start order, and says which class a session runs into", () => {
    expect(ids([{ id: "Rehearsal", time: "09:00" }, { id: "Assembly", time: "09:00" }])).toEqual(["Maths", "Rehearsal", "Assembly", "Lunch", "Sport", "End"]);
    expect(clashes(rows, { time: "13:00", end: "13:40" }).map((r) => r.id)).toEqual(["Sport"]);
    expect(clashes(rows, { time: "13:00" })).toEqual([]);
    expect(clashes(rows, { time: "" })).toEqual([]);
  });
});
