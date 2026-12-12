// Deployment settings for server code. Cloudflare hands variables and secrets to the worker as
// request bindings; `process.env` only mirrors them on newer compatibility dates, so read both.
import { getRequest } from "@tanstack/react-start/server";

import { isRecord } from "../record";

export function deploymentEnv(): Record<string, string | undefined> {
  const env: Record<string, string | undefined> = { ...process.env };
  try {
    const request: unknown = getRequest();
    const runtime = isRecord(request) ? request["runtime"] : undefined;
    const cloudflare = isRecord(runtime) ? runtime["cloudflare"] : undefined;
    const bindings = isRecord(cloudflare) ? cloudflare["env"] : undefined;
    if (isRecord(bindings)) {
      for (const [key, value] of Object.entries(bindings)) {
        if (typeof value === "string") env[key] = value;
      }
    }
  } catch {
    // Outside a request there are no bindings; process.env is all there is.
  }
  return env;
}
