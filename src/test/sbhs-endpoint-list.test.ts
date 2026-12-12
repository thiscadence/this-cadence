import { describe, expect, it } from "vitest";

import { CORE_ENDPOINTS } from "@/lib/sbhs/core";
import { fieldShapes } from "@/lib/sbhs/endpoint-check";
import { ENDPOINT_SECTIONS, endpointFor } from "@/lib/sbhs/endpoint-list";

const of = (section: string, path: string) => ENDPOINT_SECTIONS.find((s) => s.section === section)?.entries.find((e) => e.path === path)?.description;

describe("SBHS endpoint list", () => {
  it("keeps every section and every repeated entry of the supplied list", () => {
    expect(ENDPOINT_SECTIONS.map((s) => [s.section, s.entries.length])).toEqual([
      ["Administration", 1], ["Assessments", 2], ["Calendar", 5], ["Student", 22], ["Attendance", 6], ["Award Scheme", 14], ["Clipboard", 10], ["Timetable", 5],
    ]);
  });
  it("serves every listed address with one definition, and lists all 40 defined endpoints", () => {
    const listed = ENDPOINT_SECTIONS.flatMap((s) => s.entries.map((e) => endpointFor(e.path).key));
    expect(new Set(listed)).toEqual(new Set(CORE_ENDPOINTS.map((e) => e.key)));
    expect(new Set(listed).size).toBe(40);
    expect(() => endpointFor("/not/an/endpoint")).toThrow();
  });
  it("keeps descriptions as supplied, including the ones written differently between sections", () => {
    expect(of("Clipboard", "/clipboard/teams/{id}")).toBe("Get a team");
    expect(of("Student", "/students/{studentId}/award-scheme/decorations")).toBe("Retrieves student decorative awards from presentation nights");
    expect(of("Award Scheme", "/students/{studentId}/award-scheme/decorations")).toBe("Retrieves student decorative awards from presentation nights");
    expect(of("Student", "/students/{studentId}/timetable/dates")).toBe("Retrieves the collection of timetable/date resources");
    expect(of("Timetable", "/students/{studentId}/timetable/dates")).toBe("Retrieves the collection of timetable/date resources.");
  });
  it("reports the kind of value in each field without any value", () => {
    const shapes = fieldShapes([
      { "@id": "/api/core/clipboard/teams/1", id: 1, name: "", activity: "/api/core/clipboard/activities/5", category: null },
      { id: 2, name: "Secret team", activity: { id: 5, name: "Secret activity" }, category: "A" },
    ]);
    expect(shapes).toEqual([
      "id: number ×2",
      "name: empty text ×1, text ×1",
      "activity: address of another record ×1, record (id, name) ×1",
      "category: empty ×1, text ×1",
    ]);
    expect(shapes.join(" ")).not.toMatch(/Secret|clipboard/);
    expect(fieldShapes(["/api/core/clipboard/teams/1"])).toEqual(["(item): address of another record ×1"]);
  });
});
