import { afterEach, describe, expect, it, vi } from "vitest";

import { getAccessToken, sessionEndedStore, tokensStore } from "@/lib/sbhs/auth";
import { sbhsToken } from "@/lib/sbhs/token.functions";

vi.mock("@/lib/sbhs/token.functions", () => ({ sbhsToken: vi.fn(), getSbhsConfig: vi.fn() }));
const exchange = vi.mocked(sbhsToken);

const expired = { accessToken: "old-access", refreshToken: "refresh-1", expiresAt: Date.now() - 1000 };

afterEach(() => {
  tokensStore.set(null);
  sessionEndedStore.set(false);
  exchange.mockReset();
});

describe("SBHS token refresh", () => {
  it("replaces the refresh token with the rotated one SBHS returns", async () => {
    tokensStore.set(expired);
    exchange.mockResolvedValue({ ok: true, accessToken: "new-access", refreshToken: "refresh-2", expiresIn: 3600, scope: null, identity: { status: "missing" } });

    expect(await getAccessToken()).toBe("new-access");
    expect(exchange).toHaveBeenCalledWith({ data: { grant: "refresh", refreshToken: "refresh-1" } });
    expect(tokensStore.get()?.refreshToken).toBe("refresh-2");
  });

  it("uses the tokens another tab already refreshed instead of spending the old refresh token", async () => {
    tokensStore.set(expired);
    // Another tab saved fresh tokens; this tab still remembers the expired ones.
    const fresh = { accessToken: "tab-b-access", refreshToken: "refresh-2", expiresAt: Date.now() + 3_600_000 };
    window.localStorage.setItem("cadence.sbhs.tokens", JSON.stringify(fresh));

    expect(await getAccessToken()).toBe("tab-b-access");
    expect(exchange).not.toHaveBeenCalled();
    expect(sessionEndedStore.get()).toBe(false);
  });

  it("ends the session when SBHS rejects the refresh token", async () => {
    tokensStore.set(expired);
    exchange.mockResolvedValue({ ok: false, status: 400, error: "invalid_grant" });

    await expect(getAccessToken()).rejects.toThrow("Your SBHS session has ended");
    expect(tokensStore.get()).toBeNull();
    expect(sessionEndedStore.get()).toBe(true);
  });
});
