// Pass-through for the SBHS token exchange. Nothing is stored or logged here:
// tokens go straight back to the student's browser. The ID token is verified here
// against SBHS's published keys before its claims are returned.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { isRecord } from "../record";
import { SBHS, SBHS_CLIENT_ID, SBHS_REDIRECT_URI, resolveSbhsConfig, type SbhsConfig } from "./config";
import { deploymentEnv } from "./env.server";
import { fetchJwks, verifyIdToken, IdTokenError } from "./oidc";

const input = z.union([
  z.object({
    grant: z.literal("code"),
    code: z.string().min(1).max(4000),
    verifier: z.string().min(43).max(128),
    redirectUri: z.string().url().max(500),
    nonce: z.string().min(16).max(200).optional(),
  }),
  z.object({ grant: z.literal("refresh"), refreshToken: z.string().min(1).max(4000) }),
]);

export type Identity =
  | { status: "verified"; /** The verified claims as JSON text (plain-serialisable). */ claimsJson: string }
  | { status: "missing" }
  | { status: "invalid"; reason: string };

export type TokenResult =
  | { ok: true; accessToken: string; refreshToken: string | null; expiresIn: number; scope: string | null; identity: Identity }
  | { ok: false; status: number; error: string };

/** The app's public sign-in settings (hardcoded). */
export const getSbhsConfig = createServerFn({ method: "GET" }).handler(async (): Promise<SbhsConfig> => resolveSbhsConfig());

export const sbhsToken = createServerFn({ method: "POST" })
  .inputValidator((d) => input.parse(d))
  .handler(async ({ data }): Promise<TokenResult> => {
    const env = deploymentEnv();
    const body = new URLSearchParams({ client_id: SBHS_CLIENT_ID });
    // Only set when the SBHS app is registered as confidential; it stays on the server.
    const secret = env["SBHS_APP_SECRET"];
    if (secret) body.set("client_secret", secret);
    if (data.grant === "code") {
      // Only the registered return address is ever sent.
      if (data.redirectUri !== SBHS_REDIRECT_URI) return { ok: false, status: 400, error: "redirect_mismatch" };
      body.set("grant_type", "authorization_code");
      body.set("code", data.code);
      body.set("code_verifier", data.verifier);
      body.set("redirect_uri", SBHS_REDIRECT_URI);
    } else {
      body.set("grant_type", "refresh_token");
      body.set("refresh_token", data.refreshToken);
    }
    let res: Response;
    try {
      res = await fetch(SBHS.token, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
        body,
      });
    } catch {
      return { ok: false, status: 502, error: "unreachable" };
    }
    const json: unknown = await res.json().catch(() => null);
    const o = isRecord(json) ? json : {};
    const accessToken = o["access_token"];
    if (!res.ok || typeof accessToken !== "string") {
      const error = o["error"];
      return { ok: false, status: res.ok ? 502 : res.status, error: typeof error === "string" ? error : "token_error" };
    }
    let identity: Identity = { status: "missing" };
    const idToken = o["id_token"];
    if (typeof idToken === "string") {
      try {
        const nonce = data.grant === "code" ? data.nonce : undefined;
        let keys = await fetchJwks();
        try {
          identity = { status: "verified", claimsJson: JSON.stringify(await verifyIdToken(idToken, keys, { clientId: SBHS_CLIENT_ID, ...(nonce && { nonce }) })) };
        } catch (e) {
          if (!(e instanceof IdTokenError) || !e.message.startsWith("No SBHS signing key")) throw e;
          keys = await fetchJwks(true); // keys may have rotated
          identity = { status: "verified", claimsJson: JSON.stringify(await verifyIdToken(idToken, keys, { clientId: SBHS_CLIENT_ID, ...(nonce && { nonce }) })) };
        }
      } catch (e) {
        identity = { status: "invalid", reason: e instanceof Error ? e.message : "ID token check failed." };
      }
    }
    // A forged or mismatched identity on first sign-in is refused outright.
    if (data.grant === "code" && identity.status === "invalid") {
      return { ok: false, status: 401, error: `id_token_invalid: ${identity.reason}` };
    }
    const refreshToken = o["refresh_token"];
    const scope = o["scope"];
    const expiresIn = Number(o["expires_in"]);
    return {
      ok: true,
      accessToken,
      refreshToken: typeof refreshToken === "string" ? refreshToken : null,
      expiresIn: Number.isFinite(expiresIn) && expiresIn > 0 ? expiresIn : 3600,
      scope: typeof scope === "string" ? scope : null,
      identity,
    };
  });
