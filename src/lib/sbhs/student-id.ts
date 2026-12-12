import { isRecord } from "../record";
// Finds the signed-in student's SBHS studentId from verified data only.
// Order: an explicit student-id claim in the verified ID token, then an explicit
// student-id field in the student's own Sentral user account. Nothing is guessed:
// username, sub, sentralId or other IDs are never treated as the studentId.

const ID_KEYS = ["studentId", "student_id", "studentID"] as const;

export type StudentIdResult =
  | { status: "resolved"; studentId: string; source: "id_token" | "user_account" | "userinfo" }
  | { status: "unresolved"; reason: string };

function explicitId(o: unknown): string | null {
  if (!isRecord(o)) return null;
  const r = o;
  for (const k of ID_KEYS) {
    const v = r[k];
    if ((typeof v === "string" && v.trim()) || (typeof v === "number" && Number.isFinite(v))) return String(v).trim();
  }
  // One level down, e.g. { student: { id } } or { data: { studentId } }.
  const student = r["student"];
  if (isRecord(student)) {
    const id = student["id"];
    if ((typeof id === "string" && id.trim()) || typeof id === "number") return String(id).trim();
    const inner = explicitId(student);
    if (inner) return inner;
  }
  return explicitId(r["data"]);
}

/** The username to look up in Sentral: the standard OIDC preferred_username claim only. */
export function usernameFromClaims(claims: Record<string, unknown>): string | null {
  const u = claims["preferred_username"];
  return typeof u === "string" && u.trim() ? u.trim() : null;
}

/**
 * The Core API's Sentral user account has no studentId field (only id, sentralId, datalayerId, username),
 * so the explicit studentId field of the Student Portal's details/userinfo.json is the third source.
 */
export function resolveStudentId(claims: Record<string, unknown>, userAccount: unknown, userinfo?: unknown): StudentIdResult {
  const fromToken = explicitId(claims);
  if (fromToken) return { status: "resolved", studentId: fromToken, source: "id_token" };
  const fromUserinfo = userinfo == null ? null : explicitId(userinfo);
  if (fromUserinfo) return { status: "resolved", studentId: fromUserinfo, source: "userinfo" };
  if (userAccount !== undefined && userAccount !== null) {
    const fromAccount = explicitId(userAccount);
    if (fromAccount) return { status: "resolved", studentId: fromAccount, source: "user_account" };
    return { status: "unresolved", reason: "Your Sentral user account doesn't include a studentId field." };
  }
  if (!usernameFromClaims(claims)) {
    return { status: "unresolved", reason: "SBHS didn't share a username in the verified sign-in, so the user account can't be looked up." };
  }
  return { status: "unresolved", reason: "Your Sentral user account hasn't loaded yet." };
}
