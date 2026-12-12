// AUTOMATED MOCK TESTS. Every reply here is a fictional fixture shaped after SBHS Core's published OpenAPI
// schemas; no request leaves the test. They check request construction and response handling only.
// They are not, and do not replace, verification against the real SBHS API with a signed-in student.
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/sbhs/auth", () => ({ getAccessToken: async () => "mock-token", endSession: vi.fn() }));

import { fetchCore, fetchIri, type CoreParam } from "@/lib/sbhs/core";
import { attendanceRecords, preExplainedDates } from "@/lib/clipboard-attendance";
import { activitiesById, displayRows, records, sessionEvents } from "@/lib/student-display";
import { STUDENT, activity, activityByAddress, attendanceRecord, collection, department, lateSession, preExplainedAbsence, session, team } from "./fixtures/clipboard";

const BASE = "https://api.sbhs.net.au/api/core/";
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/ld+json; charset=utf-8" } });
const notFound = () => json({ "@type": "Error", title: "An error occurred", detail: "Not Found", status: 404 }, 404);

/** Answers each request from a table of full addresses; anything not in the table is a 404. Records what was asked. */
function mockSbhs(routes: Record<string, unknown>, failures: Record<string, number> = {}) {
  const calls: { url: string; accept: string; auth: string }[] = [];
  vi.stubGlobal("fetch", vi.fn(async (input: URL | string, init?: { headers?: Record<string, string> }) => {
    const url = String(input);
    calls.push({ url, accept: init?.headers?.["Accept"] ?? "", auth: init?.headers?.["Authorization"] ?? "" });
    const status = failures[url];
    if (status !== undefined) return json({ "@type": "Error", title: "An error occurred", status }, status);
    const route = routes[url];
    return route === undefined ? notFound() : json(route);
  }));
  return calls;
}
afterEach(() => vi.unstubAllGlobals());

describe("Clipboard endpoints (mock replies): request construction and parsing", () => {
  const cases: { key: string; values: Partial<Record<CoreParam, string>>; path: string; reply: unknown; check: (data: unknown) => void }[] = [
    { key: "clipboardSessions", values: { studentId: STUDENT }, path: `students/${STUDENT}/clipboard/sessions`, reply: collection("x", [session]),
      check: (d) => expect(sessionEvents(d)).toEqual([{ id: "clipboard-900-2026-03-03", date: "2026-03-03", time: "15:30", end: "17:00", title: "Fixture Training", detail: "Fixture Activity", type: "clipboard" }]) },
    { key: "clipboardActivities", values: {}, path: "clipboard/activities", reply: collection("x", [activity, activityByAddress]),
      check: (d) => expect(activitiesById(d)).toEqual({ "40": { name: "Fixture Activity", department: "Fixture Department", departmentId: "3" }, "41": { name: "Fixture Ensembles", department: "", departmentId: "3" } }) },
    { key: "clipboardActivity", values: { id: "40" }, path: "clipboard/activities/40", reply: activity,
      check: (d) => expect(activitiesById([d])["40"]?.name).toBe("Fixture Activity") },
    { key: "clipboardDepartments", values: {}, path: "clipboard/departments", reply: collection("x", [department]),
      check: (d) => expect(activitiesById(d)["3"]?.name).toBe("Fixture Department") },
    { key: "clipboardDepartment", values: { id: "3" }, path: "clipboard/departments/3", reply: department,
      check: (d) => expect(d).toMatchObject({ id: 3, name: "Fixture Department" }) },
    { key: "clipboardTeam", values: { id: "501" }, path: "clipboard/teams/501", reply: team(501, "Fixture Team A"),
      check: (d) => expect(records([d]).map((r) => [r["id"], r["name"]])).toEqual([[501, "Fixture Team A"]]) },
    { key: "clipboardAttendance", values: { studentId: STUDENT }, path: `students/${STUDENT}/clipboard/attendance`, reply: collection("x", [attendanceRecord]),
      check: (d) => {
        // The roll was marked at 04:42:07 UTC, which is 3:42:07 pm in Sydney (daylight time) on the same date.
        expect(displayRows(d, "clipboardAttendance")).toEqual([{ Activity: "Fixture Activity", Session: "Fixture Training · Fixture Team A", "Session time": "3 March 2026, 3:30 pm – 5:00 pm", Marked: "3 March 2026, 3:42:07 pm", Attendance: "Present" }]);
        expect(attendanceRecords(d)[0]).toMatchObject({ date: "2026-03-03", time: "15:30", activity: "Fixture Activity", team: "Fixture Team A", absent: false });
      } },
    { key: "preExplainedAbsences", values: { studentId: STUDENT }, path: `students/${STUDENT}/clipboard/pre-explained-absences`, reply: collection("x", [preExplainedAbsence]),
      check: (d) => {
        expect(displayRows(d, "preAbsences")).toEqual([{ From: "Mon, 4 May at 8:00 am", Until: "Tue, 5 May at 3:30 pm", Reason: "Fixture appointment", "Away from school": "No", Explained: "Yes" }]);
        expect([...preExplainedDates(d)]).toEqual(["2026-05-04", "2026-05-05"]);
      } },
    { key: "studentTeams", values: { studentId: STUDENT }, path: `students/${STUDENT}/clipboard/teams`, reply: collection("x", [team(501, "Fixture Team A"), team(502, "Fixture Team B", null)]),
      check: (d) => expect(records(d).map((r) => r["name"])).toEqual(["Fixture Team A", "Fixture Team B"]) },
    { key: "studentTeam", values: { studentId: STUDENT, teamId: "501" }, path: `students/${STUDENT}/clipboard/teams/501`, reply: team(501, "Fixture Team A"),
      check: (d) => expect(records([d])[0]?.["name"]).toBe("Fixture Team A") },
  ];

  it("covers all 10 documented Clipboard endpoints", () => {
    expect(cases.map((c) => c.path.replace(STUDENT, "{studentId}").replace(/\/(40|3)$/, "/{id}").replace("teams/501", "teams/{id}")).toSorted()).toEqual([
      "clipboard/activities", "clipboard/activities/{id}", "clipboard/departments", "clipboard/departments/{id}", "clipboard/teams/{id}",
      "students/{studentId}/clipboard/attendance", "students/{studentId}/clipboard/pre-explained-absences", "students/{studentId}/clipboard/sessions",
      "students/{studentId}/clipboard/teams", "students/{studentId}/clipboard/teams/{id}",
    ]);
  });

  it.each(cases)("$key requests its documented address with the bearer token and reads the reply", async ({ key, values, path, reply, check }) => {
    const calls = mockSbhs({ [BASE + path]: reply });
    const data = await fetchCore(key, values);
    expect(calls).toEqual([{ url: BASE + path, accept: "application/ld+json", auth: "Bearer mock-token" }]);
    check(data);
  });

  it("shows a late-evening UTC session on its Sydney date", () => {
    // 13:30 UTC on 30 June is 11:30 pm in Sydney; it ends at 1:00 am on 1 July.
    expect(sessionEvents([lateSession]).map((e) => [e.date, e.time])).toEqual([["2026-06-30", "23:30"], ["2026-07-01", ""]]);
  });

  it("follows view.next until the last page and merges the pages", async () => {
    const first = `${BASE}students/${STUDENT}/clipboard/teams`, second = `${first}?_page=2`;
    const calls = mockSbhs({
      [first]: collection("x", [team(501, "Fixture Team A")], `/api/core/students/${STUDENT}/clipboard/teams?_page=2`),
      [second]: collection("x", [team(502, "Fixture Team B")]),
    });
    expect(records(await fetchCore("studentTeams", { studentId: STUDENT })).map((r) => r["name"])).toEqual(["Fixture Team A", "Fixture Team B"]);
    expect(calls.map((c) => c.url)).toEqual([first, second]);
  });

  it("refuses to send the token to an address outside the Core API", async () => {
    const calls = mockSbhs({});
    await expect(fetchIri("https://example.com/api/core/clipboard/teams/1")).rejects.toThrow();
    expect(calls).toEqual([]);
  });
});
