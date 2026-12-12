import { ArrowRight, CalendarCheck, ScanLine } from "lucide-react";

import { ClassLink } from "@/components/canvas-links";
import { formatClock, formatTime, hmToSeconds } from "@/lib/time";
import { clashes, getStatus, orderDay, subjectColor, type Row, type ScanIn } from "@/lib/timetable";
import type { CycleDay } from "@/lib/types";
import { cn } from "@/lib/utils";

export interface ExtraItem {
  id: string;
  time: string;
  /** End time (HH:mm) on the same day, when the source gives one. */
  end?: string;
  title: string;
  source: string;
}

const rowGrid = "grid grid-cols-[4rem_minmax(0,1fr)] items-center gap-3 sm:grid-cols-[4.5rem_minmax(0,1fr)]";
const timeClass = "text-right text-sm tabular-nums text-muted-foreground";

/** One day's lessons and breaks. `seconds` is the Sydney time of day, only when the day shown is today. */
/** `scan` is the day's first real scan-in from SBHS; without one no scan row is drawn. */
export function DayTimetable({ rows, seconds, extras, scan = null }: { rows: Row[]; seconds: number | null; extras: ExtraItem[]; scan?: ScanIn | null }) {
  const status = seconds === null ? null : getStatus(rows, seconds);
  return (
    <ol className="space-y-0.5">
      {orderDay(rows, extras, scan).map((entry) => {
        if (entry.type === "scan") {
          return (
            <li key="scan-in" className={cn(rowGrid, "py-1")}>
              <span className={timeClass} aria-hidden="true">Scan</span>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 rounded-lg border border-dashed px-3.5 py-1.5 text-sm 2xl:px-4">
                <ScanLine className="size-4 shrink-0 text-info" strokeWidth={1.75} />
                <span className="font-medium">Scanned in at <span className="tabular-nums">{entry.scan.exact || formatTime(entry.scan.time)}</span></span>
                <span className="min-w-0 text-muted-foreground">{entry.scan.kiosk || "Scanner name not supplied by SBHS"}</span>
                {entry.scan.response ? <span className="basis-full text-xs text-muted-foreground">Response: {entry.scan.response}</span> : null}
              </div>
            </li>
          );
        }
        if (entry.type === "extra") {
          const item = entry.item;
          const during = clashes(rows, item);
          return (
            <li key={item.id} className={cn(rowGrid, "py-1")}>
              <span className={timeClass}>{item.time ? formatTime(item.time) : "All day"}</span>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 rounded-xl border bg-card px-3.5 py-2 text-sm shadow-xs 2xl:px-4">
                <span className="size-1.5 shrink-0 rounded-full bg-info" />
                <span className="min-w-0 flex-1 truncate font-medium text-info">{item.title}</span>
                <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{item.source}{item.end ? ` · until ${formatTime(item.end)}` : ""}</span>
                {during.length ? <span className="basis-full text-xs font-medium text-warning">Overlaps {during.map((r) => r.label).join(", ")}</span> : null}
              </div>
            </li>
          );
        }
        const row = entry.row;
        const isNow = status?.current?.id === row.id;
        const past = seconds !== null && row.end !== null && seconds >= hmToSeconds(row.end);
        if (row.kind === "class" && row.lesson) {
          return (
            <li key={row.id} className={rowGrid} aria-current={isNow ? "true" : undefined}>
              <span className={cn(timeClass, isNow && "font-medium text-foreground")}>{formatTime(row.start)}</span>
              <div className={cn("grid min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1 px-2 py-2.5 sm:flex sm:gap-3 sm:px-3.5 2xl:px-4 2xl:py-3", isNow ? "rounded-xl bg-highlight/30" : "border-b border-border/70")}>
                <span className="h-5 w-1 shrink-0 rounded-full 2xl:h-6" style={{ backgroundColor: subjectColor(row.label) }} />
                <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-4">
                  {row.lesson.period === "RC" ? (
                    <span className={cn("truncate text-base 2xl:text-lg", past && "text-muted-foreground")}>{row.label}</span>
                  ) : (
                    <ClassLink title={row.label} className={cn("min-w-0 truncate text-base 2xl:text-lg", past && "text-muted-foreground")} />
                  )}
                  {isNow ? <span className="text-sm font-semibold text-info">Now</span> : null}
                  {row.lesson.note ? <span className="text-xs font-medium text-warning">{row.lesson.note}</span> : null}
                </div>
                <span className={cn("shrink-0 text-sm", row.lesson.teacherChanged ? "col-start-2 row-start-2 break-words rounded-full bg-warning-soft px-2.5 py-0.5 font-medium text-warning" : "hidden text-muted-foreground sm:inline")} title={row.lesson.teacherChanged ? "Substitute teacher" : undefined}>{row.lesson.teacher}</span>
                <span className={cn("col-start-3 row-start-1 min-w-0 max-w-20 break-words shrink-0 text-right text-base font-medium tabular-nums", row.lesson.roomChanged ? "rounded-full bg-warning-soft px-2.5 py-0.5 text-center text-sm text-warning" : isNow && row.lesson.room && "rounded-full bg-highlight/60 px-2.5 py-0.5 text-center text-sm")} title={row.lesson.roomChanged ? "Room change" : undefined}>{row.lesson.room}</span>
              </div>
            </li>
          );
        }
        if (row.kind === "break") {
          const minutes = row.end ? Math.round((hmToSeconds(row.end) - hmToSeconds(row.start)) / 60) : null;
          return (
            <li key={row.id} className={cn(rowGrid, "py-0.5")}>
              <span className={timeClass}>{formatTime(row.start)}</span>
              <div className={cn("flex items-center justify-between gap-4 rounded-lg px-3.5 py-1.5 text-sm text-muted-foreground 2xl:px-4", isNow ? "bg-highlight/30" : "bg-muted/60")}>
                <span className={cn(isNow && "font-semibold text-info")}>{row.label}{isNow ? " · Now" : ""}</span>
                {minutes !== null ? <span className="tabular-nums">{minutes} min</span> : null}
              </div>
            </li>
          );
        }
        return (
          <li key={row.id} className={cn(rowGrid, "py-1.5")}>
            <span className={timeClass}>{formatTime(row.start)}</span>
            <span className="px-3.5 text-sm text-muted-foreground 2xl:px-4">{row.label}</span>
          </li>
        );
      })}
    </ol>
  );
}

/** The live card: what's on now, the time left, and what's next. */
export function NowCard({ rows, seconds }: { rows: Row[]; seconds: number }) {
  const status = getStatus(rows, seconds);
  const { current, next } = status;

  if (status.phase === "none") return null;
  if (status.phase === "after") {
    return (
      <section className="panel flex items-start gap-3 p-4 2xl:p-5" aria-label="Current lesson">
        <CalendarCheck className="mt-0.5 size-5 shrink-0 text-muted-foreground" strokeWidth={1.5} />
        <div className="min-w-0">
          <p className="font-semibold tracking-tight">School's finished for today</p>
          <p className="mt-1 text-sm text-muted-foreground">Use the arrows to look at another day.</p>
        </div>
      </section>
    );
  }

  const until = current
    ? next && hmToSeconds(next.start) - hmToSeconds(current.end ?? current.start) <= 300
      ? next.label
      : "the bell"
    : (next?.label ?? "");

  return (
    <section className="panel p-5" aria-label="Current lesson">
      <div className="flex items-center gap-2.5">
        <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: current?.kind === "class" ? subjectColor(current.label) : "var(--muted-foreground)" }} />
        <p className="min-w-0 truncate text-xl font-semibold tracking-tight">
          {current?.lesson && current.lesson.period !== "RC" ? <ClassLink title={current.label} /> : current ? current.label : "Up next"}
        </p>
      </div>
      {current?.lesson ? (
        <p className="mt-1 text-sm text-muted-foreground">
          {current.lesson.teacher ? <span className={current.lesson.teacherChanged ? "rounded-full bg-warning-soft px-2 py-0.5 font-medium text-warning" : undefined}>{current.lesson.teacher}</span> : null}
          {current.lesson.teacher && current.lesson.room ? " · " : null}
          {current.lesson.room ? <span className={current.lesson.roomChanged ? "rounded-full bg-warning-soft px-2 py-0.5 font-medium text-warning" : undefined}>Room {current.lesson.room}</span> : null}
        </p>
      ) : null}
      <p className="mt-2 flex items-baseline gap-3">
        <span className="text-3xl font-medium tabular-nums tracking-tight" data-testid="countdown">
          {formatClock(status.secondsLeft ?? 0)}
        </span>
        <span className="truncate text-muted-foreground">until {until}</span>
      </p>
      {status.progress !== null ? (
        <div className="mt-4 h-1 overflow-hidden rounded-full bg-accent" role="progressbar" aria-valuenow={Math.round(status.progress * 100)} aria-valuemin={0} aria-valuemax={100} aria-label="Lesson progress">
          <div className="h-full rounded-full" style={{ width: `${status.progress * 100}%`, backgroundColor: current?.kind === "class" ? subjectColor(current.label) : "var(--muted-foreground)" }} />
        </div>
      ) : null}
      <div className="mt-4 flex items-center gap-3 border-t pt-3 text-sm">
        <ArrowRight className="size-4 shrink-0 text-muted-foreground" />
        <span className="text-muted-foreground">Next</span>
        {next ? (
          <>
            <span className="min-w-0 flex-1 truncate font-medium">
              {next.lesson && next.lesson.period !== "RC" ? <ClassLink title={next.label} /> : next.label}
              {next.lesson?.room ? <span className="font-normal text-muted-foreground"> · <span className={next.lesson.roomChanged ? "rounded-full bg-warning-soft px-1.5 font-medium text-warning" : undefined}>{next.lesson.room}</span></span> : null}
            </span>
            <span className="shrink-0 tabular-nums text-muted-foreground">{formatTime(next.start)}</span>
          </>
        ) : (
          <span className="font-medium">End of day</span>
        )}
      </div>
    </section>
  );
}

/** The whole timetable cycle, one block per week letter. */
export function CycleTimetable({ days, todayNumber }: { days: CycleDay[]; todayNumber: number | null }) {
  const weeks = new Map<string, CycleDay[]>();
  for (const day of days) {
    const letter = day.dayName.slice(3) || "";
    weeks.set(letter, [...(weeks.get(letter) ?? []), day]);
  }
  return (
    <div className="space-y-6">
      {[...weeks.entries()].map(([letter, list]) => (
        <section key={letter}>
          <h3 className="mb-2 text-sm font-medium text-muted-foreground">Week {letter}</h3>
          <div className="overflow-x-auto pb-2">
            <div className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-5">
              {list.map((day) => (
                <div key={day.dayNumber} className={cn("rounded-2xl border bg-card p-3", day.dayNumber === todayNumber && "ring-2 ring-ring")}>
                  <p className="mb-2 flex items-center justify-between text-sm font-semibold">
                    {day.dayName.slice(0, 3)}
                    {day.dayNumber === todayNumber ? <span className="text-xs font-semibold text-info">Today</span> : null}
                  </p>
                  <ul className="space-y-1.5">
                    {Object.values(day.lessons)
                      .toSorted((a, b) => a.period.localeCompare(b.period, undefined, { numeric: true }))
                      .map((lesson) => (
                        <li key={lesson.period} className="flex items-center gap-2 text-sm">
                          <span className="h-4 w-0.5 shrink-0 rounded-full" style={{ backgroundColor: subjectColor(lesson.title) }} />
                          <ClassLink title={lesson.title} className="min-w-0 flex-1 break-words" />
                          <span className="shrink-0 tabular-nums text-muted-foreground">{lesson.room}</span>
                        </li>
                      ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </section>
      ))}
    </div>
  );
}
