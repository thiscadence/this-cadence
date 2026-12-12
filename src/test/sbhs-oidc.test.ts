import { describe, expect, it } from "vitest";

import { SBHS_CLIENT_ID } from "@/lib/sbhs/config";
import { checkClaims, verifyIdToken, type Jwk } from "@/lib/sbhs/oidc";

const now = 1_800_000_000;
const good = { iss: "https://auth.sbhs.net.au", aud: SBHS_CLIENT_ID, sub: "s", exp: now + 600, iat: now, nonce: "n" };
const b64 = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...(b instanceof Uint8Array ? b : new Uint8Array(b)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const enc = (o: object) => b64(new TextEncoder().encode(JSON.stringify(o)));

async function sign(claims: object, header: object = { alg: "RS256", kid: "authn" }) {
  const pair = await crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
  const data = `${enc(header)}.${enc(claims)}`;
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", pair.privateKey, new TextEncoder().encode(data));
  const exported = await crypto.subtle.exportKey("jwk", pair.publicKey);
  if (typeof exported.kty !== "string") throw new Error("The test key has no type.");
  const jwk: Jwk = { ...exported, kty: exported.kty, kid: "authn", use: "sig" };
  return { token: `${data}.${b64(sig)}`, jwk };
}

describe("ID token claims", () => {
  const opts = { clientId: SBHS_CLIENT_ID, nonce: "n", now };
  it("accepts a token from SBHS for This Cadence", () => expect(checkClaims(good, opts).sub).toBe("s"));
  it("rejects another issuer", () => expect(() => checkClaims({ ...good, iss: "https://x" }, opts)).toThrow(/issuer/));
  it("rejects another audience", () => expect(() => checkClaims({ ...good, aud: "other" }, opts)).toThrow(/This Cadence/));
  it("rejects an expired token", () => expect(() => checkClaims({ ...good, exp: now - 1000 }, opts)).toThrow(/expired/));
  it("rejects a wrong nonce", () => expect(() => checkClaims({ ...good, nonce: "x" }, opts)).toThrow(/nonce/));
});

describe("ID token signature", () => {
  it("verifies RS256 with the matching key and rejects a tampered token", async () => {
    const { token, jwk } = await sign(good);
    await expect(verifyIdToken(token, [jwk], { clientId: SBHS_CLIENT_ID, nonce: "n", now })).resolves.toMatchObject({ sub: "s" });
    const [h, , s] = token.split(".");
    await expect(verifyIdToken(`${h}.${enc({ ...good, sub: "evil" })}.${s}`, [jwk], { clientId: SBHS_CLIENT_ID, now })).rejects.toThrow(/signature/);
  });
  it("refuses algorithms SBHS doesn't publish for ID tokens", async () => {
    const { token, jwk } = await sign(good, { alg: "HS256", kid: "authn" });
    await expect(verifyIdToken(token, [jwk], { clientId: SBHS_CLIENT_ID, now })).rejects.toThrow(/algorithm/);
  });
});
