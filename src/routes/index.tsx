import { createFileRoute, Link } from "@tanstack/react-router";
import { BookOpen, CalendarDays, CalendarOff, ChevronLeft, ChevronRight, ClipboardCheck, Medal, Newspaper } from "lucide-react";
import { useState } from "react";
import { CycleTimetable, DayTimetable, NowCard, type ExtraItem } from "@/components/timetable";
import { EmptyState, ErrorState, Panel, Segmented } from "@/components/ui-bits";
import { Skeleton } from "@/components/ui/skeleton";
import { pageHead } from "@/lib/head";
import { noticesForYear } from "@/lib/calendar";
import { groupHomework } from "@/lib/homework";
import { useCycle, useDay, useNotices, useProfile } from "@/lib/school-data";
import { useAssessments, useAwardScheme, useClipboardEvents, useFirstScanIn, useLive } from "@/lib/core-data";
import { assessmentLabel } from "@/lib/assessments";
import { lastSyncStore } from "@/lib/sbhs/auth";
import { homeworkStore, prefsStore } from "@/lib/store";
import { addDays, dayMonth, dueLabel, formatTime, sydneyParts, syncedLabel, useNow, weekdayName } from "@/lib/time";

export const Route = createFileRoute("/")({
  head: () => pageHead("My day", "Today's classes, breaks and Clipboard events."),
  component: Dashboard,
});

function Dashboard() {
  const now = useNow(1000);
  const sydney = now ? sydneyParts(now) : null;
  const today = sydney?.date ?? null;
  const [picked, setPicked] = useState<string | null>(null);
  const date = picked ?? today;

  const lastSync = lastSyncStore.use();
  const prefs = prefsStore.use();
  const profile = useProfile();
  const day = useDay(date);
  const todayDay = useDay(today);
  const cycle = useCycle(prefs.timetableView === "cycle");
  const clipboard = useClipboardEvents();
  const name = prefs.displayName || profile.data?.givenName || "";
  const hour = sydney ? Math.floor(sydney.seconds / 3600) : null;
  const greeting = hour === null ? "Hello" : hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  const assessments = useAssessments();
  const extras: ExtraItem[] = [
    ...(clipboard.data ?? []).filter((e) => e.date === date).map((e) => ({ id: e.id, time: e.time, ...(e.end ? { end: e.end } : {}), title: e.title, source: "Clipboard" })),
    ...(assessments.items ?? []).filter((a) => a.date === date).map((a) => ({ id: `assessment-${a.key}`, time: a.time, ...(a.end ? { end: a.end } : {}), title: a.subject ? `${a.title} (${a.subject})` : a.title, source: assessmentLabel(a) })),
  ];
  const synced = lastSync ? syncedLabel(lastSync) : null;
  // The scan-in SBHS recorded on the day shown (today or an earlier day), only when it recorded one.
  const scan = useFirstScanIn(date);

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-display text-3xl leading-tight tracking-tight sm:text-[2.5rem] 2xl:text-5xl">
            {greeting}
            {name ? <>, <span className="italic text-info/80">{name}</span></> : null}
          </h1>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-2 rounded-full bg-success-soft px-2.5 py-0.5 text-xs font-medium text-success">
              <span className="size-1.5 rounded-full bg-current" />
              {synced ? `Synced ${synced}` : "Syncing with SBHS…"}
            </span>
          </div>
        </div>
        <Segmented
          label="Timetable view"
          value={prefs.timetableView}
          options={[{ value: "daily", label: "Daily" }, { value: "cycle", label: "Cycle" }]}
          onChange={(timetableView) => prefsStore.update((p) => ({ ...p, timetableView }))}
        />
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_17rem] xl:grid-cols-[minmax(0,1fr)_20rem] xl:gap-6 2xl:mt-8 2xl:grid-cols-[minmax(0,1fr)_22rem] 2xl:gap-8">
        <div className="min-w-0">
          {prefs.timetableView === "cycle" ? (
            cycle.error ? (
              <ErrorState error={cycle.error} onRetry={() => void cycle.refetch()} />
            ) : cycle.data ? (
              <CycleTimetable days={cycle.data} todayNumber={todayDay.info?.dayNumber ?? null} />
            ) : (
              <Skeleton className="h-96 rounded-2xl" />
            )
          ) : (
            <section className="panel p-3 sm:p-4 2xl:p-5" aria-label="Timetable">
              <div className="mb-3 flex items-center gap-2 px-1 sm:px-2">
                <CalendarDays className="size-5 shrink-0 text-muted-foreground" strokeWidth={1.5} />
                <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3 pl-1.5">
                  {date ? (
                    <>
                      <h2 className="text-xl font-semibold tracking-tight">{weekdayName(date)}</h2>
                      <span className="text-sm text-muted-foreground">
                        {dayMonth(date)}
                        {day.info && day.info.dayNumber > 0 ? `, Wk ${day.info.week}${day.info.weekType}` : ""}
                      </span>
                    </>
                  ) : (
                    <Skeleton className="h-8 w-56" />
                  )}
                </div>
                {picked && picked !== today ? (
                  <button type="button" onClick={() => setPicked(null)} className="shrink-0 px-1 text-sm font-medium text-info underline-offset-4 hover:underline">Today</button>
                ) : null}
                <button type="button" aria-label="Previous day" disabled={!date} onClick={() => date && setPicked(addDays(date, -1))} className="shrink-0 rounded-lg p-2 text-muted-foreground hover:bg-accent/60 hover:text-foreground">
                  <ChevronLeft className="size-4" />
                </button>
                <button type="button" aria-label="Next day" disabled={!date} onClick={() => date && setPicked(addDays(date, 1))} className="shrink-0 rounded-lg p-2 text-muted-foreground hover:bg-accent/60 hover:text-foreground">
                  <ChevronRight className="size-4" />
                </button>
              </div>

              {day.error ? (
                <ErrorState error={day.error} onRetry={day.retry} />
              ) : day.loading ? (
                <div className="space-y-1.5" aria-busy="true" aria-label="Loading timetable">
                  {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="ml-[4.5rem] h-11 rounded-xl sm:ml-20" />)}
                </div>
              ) : day.rows.length === 0 ? (
                <>
                  <EmptyState
                    icon={CalendarOff}
                    title={day.offReason || "No lessons on this day"}
                    text={day.offReason ? "SBHS lists no school day for this date." : "Nothing is timetabled for you on this day."}
                  />
                  {extras.length || scan ? <div className="mt-4"><DayTimetable rows={[]} seconds={null} extras={extras} scan={scan} /></div> : null}
                </>
              ) : (
                <DayTimetable rows={day.rows} seconds={date === today && sydney ? sydney.seconds : null} extras={extras} scan={scan} />
              )}
            </section>
          )}
        </div>

        <aside className="grid min-w-0 content-start gap-3 md:grid-cols-2 lg:grid-cols-1 xl:gap-4">
          {sydney && !todayDay.loading && !todayDay.error ? (
            todayDay.rows.length ? <NowCard rows={todayDay.rows} seconds={sydney.seconds} /> : (
              <section className="panel p-5"><p className="text-lg font-semibold tracking-tight">No school today</p><p className="mt-1 text-sm text-muted-foreground">{todayDay.offReason && todayDay.offReason !== "No school" ? `${todayDay.offReason}. ` : ""}Enjoy the break.</p></section>
            )
          ) : todayDay.error ? null : <Skeleton className="h-40 rounded-2xl" />}

          {clipboard.error ? <ErrorState error={clipboard.error} onRetry={() => void clipboard.refetch()} /> : null}

          <AssessmentsSoon today={today} />
          <HomeworkSoon today={today} />
          <NoticesToday today={today} yearGroup={profile.data?.yearGroup ?? ""} />
          <AwardsSummary />
        </aside>
      </div>

    </div>
  );
}

const more = "shrink-0 text-sm font-medium text-info underline-offset-4 hover:underline";
const SOON_DAYS = 7;
const SHOWN = 4;

const ASSESSMENT_DAYS = 14;

/** Class assessments and examinations in the next two weeks, from SBHS. Signed-in students only. */
function AssessmentsSoon({ today }: { today: string | null }) {
  const live = useLive();
  const list = useAssessments();
  if (!live) return null;
  const soon = today && list.items ? list.items.filter((a) => a.date >= today && a.date <= addDays(today, ASSESSMENT_DAYS)) : null;
  return (
    <Panel title="Assessments" icon={ClipboardCheck} action={<Link to="/assessments" className={more}>All assessments</Link>}>
      {list.problems.length && !soon?.length ? (
        <p role="alert" className="text-sm text-warning">Your assessments didn't load from SBHS.</p>
      ) : !soon ? <Skeleton className="h-16 rounded-xl" /> : soon.length === 0 ? (
        <p className="text-sm text-muted-foreground">None in the next {ASSESSMENT_DAYS} days.</p>
      ) : (
        <ul className="divide-y text-sm">
          {soon.slice(0, SHOWN).map((a) => (
            <li key={a.key} className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-3 py-2">
              <span className="min-w-0">
                <span className="block truncate font-medium">{a.title}</span>
                <span className="block truncate text-xs text-muted-foreground">{[assessmentLabel(a), a.subject].filter(Boolean).join(" · ")}</span>
              </span>
              <span className="shrink-0 text-xs font-medium text-muted-foreground">{dayMonth(a.date)}{a.time ? `, ${formatTime(a.time)}` : ""}</span>
            </li>
          ))}
          {soon.length > SHOWN ? <li className="pt-2 text-xs text-muted-foreground">and {soon.length - SHOWN} more</li> : null}
        </ul>
      )}
    </Panel>
  );
}

/** Homework that is overdue or due within the next week. */
function HomeworkSoon({ today }: { today: string | null }) {
  const items = homeworkStore.use();
  const groups = today ? groupHomework(items, today) : null;
  const soon = groups && today ? [...groups.overdue, ...groups.upcoming.filter((h) => h.dueDate <= addDays(today, SOON_DAYS))] : [];
  return (
    <Panel title="Homework due soon" icon={BookOpen} action={<Link to="/homework" className={more}>All homework</Link>}>
      {!groups || !today ? <Skeleton className="h-16 rounded-xl" /> : soon.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nothing due in the next {SOON_DAYS} days.</p>
      ) : (
        <ul className="divide-y text-sm">
          {soon.slice(0, SHOWN).map((h) => (
            <li key={h.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-3 py-2">
              <span className="min-w-0">
                <span className="block truncate font-medium">{h.title}</span>
                {h.subject ? <span className="block truncate text-xs text-muted-foreground">{h.subject}</span> : null}
              </span>
              <span className={`shrink-0 text-xs font-medium ${h.dueDate < today ? "text-destructive" : "text-muted-foreground"}`}>{dueLabel(h.dueDate, today)}</span>
            </li>
          ))}
          {soon.length > SHOWN ? <li className="pt-2 text-xs text-muted-foreground">and {soon.length - SHOWN} more</li> : null}
        </ul>
      )}
    </Panel>
  );
}

/** Today's daily notices for the student's year, most important first. */
function NoticesToday({ today, yearGroup }: { today: string | null; yearGroup: string }) {
  const notices = useNotices(today);
  const list = notices.data ? noticesForYear(notices.data.notices, yearGroup) : null;
  return (
    <Panel title="Daily notices" icon={Newspaper} action={<Link to="/notices" className={more}>All notices</Link>}>
      {notices.error && !list ? (
        <p role="alert" className="text-sm text-warning">The notices didn't load. {notices.error.message}</p>
      ) : !list ? <Skeleton className="h-16 rounded-xl" /> : list.length === 0 ? (
        <p className="text-sm text-muted-foreground">No notices for you today.</p>
      ) : (
        <ul className="divide-y text-sm">
          {list.slice(0, SHOWN).map((n) => (
            <li key={n.id} className="py-2">
              <span className="block truncate font-medium">{n.title}</span>
              {n.isMeeting && n.meeting ? <span className="block truncate text-xs text-info">{n.meeting}</span> : n.author ? <span className="block truncate text-xs text-muted-foreground">{n.author}</span> : null}
            </li>
          ))}
          {list.length > SHOWN ? <li className="pt-2 text-xs text-muted-foreground">and {list.length - SHOWN} more</li> : null}
        </ul>
      )}
    </Panel>
  );
}

/** Nominations and tier so far, from the same sums as the Award Scheme page. */
function AwardsSummary() {
  const { scheme, error, live } = useAwardScheme();
  const figure = "mt-1 text-2xl font-medium tabular-nums";
  return (
    <Panel title="Awards" icon={Medal} action={<Link to="/awards" className={more}>Details</Link>}>
      <dl className="grid grid-cols-2 gap-3 text-sm">
        <div className="rounded-xl bg-muted/60 p-3">
          <dt className="text-muted-foreground">Nominations</dt>
          <dd className={figure}>{scheme ? scheme.totalNominations : error ? "–" : "…"}</dd>
        </div>
        {live ? (
          <div className="rounded-xl bg-muted/60 p-3">
            <dt className="text-muted-foreground">Pending</dt>
            <dd className={figure}>{scheme ? scheme.pendingNominations : error ? "–" : "…"}</dd>
          </div>
        ) : null}
      </dl>
      {scheme ? (
        <p className="mt-3 text-sm text-muted-foreground">
          {scheme.current ? <>Tier reached: <span className="font-medium text-foreground">{scheme.current.name}</span>. </> : null}
          {scheme.next ? <>{Math.max(0, scheme.next.nominationsRequired - scheme.totalNominations)} more to the <span className="font-medium text-foreground">{scheme.next.name}</span>.</> : "Every tier reached."}
        </p>
      ) : error ? <p role="alert" className="mt-3 text-sm text-warning">Your award records didn't load.</p> : null}
    </Panel>
  );
}
