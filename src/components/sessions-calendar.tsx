// The student's Clipboard sessions on a calendar (month or week), read-only, from the shared sessions request.
import { ChevronLeft, ChevronRight, Database, RefreshCw } from "lucide-react";
import { useState } from "react";

import { MonthGrid, TimeGrid } from "@/components/calendar-views";
import { NeedsSignIn, StudentIdMissing } from "@/components/core-section";
import { EmptyState, ErrorState, Panel, Segmented, SourceBadge } from "@/components/ui-bits";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { KIND_COLORS, type CalItem } from "@/lib/calendar";
import { useClipboardEvents, useLive } from "@/lib/core-data";
import { addDays, addMonths, formatTime, fullDate, monthYear, shortDate, startOfMonth, startOfWeek, useToday, weekdayName } from "@/lib/time";
import type { SchoolEvent } from "@/lib/types";

type View = "month" | "week";

/** A session's time in Sydney: "3:30 pm – 5:00 pm", its start alone, or "All day" when SBHS gives no time on that date. */
export const sessionTime = (e: Pick<SchoolEvent, "time" | "end">): string => (e.time ? `${formatTime(e.time)}${e.end ? ` – ${formatTime(e.end)}` : ""}` : "All day");

export function SessionsCalendar({ title = "Your sessions" }: { title?: string }) {
  const live = useLive();
  const today = useToday();
  const q = useClipboardEvents();
  const [view, setView] = useState<View>("month");
  const [anchorPick, setAnchor] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const anchor = anchorPick ?? today;

  const body = () => {
    if (q.error && !q.data) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
    if (!anchor || (q.isPending && q.fetchStatus !== "idle")) return <Skeleton className="h-[28rem] w-full rounded-xl" />;
    if (q.isPending) return null;
    const sessions = q.data ?? [];
    if (!sessions.length) return <EmptyState icon={Database} title="Nothing here" text="SBHS returned no Clipboard sessions for you." />;

    const from = view === "month" ? startOfWeek(startOfMonth(anchor)) : startOfWeek(anchor);
    const days = Array.from({ length: view === "month" ? 42 : 7 }, (_, i) => addDays(from, i));
    const to = days[days.length - 1] ?? from;
    const items: CalItem[] = sessions.map((e) => ({ id: e.id, refId: e.id, date: e.date, time: e.time, end: e.end ?? "", title: e.title, detail: e.detail, kind: "school", color: KIND_COLORS.clipboard, done: false }));
    const inRange = view === "month" ? sessions.filter((e) => e.date.slice(0, 7) === anchor.slice(0, 7)) : sessions.filter((e) => e.date >= from && e.date <= to);
    const day = picked ?? (today && today >= from && today <= to ? today : null);
    const onDay = day ? sessions.filter((e) => e.date === day).toSorted((a, b) => a.time.localeCompare(b.time)) : [];
    const next = sessions.filter((e) => (view === "month" ? e.date.slice(0, 7) > anchor.slice(0, 7) : e.date > to)).toSorted((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`))[0];
    const range = view === "month" ? monthYear(anchor) : `${shortDate(from)} – ${shortDate(to)}`;

    return (
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
        {q.error ? <p role="alert" className="rounded-xl bg-warning-soft px-3 py-2 text-sm text-warning">Couldn't refresh from SBHS, so this shows what loaded earlier. {q.error.message}</p> : null}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="icon" aria-label="Earlier" onClick={() => { setAnchor(view === "month" ? addMonths(anchor, -1) : addDays(anchor, -7)); setPicked(null); }}><ChevronLeft /></Button>
            <Button variant="ghost" size="icon" aria-label="Later" onClick={() => { setAnchor(view === "month" ? addMonths(anchor, 1) : addDays(anchor, 7)); setPicked(null); }}><ChevronRight /></Button>
            <h3 className="ml-2 text-lg font-semibold tracking-tight">{range}</h3>
            {anchorPick ? <Button variant="link" size="sm" onClick={() => { setAnchor(null); setPicked(null); }}>Today</Button> : null}
          </div>
          <Segmented label="Sessions view" value={view} options={[{ value: "month", label: "Month" }, { value: "week", label: "Week" }]} onChange={setView} />
        </div>
        {view === "month"
          ? <MonthGrid days={days} items={items} today={today} onOpen={(item) => () => setPicked(item.date)} onAdd={setPicked} onPickDay={setPicked} month={anchor.slice(0, 7)} columns={7} readOnly />
          : <TimeGrid days={days} items={items} today={today} onOpen={(item) => () => setPicked(item.date)} onAdd={setPicked} onPickDay={setPicked} />}
        {inRange.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No sessions in {view === "month" ? monthYear(anchor) : "this week"}.{" "}
            {next ? <button type="button" className="font-medium text-info hover:underline" onClick={() => { setAnchor(next.date); setPicked(next.date); }}>Go to the next session, {shortDate(next.date)}</button> : null}
          </p>
        ) : null}
        {day ? (
          <section aria-label={`Sessions on ${fullDate(day)}`}>
            <h3 className="mb-1 text-sm font-semibold">{weekdayName(day)} {fullDate(day)}</h3>
            {onDay.length ? (
              <ul className="divide-y">
                {onDay.map((e) => (
                  <li key={e.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-3 py-2">
                    <span className="min-w-0">
                      <span className="block text-sm font-medium">{e.title}</span>
                      {e.detail && e.detail !== e.title ? <span className="block text-xs text-muted-foreground">{e.detail}</span> : null}
                    </span>
                    <span className="text-sm tabular-nums text-muted-foreground">{sessionTime(e)}</span>
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-muted-foreground">No sessions on this day.</p>}
          </section>
        ) : <p className="text-sm text-muted-foreground">Choose a day or a session to see its times.</p>}
      </div>
    );
  };

  return (
    <Panel
      title={title}
      action={live && q.studentId ? (
        <div className="flex items-center gap-2">
          <SourceBadge kind="verified" />
          <Button size="icon" variant="ghost" className="size-8" aria-label={`Reload ${title} from SBHS`} disabled={q.isFetching} onClick={() => void q.refetch()}><RefreshCw className={q.isFetching ? "animate-spin" : undefined} /></Button>
        </div>
      ) : null}
    >
      {!live ? <NeedsSignIn /> : !q.studentId ? (q.result.status === "unresolved" ? <StudentIdMissing reason={q.result.reason} /> : null) : body()}
    </Panel>
  );
}
