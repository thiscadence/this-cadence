import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/sbhs/auth", () => ({ getAccessToken: async () => "t", endSession: vi.fn() }));
vi.mock("@/lib/store", () => ({ isDemo: () => false }));

import { describeUnreadable, sbhsGet, SbhsError } from "@/lib/sbhs/client";
import { classify } from "@/lib/sbhs/endpoint-check";
import { fetchCore, itemsOf } from "@/lib/sbhs/core";

// The real reply SBHS sent on 2026-12-08 for a Core path with an unusable token: HTTP 200, text/html, PHP crash.
const PHP_CRASH = `<br />\n<b>Fatal error</b>:  Uncaught InvalidArgumentException: Unsupported input in /srv/www/apps/x/CompactSerializer.php:66\nStack trace:\n#0 ...`;

const reply = (body: string, type: string, status = 200) => new Response(body, { status, headers: { "content-type": type } });

afterEach(() => vi.unstubAllGlobals());

describe("SBHS replies", () => {
  it("treats a 200 PHP crash page as an SBHS server error, keeping only the exception class", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => reply(PHP_CRASH, "text/html; charset=UTF-8")));
    const err = await sbhsGet("award-scheme/awards", {}, true).catch((e: unknown) => e);
    if (!(err instanceof SbhsError)) throw new Error("Expected an SbhsError.");
    expect(err.status).toBe(502);
    expect(err.detail).toBe("text/html, PHP fatal error (InvalidArgumentException)");
    expect(err.message).not.toContain("/srv/");
    expect(classify(err).status).toBe("server");
  });

  it("describes other non-JSON replies by content type only", () => {
    expect(describeUnreadable("text/html", "<html><title>Not Found</title></html>")).toEqual({ serverError: false, detail: 'text/html, page titled "Not Found"' });
    expect(describeUnreadable(null, "")).toEqual({ serverError: false, detail: "no content type, empty body" });
  });

  it("reads a 204 reply as no data instead of an error", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 204 })));
    await expect(sbhsGet("x", {}, true)).resolves.toBeNull();
  });

  it("accepts a JSON reply even when the content type isn't JSON", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => reply('[{"id":1}]', "text/html")));
    await expect(sbhsGet("x", {}, true)).resolves.toEqual([{ id: 1 }]);
  });

  it("finds the list in a bare array or a data/items/results envelope, and nothing in a single object", () => {
    expect(itemsOf([1])).toEqual([1]);
    expect(itemsOf({ data: [1] })).toEqual([1]);
    expect(itemsOf({ items: [] })).toEqual([]);
    expect(itemsOf({ results: [2] })).toEqual([2]);
    expect(itemsOf({ id: 1 })).toBeNull();
  });

  it("returns an empty collection as an empty list, not an error", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => reply('{"data":[]}', "application/json")));
    await expect(fetchCore("awards")).resolves.toEqual([]);
  });

  it("lets one failing endpoint fail on its own while another still loads", async () => {
    vi.stubGlobal("fetch", vi.fn(async (u: URL) => (String(u).includes("prizes") ? reply(PHP_CRASH, "text/html") : reply('[{"id":3}]', "application/json"))));
    const [a, b] = await Promise.allSettled([fetchCore("prizes"), fetchCore("awards")]);
    expect(a.status).toBe("rejected");
    expect(b).toEqual({ status: "fulfilled", value: [{ id: 3 }] });
  });
});

describe("SHS Core API (JSON-LD)", () => {
  it("requests the documented Core API server with JSON-LD and the bearer token", async () => {
    const f = vi.fn<(u: URL, i?: RequestInit) => Promise<Response>>(async () => reply('{"member":[]}', "application/ld+json"));
    vi.stubGlobal("fetch", f);
    await fetchCore("enrolments", { studentId: "S" });
    const [url, init] = f.mock.calls[0]!;
    expect(String(url)).toBe("https://api.sbhs.net.au/api/core/students/S/enrolments");
    const headers = new Headers(init?.headers);
    expect(headers.get("Accept")).toBe("application/ld+json");
    expect(headers.get("Authorization")).toBe("Bearer t");
  });

  it("keeps legacy JSON endpoints on the Student Portal server", async () => {
    const f = vi.fn<(u: URL) => Promise<Response>>(async () => reply("{}", "application/json"));
    vi.stubGlobal("fetch", f);
    await sbhsGet("timetable/bells.json");
    expect(String(f.mock.calls[0]![0])).toBe("https://student.sbhs.net.au/api/timetable/bells.json");
  });

  it("merges member lists across view.next pages", async () => {
    const pages: Record<string, string> = {
      "https://api.sbhs.net.au/api/core/award-scheme/awards": '{"@id":"/api/core/award-scheme/awards","member":[{"id":"1"}],"totalItems":2,"view":{"next":"/api/core/award-scheme/awards?_page=2"}}',
      "https://api.sbhs.net.au/api/core/award-scheme/awards?_page=2": '{"member":[{"id":"2"}],"totalItems":2,"view":{}}',
    };
    vi.stubGlobal("fetch", vi.fn(async (u: URL) => reply(pages[String(u)]!, "application/ld+json")));
    await expect(fetchCore("awards")).resolves.toEqual([{ id: "1" }, { id: "2" }]);
  });

  it("reads an empty JSON-LD collection as empty", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => reply('{"member":[],"totalItems":0}', "application/ld+json")));
    await expect(fetchCore("prizes")).resolves.toEqual([]);
  });
});
