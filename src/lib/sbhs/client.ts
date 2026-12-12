// SBHS Student Portal API service: read-only GET requests, straight from the browser.
import { endSession, getAccessToken } from "./auth";
import { SBHS } from "./config";

export class SbhsError extends Error {
  status: number;
  /** Safe facts about an unreadable reply (content type, error class); never body text or personal data. */
  detail: string | null;
  constructor(message: string, status: number, detail: string | null = null) {
    super(message);
    this.status = status;
    this.detail = detail;
  }
}

/**
 * Describes a reply that isn't JSON without copying its text. SBHS answers some requests with
 * HTTP 200 and a PHP "Fatal error" HTML page; only the exception class name is kept from it.
 */
export function describeUnreadable(contentType: string | null, body: string): { serverError: boolean; detail: string } {
  const type = (contentType ?? "no content type").split(";")[0]!.trim();
  const fatal = /Fatal error|Uncaught\s+[A-Za-z\\]+/i.test(body);
  const cls = /Uncaught\s+([A-Za-z_\\]+)/.exec(body)?.[1]?.split("\\").pop() ?? null;
  const title = /<title>\s*([^<]{1,60})/i.exec(body)?.[1]?.trim() ?? null;
  const parts = [type];
  if (fatal) parts.push(`PHP fatal error${cls ? ` (${cls})` : ""}`);
  else if (title && /not found|error|forbidden|unauthori[sz]ed/i.test(title)) parts.push(`page titled "${title}"`);
  else if (body.trim() === "") parts.push("empty body");
  return { serverError: fatal, detail: parts.join(", ") };
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export interface SbhsGetOptions {
  /** Default true. The connection check sets false so one refused endpoint doesn't end the session for the rest. */
  endSessionOnRevoked?: boolean;
  /** Server to resolve the path against; defaults to the legacy Student Portal API. */
  base?: string;
  /** Accept header; the Core API answers JSON-LD. */
  accept?: string;
}

export async function sbhsGet(path: string, params: Record<string, string> = {}, auth = false, options: SbhsGetOptions = {}): Promise<unknown> {
  const url = new URL(path, options.base ?? SBHS.api);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);

  let refreshed = false;
  for (let attempt = 0; ; attempt++) {
    const headers: Record<string, string> = { Accept: options.accept ?? "application/json" };
    if (auth) headers["Authorization"] = `Bearer ${await getAccessToken(refreshed)}`;

    let res: Response;
    try {
      res = await fetch(url, { headers });
    } catch {
      if (attempt < 2) {
        await wait(500 * 2 ** attempt);
        continue;
      }
      throw new SbhsError("Couldn't reach the SBHS Student Portal. Check your connection and try again.", 0);
    }
    if (res.status === 401 && auth && !refreshed) {
      refreshed = true; // the token may have expired early: refresh once and retry
      continue;
    }
    if (res.status === 401 && auth) {
      // Still refused with a fresh token: access was revoked on the SBHS side.
      if (options.endSessionOnRevoked ?? true) endSession();
      throw new SbhsError("SBHS no longer lets This Cadence read your data. Reconnect SBHS to continue.", 401);
    }
    if (res.status === 401 || res.status === 403) {
      throw new SbhsError("SBHS didn't allow access to this. Try disconnecting in Settings and logging in again.", res.status);
    }
    if ((res.status >= 500 || res.status === 429) && attempt < 2) {
      await wait(500 * 2 ** attempt);
      continue;
    }
    if (!res.ok) throw new SbhsError(`The SBHS Student Portal returned an error (${res.status}).`, res.status);
    if (res.status === 204) return null;
    const text = await res.text();
    try {
      return JSON.parse(text) as unknown;
    } catch {
      const { serverError, detail } = describeUnreadable(res.headers.get("content-type"), text);
      if (serverError) {
        // HTTP 200 with a crash page: SBHS failed on its side, so this is a server error, not data.
        throw new SbhsError(`SBHS had an internal error answering this request (${detail}).`, 502, detail);
      }
      throw new SbhsError(`The SBHS Student Portal sent a reply that isn't data (${detail}).`, res.status, detail);
    }
  }
}
