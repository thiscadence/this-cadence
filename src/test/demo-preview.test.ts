import { QueryClient } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";

import { importSchoolData } from "@/lib/school-data";
import { tokensStore } from "@/lib/sbhs/auth";
import { sbhsGet } from "@/lib/sbhs/client";
import { createStore } from "@/lib/store";

afterEach(() => {
  tokensStore.set(null);
  sessionStorage.clear();
  localStorage.removeItem("cadence.test-no-demo");
  vi.unstubAllGlobals();
});

describe("real SBHS data only", () => {
  it("an old demo flag cannot provide authenticated school data", async () => {
    sessionStorage.setItem("cadence.demo.on", "1");
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    await expect(sbhsGet("details/userinfo.json", {}, true)).rejects.toThrow("Log in with SBHS");
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("a failed profile request fails the import instead of substituting sample data", async () => {
    tokensStore.set({ accessToken: "test", refreshToken: null, expiresAt: Date.now() + 3_600_000 });
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 403 })));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    await expect(importSchoolData(client, () => {})).rejects.toThrow("SBHS didn't allow access");
    expect(client.getQueryData(["sbhs", "profile"])).toBeUndefined();
    expect(client.getQueryCache().find({ queryKey: ["sbhs", "profile"] })?.state.status).toBe("error");
  });

  it("old demo records cannot replace device-local user data", () => {
    sessionStorage.setItem("cadence.demo.on", "1");
    sessionStorage.setItem("cadence.demo.test-no-demo", JSON.stringify(["sample"]));
    localStorage.setItem("cadence.test-no-demo", JSON.stringify(["user-created"]));
    const store = createStore<string[]>("test-no-demo", [], (raw) => Array.isArray(raw) ? raw.filter((v): v is string => typeof v === "string") : []);
    expect(store.get()).toEqual(["user-created"]);
  });
});
