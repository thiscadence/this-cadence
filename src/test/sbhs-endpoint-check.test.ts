import { afterEach, describe, expect, it, vi } from "vitest";

import { SbhsError } from "@/lib/sbhs/client";
import { CORE_ENDPOINTS, fetchCore } from "@/lib/sbhs/core";
import { classify, pickId, runEndpointChecks } from "@/lib/sbhs/endpoint-check";

vi.mock("@/lib/sbhs/client", async (orig) => {
  const real = await orig<typeof import("@/lib/sbhs/client")>();
  return { ...real, sbhsGet: vi.fn() };
});
const client = await import("@/lib/sbhs/client");
const sbhsGet = vi.mocked(client.sbhsGet);
afterEach(() => sbhsGet.mockReset());

const ctx = { username: "u", studentId: "S1", date: "2026-12-08", year: "2026" };

describe("connection check outcomes", () => {
  it("tells every failure kind apart", () => {
    expect(classify(new SbhsError("x", 401)).status).toBe("auth");
    expect(classify(new SbhsError("x", 403)).status).toBe("forbidden");
    expect(classify(new SbhsError("x", 404)).status).toBe("not-found");
    expect(classify(new SbhsError("x", 400)).status).toBe("invalid-id");
    expect(classify(new SbhsError("x", 503)).status).toBe("server");
    expect(classify(new SbhsError("x", 0)).status).toBe("network");
  });

  it("checks all 40 endpoints, each once, even when every call fails", async () => {
    const seen: string[] = [];
    const out = await runEndpointChecks(ctx, (r) => seen.push(r.key), async () => { throw new SbhsError("no", 403); });
    expect(out).toHaveLength(40);
    expect(new Set(seen)).toEqual(new Set(CORE_ENDPOINTS.map((e) => e.key)));
    for (const r of out) expect(CORE_ENDPOINTS.find((e) => e.key === r.key)?.idFrom ? r.status === "skipped" : r.status === "forbidden").toBe(true);
  });

  it("skips student endpoints with a reason when studentId isn't verified", async () => {
    const fetcher = vi.fn(async () => []);
    const out = await runEndpointChecks({ ...ctx, studentId: null }, () => {}, fetcher);
    for (const r of out.filter((r) => r.path.includes("{studentId}"))) {
      expect(r.status).toBe("skipped");
      expect(r.note).toMatch(/studentId/);
    }
    for (const call of fetcher.mock.calls as unknown[][]) expect(JSON.stringify(call)).not.toContain("studentId\":null");
  });

  it("takes ids only from real records with an id field", () => {
    expect(pickId({ ok: true, list: [] }, "awards", ["id"])).toHaveProperty("skip");
    expect(pickId({ ok: false, reason: "403" }, "awards", ["id"])).toHaveProperty("skip");
    expect(pickId({ ok: true, list: [1, "a"] }, "awards", ["id"])).toHaveProperty("invalid");
    expect(pickId({ ok: true, list: [{ name: "x" }] }, "awards", ["id"])).toHaveProperty("invalid");
    expect(pickId({ ok: true, list: [{ id: "" }, { id: 7 }] }, "awards", ["id"])).toEqual({ id: "7" });
  });

  it("uses the collection's id and reports a 404 for it", async () => {
    const fetcher = vi.fn<typeof fetchCore>(async (key, values = {}) => {
      if (key === "awards") return [{ id: 42 }];
      if (key === "award") { expect(values["id"]).toBe("42"); throw new SbhsError("nf", 404); }
      return [];
    });
    const out = await runEndpointChecks(ctx, () => {}, fetcher);
    const award = out.find((r) => r.key === "award");
    expect(award?.status).toBe("not-found");
    expect(out.find((r) => r.key === "awards")?.status).toBe("pass");
    expect(out.find((r) => r.key === "nominations")?.status).toBe("empty");
  });

  it("never asks the check to end the session", async () => {
    const fetcher = vi.fn(async () => []);
    await runEndpointChecks(ctx, () => {}, fetcher);
    for (const call of fetcher.mock.calls as unknown[][]) expect(call[3]).toEqual({ endSessionOnRevoked: false });
  });

  it("report results hold no student id or username", async () => {
    const out = await runEndpointChecks(ctx, () => {}, async () => [{ id: 1, name: "Secret Name" }]);
    const text = JSON.stringify(out);
    expect(text).not.toContain("S1");
    expect(text).not.toContain("Secret Name");
  });
});

describe("pagination", () => {
  it("merges server-named pages and stops on a repeated page", async () => {
    sbhsGet
      .mockResolvedValueOnce({ data: [1], next: "/api/award-scheme/awards?page=2" })
      .mockResolvedValueOnce({ data: [2], next: "/api/award-scheme/awards?page=2" });
    expect(await fetchCore("awards")).toEqual([1, 2]);
    expect(sbhsGet).toHaveBeenCalledTimes(2);
  });
  it("fails rather than silently dropping a page that isn't a list", async () => {
    sbhsGet.mockResolvedValueOnce({ data: [1], next: "/api/x?p=2" }).mockResolvedValueOnce({ oops: true });
    await expect(fetchCore("awards")).rejects.toThrow(/wasn't a list/);
  });
});
