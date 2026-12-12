import { beforeEach, describe, expect, it } from "vitest";

import { levelProgress, summariseAwards } from "@/lib/awards";
import { categoryNamesById, firstScanIn, issuedAwards, issuedPrizes, rolloverNominations } from "@/lib/student-display";
import { parseCanvasCourseUrl } from "@/lib/canvas";
import { adaptParticipation } from "@/lib/sbhs/adapters";
import { courseLinksStore, saveCourseLink } from "@/lib/store";
import type { Participation } from "@/lib/types";

const row = (year: string, categoryName: string, points: number): Participation =>
  ({ year, activity: "Activity", category: "", categoryName, points, pointsCap: null });

describe("award scheme", () => {
  it("gives one nomination for every 30 points in the same category, over all years", () => {
    const s = summariseAwards([row("2025", "Sports", 40), row("2026", "Sports", 19), row("2026", "Academic", 59)], []);
    expect(s.total).toBe(118);
    // 59 + 59 points: one nomination each, not three from the combined 118.
    expect(s.nominations).toBe(2);
  });

  it("reaches Bronze at 4 nominations and then aims for Silver at 8", () => {
    const s = summariseAwards([row("2026", "Sports", 120)], []);
    expect(s.reached?.name).toBe("Bronze award");
    expect(s.next).toMatchObject({ name: "Silver award", nominations: 8 });
    expect(summariseAwards([row("2026", "Sports", 119)], []).reached).toBeNull();
  });

  it("keeps manual points apart from verified ones and counts them only in their category", () => {
    const s = summariseAwards([row("2026", "Sports", 20)], [
      { id: "a", activity: "Carnival", points: "10", category: "sports" },
      { id: "b", activity: "Unknown", points: "60" },
    ]);
    expect(s).toMatchObject({ verified: 20, manual: 70, total: 90, nominations: 1, verifiedNominations: 0 });
  });

  it("treats an empty award record as no activities", () => {
    expect(adaptParticipation(false)).toEqual([]);
    expect(adaptParticipation({ "0": { year: "2026", activity: "Chess", points: 5 } })).toHaveLength(1);
    expect(() => adaptParticipation("nope")).toThrow();
  });
});

describe("Canvas course links", () => {
  beforeEach(() => courseLinksStore.set([]));

  it("takes the course number from a sydneyboyshigh.instructure.com course address", () => {
    expect(parseCanvasCourseUrl("https://sydneyboyshigh.instructure.com/courses/4348")).toEqual({
      ok: true, courseId: "4348", url: "https://sydneyboyshigh.instructure.com/courses/4348",
    });
    expect(parseCanvasCourseUrl(" sydneyboyshigh.instructure.com/courses/77/assignments?x=1 ")).toMatchObject({ ok: true, courseId: "77" });
  });

  it("refuses other sites and addresses without a course number", () => {
    for (const bad of [
      "", "hello", "https://sydneyboyshigh.instructure.com/", "https://sydneyboyshigh.instructure.com/courses/abc",
      "https://evil.com/courses/4348", "https://sydneyboyshigh.instructure.com.evil.com/courses/4348",
      "https://canvas.instructure.com/courses/4348", "javascript:alert(1)",
    ]) {
      expect(parseCanvasCourseUrl(bad).ok, bad).toBe(false);
    }
  });

  it("saves a course against one class only", () => {
    expect(saveCourseLink("English", "https://sydneyboyshigh.instructure.com/courses/99").ok).toBe(false);
    expect(courseLinksStore.get()).toEqual([]);
    expect(saveCourseLink("Mathematics", "https://sydneyboyshigh.instructure.com/courses/4348", true).ok).toBe(true);
    expect(saveCourseLink("English", "https://sydneyboyshigh.instructure.com/courses/4348", true).ok).toBe(false);
    expect(saveCourseLink("mathematics ", "https://sydneyboyshigh.instructure.com/courses/5000", true).ok).toBe(true);
    expect(courseLinksStore.get()).toEqual([
      { id: "mathematics", className: "mathematics", courseId: "5000", url: "https://sydneyboyshigh.instructure.com/courses/5000" },
    ]);
  });
});

describe("SBHS award records", () => {
  it("uses SBHS's category names so rows with only a category id join the same category", () => {
    const names = categoryNamesById({ member: [{ id: "3", name: "Sports" }] });
    const byId: Participation = { year: "2025", activity: "Rowing", category: "3", categoryName: "", points: 15, pointsCap: null };
    expect(summariseAwards([byId, row("2026", "Sports", 15)], []).nominations).toBe(0);
    expect(summariseAwards([byId, row("2026", "Sports", 15)], [], { categoryNames: names }).nominations).toBe(1);
  });

  it("counts SBHS's rolled-over nominations when higher, and never lowers the figure", () => {
    const rows = [row("2026", "Sports", 60)];
    expect(summariseAwards(rows, [], { recordedNominations: rolloverNominations({ nominationCount: 5 }) })).toMatchObject({ nominations: 5, calculatedNominations: 2 });
    expect(summariseAwards(rows, [], { recordedNominations: 1 }).nominations).toBe(2);
    expect(rolloverNominations({ nominationCount: "5" })).toBeNull();
    expect(rolloverNominations(null)).toBeNull();
  });

  it("folds issued prizes into the award levels", () => {
    const prizes = issuedPrizes([
      { date: "2026-06-01T00:00:00+10:00", prize: { name: "Bronze", nominationsRequired: 4 } },
      { date: "2026-11-01T00:00:00+11:00", prize: { name: "Dux", nominationsRequired: 0 } },
    ]);
    const { levels, otherPrizes } = levelProgress(2, prizes);
    expect(levels[0]).toMatchObject({ name: "Bronze award", done: true, received: "2026-06-01" });
    expect(levels[1]).toMatchObject({ name: "Silver award", done: false, received: null });
    expect(otherPrizes.map((p) => p.name)).toEqual(["Dux"]);
  });

  it("reads badge and decoration names and leaves out rows without one", () => {
    expect(issuedAwards({ member: [{ date: "2026-03-02T00:00:00+11:00", award: { name: "Prefect badge" }, nomination: null }, { award: {} }] }))
      .toEqual([{ name: "Prefect badge", date: "2026-03-02", nomination: "" }]);
  });
});

describe("today's first scan-in", () => {
  const scans = { member: [
    { timestamp: "2026-12-08T22:05:00Z", kioskName: "Library" },      // 9:05 am Sydney, 9 Dec
    { timestamp: "2026-12-08T21:41:00Z", kiosk: { kioskName: "Front Office" }, kioskName: "FO1" }, // 8:41 am Sydney, 9 Dec
    { timestamp: "2026-12-08T03:00:00Z", kioskName: "Gym" },          // the day before
  ] };
  it("picks the earliest scan of the Sydney day with its kiosk name", () => {
    expect(firstScanIn(scans, "2026-12-09")).toEqual({ time: "08:41", exact: "8:41:00 am", kiosk: "Front Office", response: "" });
  });
  it("returns nothing when SBHS has no scan-in for the day, and never makes up a kiosk", () => {
    expect(firstScanIn(scans, "2026-12-10")).toBeNull();
    expect(firstScanIn([], "2026-12-09")).toBeNull();
    expect(firstScanIn([{ timestamp: "2026-12-09T08:30:00" }], "2026-12-09")).toEqual({ time: "08:30", exact: "8:30:00 am", kiosk: "", response: "" });
  });
});
