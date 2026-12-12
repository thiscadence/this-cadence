// ID token checks: signature against SBHS's published keys, then issuer, audience, expiry and nonce.
// Pure WebCrypto, so it runs the same in Cloudflare Workers, Node and the browser.
import { isRecord } from "../record";
import { SBHS_OIDC } from "./config";

export interface Jwk { kty: string; kid?: string; alg?: string; use?: string; n?: string; e?: string; [k: string]: unknown }
export type IdClaims = Record<string, unknown> & { iss: string; sub: string; aud: string | string[]; exp: number };

export class IdTokenError extends Error {}

function b64urlBytes(s: string): Uint8Array<ArrayBuffer> {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4);
  const bin = atob(b64);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}
function b64urlJson(s: string): Record<string, unknown> {
  const v: unknown = JSON.parse(new TextDecoder().decode(b64urlBytes(s)));
  if (!isRecord(v)) throw new IdTokenError("Malformed ID token.");
  return v;
}

const isStringList = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === "string");
const isJwk = (v: unknown): v is Jwk => isRecord(v) && typeof v["kty"] === "string";

/** Reads the token without trusting it. */
export function decodeJwt(token: string): { header: Record<string, unknown>; claims: Record<string, unknown>; signed: string; signature: Uint8Array<ArrayBuffer> } {
  const [h, p, s, ...rest] = token.split(".");
  if (h === undefined || p === undefined || s === undefined || rest.length > 0) throw new IdTokenError("Malformed ID token.");
  return { header: b64urlJson(h), claims: b64urlJson(p), signed: `${h}.${p}`, signature: b64urlBytes(s) };
}

/** Checks the claims of an already signature-verified token. `now` is seconds. */
export function checkClaims(claims: Record<string, unknown>, opts: { clientId: string; nonce?: string; now: number; skew?: number }): IdClaims {
  const skew = opts.skew ?? 120;
  if (claims["iss"] !== SBHS_OIDC.issuer) throw new IdTokenError("ID token issuer is not SBHS.");
  const aud = claims["aud"];
  if (typeof aud !== "string" && !isStringList(aud)) throw new IdTokenError("ID token was not issued to This Cadence.");
  const auds = typeof aud === "string" ? [aud] : aud;
  if (!auds.includes(opts.clientId)) throw new IdTokenError("ID token was not issued to This Cadence.");
  if (Array.isArray(aud) && aud.length > 1 && claims["azp"] !== undefined && claims["azp"] !== opts.clientId) {
    throw new IdTokenError("ID token was issued to another app.");
  }
  const exp = claims["exp"];
  if (typeof exp !== "number" || exp + skew < opts.now) throw new IdTokenError("ID token has expired.");
  const iat = claims["iat"];
  if (iat !== undefined && (typeof iat !== "number" || iat - skew > opts.now)) throw new IdTokenError("ID token was issued in the future.");
  const nbf = claims["nbf"];
  if (typeof nbf === "number" && nbf - skew > opts.now) throw new IdTokenError("ID token is not valid yet.");
  if (opts.nonce !== undefined && claims["nonce"] !== opts.nonce) throw new IdTokenError("ID token nonce doesn't match this sign-in.");
  const sub = claims["sub"];
  if (typeof sub !== "string" || !sub) throw new IdTokenError("ID token has no subject.");
  return { ...claims, iss: SBHS_OIDC.issuer, sub, aud, exp };
}

/** Verifies an ID token's RS256 signature with the given key set, then its claims. */
export async function verifyIdToken(token: string, jwks: Jwk[], opts: { clientId: string; nonce?: string; now?: number }): Promise<IdClaims> {
  const { header, claims, signed, signature } = decodeJwt(token);
  const alg = header["alg"];
  if (typeof alg !== "string" || !(SBHS_OIDC.idTokenAlgs as readonly string[]).includes(alg)) {
    throw new IdTokenError(`ID token uses an unexpected algorithm (${String(alg)}).`);
  }
  const kid = header["kid"];
  const candidates = jwks.filter((k) => k.kty === "RSA" && (k.use === undefined || k.use === "sig") && (kid === undefined || k.kid === kid));
  if (candidates.length === 0) throw new IdTokenError("No SBHS signing key matches this ID token.");
  let ok = false;
  for (const jwk of candidates) {
    if (typeof jwk.n !== "string" || typeof jwk.e !== "string") continue;
    const key = await crypto.subtle.importKey("jwk", { kty: "RSA", n: jwk.n, e: jwk.e, alg: "RS256", ext: true }, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
    if (await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, signature, new TextEncoder().encode(signed))) {
      ok = true;
      break;
    }
  }
  if (!ok) throw new IdTokenError("ID token signature is not valid.");
  return checkClaims(claims, { clientId: opts.clientId, ...(opts.nonce !== undefined && { nonce: opts.nonce }), now: opts.now ?? Math.floor(Date.now() / 1000) });
}

let jwksCache: { keys: Jwk[]; at: number } | null = null;

/** SBHS's public signing keys (not student data), cached for an hour per worker. */
export async function fetchJwks(force = false): Promise<Jwk[]> {
  if (!force && jwksCache && Date.now() - jwksCache.at < 3_600_000) return jwksCache.keys;
  const res = await fetch(SBHS_OIDC.jwksUri, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new IdTokenError("Couldn't load SBHS signing keys.");
  const body: unknown = await res.json();
  const listed: unknown = isRecord(body) ? body["keys"] : null;
  const keys = Array.isArray(listed) ? listed.filter(isJwk) : [];
  jwksCache = { keys, at: Date.now() };
  return keys;
}
