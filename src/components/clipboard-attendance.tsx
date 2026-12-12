// Clipboard attendance: per-department percentages in two columns, then a month calendar coloured from the
// student's real attendance records. Selecting a day lists that day's records.
import { ChevronLeft, ChevronRight, Database, ExternalLink, RefreshCw } from "lucide-react";
import { useState } from "react";

import { NeedsSignIn, StudentIdMissing } from "@/components/core-section";
import { EmptyState, ErrorState, Panel } from "@/components/ui-bits";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { attendanceByGroup, attendanceRecords, barTone, dayStatus, preExplainedDates, type AttendanceRecord, type DayStatus } from "@/lib/clipboard-attendance";
import { useLive, useStudent, useStudentCore, useWithActivities } from "@/lib/core-data";
import { addDays, addMonths, formatTime, fullDate, monthYear, startOfMonth, startOfWeek, useToday, weekdayName } from "@/lib/time";
import { cn } from "@/lib/utils";

export const EXPLAIN_SPORT_ABSENCE_URL = "https://sbhs.co/absport";

const BAR: Record<ReturnType<typeof barTone>, string> = { good: "bg-success", fair: "bg-warning", low: "bg-destructive" };
const DAY: Record<Exclude<DayStatus, null>, { cell: string; label: string; swatch: string }> = {
  present: { cell: "bg-success text-white", label: "Present", swatch: "bg-success" },
  some: { cell: "bg-warning text-white", label: "Some missed", swatch: "bg-warning" },
  absent: { cell: "bg-destructive text-white", label: "Absent", swatch: "bg-destructive" },
  explained: { cell: "bg-info text-white", label: "Explained", swatch: "bg-info" },
  pre: { cell: "border-2 border-info bg-card", label: "Pre-explained", swatch: "border-2 border-info" },
};
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function readSafe<T>(data: unknown, fn: (d: unknown) => T): { value: T | null; error: Error | null } {
  if (data === undefined) return { value: null, error: null };
  try { return { value: fn(data), error: null }; } catch (e) { return { value: null, error: e instanceof Error ? e : new Error("SBHS sent records that couldn't be read.") }; }
}

function status(r: AttendanceRecord): string {
  if (!r.absent) return "Present";
  return r.explained ? "Absent (explained)" : "Absent";
}

export function ClipboardAttendanceOverview() {
  const live = useLive();
  const today = useToday();
  const { studentId, result } = useStudent();
  const q = useStudentCore("clipboardAttendance", studentId);
  const pre = useStudentCore("preExplainedAbsences", studentId);
  const [anchorPick, setAnchor] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const anchor = anchorPick ?? today;

  const recs = readSafe(useWithActivities(q.data), attendanceRecords);
  const preDates = readSafe(pre.data, preExplainedDates).value ?? new Set<string>();
  const error = recs.error ?? q.error;
  const refreshing = q.isFetching || pre.isFetching;

  const body = () => {
    if (error && !recs.value) return <ErrorState error={error} onRetry={() => void q.refetch()} />;
    if (!anchor || (q.isPending && q.fetchStatus !== "idle")) return <Skeleton className="h-[32rem] w-full rounded-xl" />;
    const list = recs.value ?? [];
    if (!list.length) return <EmptyState icon={Database} title="Nothing here" text="SBHS returned no Clipboard attendance records for you." />;
    const groups = attendanceByGroup(list);
    const half = Math.ceil(groups.length / 2);
    const columns = [groups.slice(0, half), groups.slice(half)];
    const byDate = new Map<string, AttendanceRecord[]>();
    for (const r of list) byDate.set(r.date, [...(byDate.get(r.date) ?? []), r]);
    const from = startOfWeek(startOfMonth(anchor));
    const lastOfMonth = addDays(startOfMonth(addMonths(anchor, 1)), -1);
    const weeks = Math.ceil((Math.round((Date.parse(lastOfMonth) - Date.parse(from)) / 86_400_000) + 1) / 7);
    const days = Array.from({ length: weeks * 7 }, (_, i) => addDays(from, i));
    const month = anchor.slice(0, 7);
    const day = picked;
    const onDay = day ? (byDate.get(day) ?? []).toSorted((a, b) => a.time.localeCompare(b.time)) : [];

    return (
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
        {q.error ? <p role="alert" className="rounded-xl bg-warning-soft px-3 py-2 text-sm text-warning">Couldn't refresh from SBHS, so this shows what loaded earlier. {q.error.message}</p> : null}
        <div className="grid gap-x-10 gap-y-3 md:grid-cols-2">
          {columns.map((col, i) => (
            <ul key={i} className="grid content-start gap-y-3" aria-label={i === 0 ? "Attendance by activity" : "Attendance by activity, continued"}>
              {col.map((g) => (
                <li key={g.name} className="grid grid-cols-[minmax(0,1fr)_3.25rem] sm:grid-cols-[minmax(0,1fr)_minmax(4rem,9rem)_3.25rem] items-center gap-3 text-sm">
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="size-1.5 shrink-0 rounded-full bg-muted-foreground" style={g.colour ? { backgroundColor: g.colour } : undefined} />
                    <span className="break-words">{g.name}</span>
                  </span>
                  <span className="order-3 col-span-2 h-1.5 w-full overflow-hidden rounded-full bg-muted sm:order-none sm:col-span-1" role="progressbar" aria-label={`${g.name} attendance`} aria-valuenow={g.percent} aria-valuemin={0} aria-valuemax={100}>
                    <span className={cn("block h-full rounded-full", BAR[barTone(g.percent)])} style={{ width: `${g.percent}%` }} />
                  </span>
                  <span className="text-right font-semibold tabular-nums" title={`${g.attended} of ${g.total} sessions`}>{g.percent}%</span>
                </li>
              ))}
            </ul>
          ))}
        </div>
        <p className="-mt-3 text-xs text-muted-foreground">Sessions attended out of every session SBHS has a roll for, per activity.</p>

        <section aria-label="Attendance calendar" className="grid gap-3">
          <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center">
            <Button variant="ghost" size="icon" aria-label="Previous month" onClick={() => { setAnchor(addMonths(anchor, -1)); setPicked(null); }}><ChevronLeft /></Button>
            <h3 className="text-center text-xl font-semibold tracking-tight">{monthYear(anchor)}</h3>
            <Button variant="ghost" size="icon" aria-label="Next month" onClick={() => { setAnchor(addMonths(anchor, 1)); setPicked(null); }}><ChevronRight /></Button>
          </div>
          <div className="grid grid-cols-7 gap-0.5 sm:gap-2">
            {WEEKDAYS.map((w) => <span key={w} className="text-center text-xs text-muted-foreground">{w}</span>)}
            {days.map((d) => {
              const recsOn = byDate.get(d) ?? [];
              const st = dayStatus(recsOn, preDates.has(d));
              const inMonth = d.slice(0, 7) === month;
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => setPicked(d)}
                  aria-pressed={picked === d}
                  aria-label={`${fullDate(d)}${st ? `, ${DAY[st].label}` : ""}${recsOn.length ? `, ${recsOn.length} ${recsOn.length === 1 ? "session" : "sessions"}` : ""}`}
                  className={cn(
                    "flex h-14 flex-col items-center justify-center rounded-lg text-sm sm:h-16",
                    st ? DAY[st].cell : "bg-muted/60",
                    !inMonth && "opacity-40",
                    d === today && !st && "ring-1 ring-foreground/40",
                    picked === d && "ring-2 ring-ring ring-offset-2 ring-offset-background",
                  )}
                >
                  <span className="font-semibold">{Number(d.slice(8))}</span>
                  <span className="hidden text-[0.65rem] leading-tight sm:block">{recsOn.length ? `${recsOn.length} ${recsOn.length === 1 ? "session" : "sessions"}` : "—"}</span>
                </button>
              );
            })}
          </div>
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground" aria-label="Legend">
            {Object.values(DAY).map((v) => <li key={v.label} className="flex items-center gap-1.5"><span className={cn("size-3 rounded-sm", v.swatch)} />{v.label}</li>)}
          </ul>
        </section>

        {day ? (
          <section aria-label={`Attendance on ${fullDate(day)}`}>
            <h3 className="mb-1 text-sm font-semibold">{weekdayName(day)} {fullDate(day)}</h3>
            {onDay.length ? (
              <ul className="divide-y">
                {onDay.map((r) => (
                  <li key={r.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-3 py-2">
                    <span className="min-w-0">
                      <span className="block text-sm font-medium">{r.title}</span>
                      <span className="block text-xs text-muted-foreground">{[r.group !== r.title ? r.group : "", r.team, r.time ? formatTime(r.time) : "", r.comment].filter(Boolean).join(" · ")}</span>
                    </span>
                    <span className={cn("text-sm font-medium", !r.absent ? "text-success" : r.explained ? "text-info" : "text-destructive")}>{status(r)}</span>
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-muted-foreground">{preDates.has(day) ? "A pre-explained absence covers this day, and no roll was marked." : "No attendance recorded on this day."}</p>}
          </section>
        ) : <p className="text-sm text-muted-foreground">Choose a day to see its attendance records.</p>}
      </div>
    );
  };

  return (
    <Panel
      title="Attendance"
      action={
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild size="sm" variant="outline"><a href={EXPLAIN_SPORT_ABSENCE_URL} target="_blank" rel="noreferrer">Explain sport absence <ExternalLink /></a></Button>
          {live && studentId ? <Button size="sm" variant="outline" disabled={refreshing} onClick={() => { void q.refetch(); void pre.refetch(); }}><RefreshCw className={refreshing ? "animate-spin" : undefined} /> Refresh</Button> : null}
        </div>
      }
    >
      {!live ? <NeedsSignIn /> : !studentId ? (result.status === "unresolved" ? <StudentIdMissing reason={result.reason} /> : null) : body()}
    </Panel>
  );
}
