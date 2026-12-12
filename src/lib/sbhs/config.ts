// SBHS connection settings for This Cadence's registration in My SBHS Apps.
// These are public values (no secret), hardcoded so no deployment variable is needed.
// The OIDC values below were read from https://auth.sbhs.net.au/.well-known/openid-configuration
// on 2026-12-08: issuer, JWKS address, RS256 ID tokens, S256 PKCE, and scopes_supported
// containing all-ro, openid, profile and email.

export const SBHS_CLIENT_ID = "01m8x8f1vxf0n9eyxs8ejf24xd";
export const SBHS_REDIRECT_URI = "https://thiscadence.pages.dev/auth/callback";
/** Legacy Student Portal JSON endpoints (timetable, notices, calendar, details). */
export const SBHS_API_BASE_URL = "https://student.sbhs.net.au/api/";
/** SHS Core API v2, per https://api.sbhs.net.au/api/core/docs.jsonopenapi (servers: /api/core). */
export const SBHS_CORE_API_BASE_URL = "https://api.sbhs.net.au/api/core/";

export interface SbhsConfig {
  clientId: string;
  redirectUri: string;
}

/** The app's sign-in settings. Kept as a function so older callers keep working; the environment is ignored. */
export function resolveSbhsConfig(): SbhsConfig {
  return { clientId: SBHS_CLIENT_ID, redirectUri: SBHS_REDIRECT_URI };
}

export const SBHS = {
  authorize: "https://auth.sbhs.net.au/authorize",
  token: "https://auth.sbhs.net.au/token",
  api: SBHS_API_BASE_URL,
  core: SBHS_CORE_API_BASE_URL,
  // Core API student-portal permission, explicitly approved by the user.
  scope: "all-ro openid profile email ns.sbhs.au/r/student_app",
} as const;

/** Verified from SBHS's published OpenID configuration. */
export const SBHS_OIDC = {
  issuer: "https://auth.sbhs.net.au",
  jwksUri: "https://auth.sbhs.net.au/.well-known/jwks.json",
  idTokenAlgs: ["RS256"],
} as const;

/** The official SBHS sign-in address for an Authorization Code + PKCE request. */
export function buildAuthorizeUrl(p: { clientId: string; redirectUri: string; state: string; challenge: string; nonce?: string }): string {
  const url = new URL(SBHS.authorize);
  const params: Record<string, string> = {
    response_type: "code",
    client_id: p.clientId,
    redirect_uri: p.redirectUri,
    scope: SBHS.scope,
    state: p.state,
    code_challenge: p.challenge,
    code_challenge_method: "S256",
  };
  if (p.nonce) params["nonce"] = p.nonce;
  url.search = new URLSearchParams(params).toString();
  return url.toString();
}
