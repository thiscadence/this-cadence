// Clipboard activity names, completed from clipboard/activities when a record links its activity by address only.
import { isRecord } from "./record";
import { itemsOf } from "./sbhs/core";
import { nameOf, object, refId as linkedId } from "./student-display";

const list = (data: unknown): Record<string, unknown>[] => (itemsOf(data) ?? []).filter(isRecord);
type ActivityNames = Record<string, { name: string; department: string; departmentId: string }>;
/** The activity fields of a session, attendance record or its team: `activity`, `session.activity`, `team.activity`. */
const activitySlots = (r: Record<string, unknown>): unknown[] => [r["activity"], object(r["session"])["activity"], object(r["team"])["activity"]];
const unnamedActivity = (act: unknown): boolean => (typeof act === "string" ? !!linkedId(act) : isRecord(act) && !nameOf(act).trim() && !!linkedId(act));

/** True when some record links its activity by address or id only, so clipboard/activities is needed for its name. */
export function activitiesNeeded(data: unknown): boolean {
  return list(data).some((r) => activitySlots(r).some(unnamedActivity));
}

/**
 * The same records with each activity that arrived as an address or without a name completed from
 * clipboard/activities, matched by id. An activity the list doesn't hold is left exactly as SBHS sent it.
 */
export function fillActivities(data: unknown, activities: ActivityNames): unknown {
  const items = itemsOf(data);
  if (!items) return data;
  const fill = (act: unknown): unknown => {
    if (!unnamedActivity(act)) return act;
    const id = linkedId(act), found = activities[id];
    if (!found?.name) return act;
    const department = found.department ? { ...(found.departmentId ? { id: found.departmentId } : {}), name: found.department } : null;
    return { ...(isRecord(act) ? act : {}), id, name: found.name, ...(department ? { department } : {}) };
  };
  const inner = (v: unknown): unknown => (isRecord(v) && "activity" in v ? { ...v, activity: fill(v["activity"]) } : v);
  return items.map((r): unknown => {
    if (!isRecord(r)) return r;
    const out: Record<string, unknown> = { ...r };
    for (const key of ["session", "team"]) if (key in r) out[key] = inner(r[key]);
    return inner(out);
  });
}
