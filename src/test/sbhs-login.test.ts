import { describe, expect, it } from "vitest";

import { buildAuthorizeUrl, resolveSbhsConfig } from "@/lib/sbhs/config";
import { monthsBetween } from "@/lib/time";

describe("SBHS sign-in request", () => {
  it("asks the official SBHS page for a read-only authorization code with PKCE", () => {
    const url = new URL(
      buildAuthorizeUrl({ clientId: "cadence_app", redirectUri: "https://cadence.example/auth/callback", state: "st4te", challenge: "ch4llenge" }),
    );

    expect(url.origin + url.pathname).toBe("https://auth.sbhs.net.au/authorize");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      response_type: "code",
      client_id: "cadence_app",
      redirect_uri: "https://cadence.example/auth/callback",
      scope: "all-ro openid profile email ns.sbhs.au/r/student_app",
      state: "st4te",
      code_challenge: "ch4llenge",
      code_challenge_method: "S256",
    });
  });
});

describe("SBHS sign-in settings", () => {
  it("uses the hardcoded registration, whatever the environment says", () => {
    expect(resolveSbhsConfig()).toEqual({
      clientId: "01m8x8f1vxf0n9eyxs8ejf24xd",
      redirectUri: "https://thiscadence.pages.dev/auth/callback",
    });
  });
});

describe("school calendar range", () => {
  it("loads each month a range touches once, across a year end", () => {
    expect(monthsBetween("2026-12-01", "2026-12-15")).toEqual(["2026-12"]);
    expect(monthsBetween("2026-11-30", "2027-01-10")).toEqual(["2026-11", "2026-12", "2027-01"]);
  });
});
