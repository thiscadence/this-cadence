import { describe, expect, it } from "vitest";

import { buildCorePath, coreEndpoint, CORE_ENDPOINTS, itemsOf, nextPageUrl } from "@/lib/sbhs/core";
import { toRows } from "@/lib/sbhs/records";
import { resolveStudentId } from "@/lib/sbhs/student-id";

describe("SBHS Core API endpoints", () => {
  it("defines exactly the 40 unique paths", () => {
    const paths = CORE_ENDPOINTS.map((e) => e.path);
    expect(paths).toHaveLength(40);
    expect(new Set(paths).size).toBe(40);
    expect(new Set(CORE_ENDPOINTS.map((e) => e.key)).size).toBe(40);
  });

  it("every single-item endpoint with an id names an existing collection to take it from", () => {
    for (const e of CORE_ENDPOINTS) {
      if (e.idFrom) expect(coreEndpoint(e.idFrom).collection).toBe(true);
      if (e.params.some((p) => p === "id" || p === "dateId" || p === "teamId")) expect(e.idFrom).toBeTruthy();
    }
  });

  it("fills and encodes path values, and refuses missing ones", () => {
    expect(buildCorePath(coreEndpoint("absence"), { studentId: "12 3", id: "a/b" })).toBe("students/12%203/attendance/absences/a%2Fb");
    expect(() => buildCorePath(coreEndpoint("absences"), {})).toThrow(/studentId/);
  });

  it("follows only a next page the server names on the same host", () => {
    const base = "https://student.sbhs.net.au/api/";
    expect(nextPageUrl({ data: [], links: { next: "/api/x?page=2" } }, base)).toBe("https://student.sbhs.net.au/api/x?page=2");
    expect(nextPageUrl({ next: "https://evil.example/x" }, base)).toBeNull();
    expect(nextPageUrl([1, 2], base)).toBeNull();
    expect(itemsOf({ data: [1] })).toEqual([1]);
  });

  it("turns records into flat rows", () => {
    expect(toRows([{ a: 1, b: { c: "x" }, d: [1, 2] }])).toEqual([{ a: 1, "b.c": "x", d: "2 items" }]);
  });
});

describe("studentId resolution", () => {
  it("uses an explicit student id claim from the verified ID token", () => {
    expect(resolveStudentId({ student_id: "443" }, undefined)).toEqual({ status: "resolved", studentId: "443", source: "id_token" });
  });
  it("uses an explicit studentId field from the Sentral account", () => {
    expect(resolveStudentId({ preferred_username: "u" }, { studentId: 9 })).toEqual({ status: "resolved", studentId: "9", source: "user_account" });
  });
  it("never treats sub, username or other ids as the studentId", () => {
    const r = resolveStudentId({ sub: "1", preferred_username: "u" }, { id: 5, sentralId: 7, username: "u" });
    expect(r.status).toBe("unresolved");
  });
});

describe("Core API records and identity", () => {
  it("drops JSON-LD @ fields from displayed rows and unwraps member", () => {
    expect(toRows({ "@id": "/x", "@type": "T", member: [{ "@id": "/a", id: "1", name: "A" }] })).toEqual([{ id: "1", name: "A" }]);
  });
  it("takes studentId from userinfo's explicit field when the token and account lack one", () => {
    expect(resolveStudentId({}, { id: "u", sentralId: "9", datalayerId: "8" }, { studentId: "123" })).toEqual({ status: "resolved", studentId: "123", source: "userinfo" });
    expect(resolveStudentId({}, { id: "u", sentralId: "9" }, { givenName: "x" }).status).toBe("unresolved");
  });
});
