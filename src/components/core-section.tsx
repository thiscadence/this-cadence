// Shows one SBHS Core API result: loading, error, empty, or a table of what SBHS returned.
import { ChevronLeft, ChevronRight, Database, RefreshCw, UserX } from "lucide-react";
import { useState, type ReactNode } from "react";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

import { EmptyState, ErrorState, Panel, SourceBadge } from "@/components/ui-bits";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useLive, useStudent, useStudentCore, useCore, useWithActivities } from "@/lib/core-data";
import type { CoreParam } from "@/lib/sbhs/core";
import { awardsById, awardsNeedList, categoryNamesById, displayRows, housePoints, type DisplayView } from "@/lib/student-display";
import { useToday } from "@/lib/time";
import { columnsOf, toRows, type Primitive } from "@/lib/sbhs/records";

const label = (k: string) => (k.split(".").pop() ?? k).replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[_-]/g, " ").replace(/^./, (c) => c.toUpperCase());
const show = (v: Primitive | undefined) => (v === null || v === undefined || v === "" ? "—" : typeof v === "boolean" ? (v ? "Yes" : "No") : String(v));

/** Records shown per page in every long SBHS list. */
export const PAGE_SIZE = 10;

/** Page numbers to offer: first, last and those next to the current page; 0 marks a gap. */
export function pageNumbers(page: number, pages: number): number[] {
  const out: number[] = [];
  for (let n = 1; n <= pages; n++) {
    if (n === 1 || n === pages || Math.abs(n - page) <= 1) out.push(n);
    else if (out[out.length - 1] !== 0) out.push(0);
  }
  return out;
}

/** Splits a list into pages of ten with Previous, numbered pages and Next. The whole list is never shown at once. */
export function usePager<T>(items: T[], noun: string): { visible: T[]; control: ReactNode } {
  const [picked, setPage] = useState(1);
  const pages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  const page = Math.min(picked, pages);
  const from = (page - 1) * PAGE_SIZE;
  const visible = items.slice(from, from + PAGE_SIZE);
  if (pages === 1) return { visible, control: null };
  return {
    visible,
    control: (
      <nav aria-label={`Pages of ${noun}`} className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground" aria-live="polite">Showing {from + 1}–{from + visible.length} of {items.length} {noun}</p>
        <div className="flex flex-wrap items-center gap-1">
          <Button variant="outline" size="sm" disabled={page === 1} onClick={() => setPage(page - 1)}><ChevronLeft /> Previous</Button>
          {pageNumbers(page, pages).map((n, i) => n === 0 ? <span key={`gap-${i}`} className="px-1 text-sm text-muted-foreground" aria-hidden>…</span> : (
            <Button key={n} variant={n === page ? "default" : "ghost"} size="sm" className="min-w-8 px-2 tabular-nums" aria-label={`Page ${n}`} {...(n === page ? { "aria-current": "page" as const } : {})} onClick={() => setPage(n)}>{n}</Button>
          ))}
          <Button variant="outline" size="sm" disabled={page === pages} onClick={() => setPage(page + 1)}>Next <ChevronRight /></Button>
        </div>
      </nav>
    ),
  };
}

/** `hide` names fields that are left out of the table (matched on the field's own name, e.g. "timeFrame"). */
export function RecordTable({ data, noun = "records", hide = [] }: { data: unknown; noun?: string; hide?: string[] }) {
  const rows = hide.length ? toRows(data).map((r) => Object.fromEntries(Object.entries(r).filter(([k]) => !hide.includes(k.split(".").pop() ?? k)))) : toRows(data);
  const { visible, control } = usePager(rows, noun);
  if (rows.length === 0) return null;
  const cols = columnsOf(rows);
  return (
    <div>
      <div className="overflow-x-auto rounded-xl border">
        <table className="record-table w-full text-left text-sm">
          <thead className="bg-muted/50 text-xs text-muted-foreground">
            <tr>{cols.map((c) => <th key={c} scope="col" className="px-3 py-2 font-medium whitespace-nowrap">{label(c)}</th>)}</tr>
          </thead>
          <tbody>
            {visible.map((r, i) => (
              <tr key={i} className="border-t">{cols.map((c) => <td key={c} data-label={label(c)} className="px-3 py-2 align-top">{show(r[c])}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
      {control}
    </div>
  );
}

/** Issued awards: date, award name, the points category it counts towards and the exact points SBHS records for it. */
export function AwardList({ rows }: { rows: Record<string, string>[] }) {
  const { visible, control } = usePager(rows, "awards");
  return (
    <div>
      <ul className="divide-y" aria-label="Your awards">
        {visible.map((r, i) => (
          <li key={i} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-2.5">
            <div className="min-w-0">
              <p className="text-sm font-medium">{r["Award"] || "Award name not given by SBHS"}</p>
              <p className="text-xs text-muted-foreground">
                {r["Date"] || "Date not given by SBHS"} · <span title="Points category this award counts towards">{r["Points category"] || "Category not given by SBHS"}</span>
              </p>
            </div>
            {r["Points"] ? (
              <span className="rounded-full bg-accent/70 px-2.5 py-0.5 text-xs font-semibold tabular-nums">{r["Points"]} {r["Points"] === "1" ? "point" : "points"}</span>
            ) : <span className="text-xs text-muted-foreground">Points not given by SBHS</span>}
          </li>
        ))}
      </ul>
      {control}
    </div>
  );
}

/** House totals as horizontal bars, highest at the top, each in the house's own colour. */
export function HouseChart({ rows, year }: { rows: { name: string; points: number; colour: string | null }[]; year: string }) {
  const max = Math.max(1, ...rows.map((r) => r.points));
  return (
    <ol className="grid gap-2.5" aria-label={`House points in ${year}, highest first`}>
      {rows.map((r) => (
        <li key={r.name} className="grid grid-cols-[minmax(4.5rem,7rem)_minmax(0,1fr)_auto] items-center gap-3">
          <span className="truncate text-sm font-medium" title={r.name}>{r.name}</span>
          <div className="h-5 rounded-md bg-muted/60">
            <div className="h-full rounded-md border border-foreground/15" style={{ width: `${Math.max(2, Math.max(0, r.points) / max * 100)}%`, backgroundColor: r.colour ?? "var(--info)" }} />
          </div>
          <span className="min-w-12 text-right text-sm font-semibold tabular-nums">{r.points.toLocaleString("en-AU")}</span>
        </li>
      ))}
    </ol>
  );
}

type Q = { data: unknown; error: Error | null; isPending: boolean; isFetching: boolean; fetchStatus: string; refetch: () => unknown };

const NOUNS: Partial<Record<DisplayView, string>> = { clipboardAttendance: "attendance records", absences: "absences", scans: "scan-ins", classes: "classes", preAbsences: "absences", sessions: "sessions" };

type Shown =
  | { kind: "wait" }
  | { kind: "error"; error: Error }
  | { kind: "house"; year: string; rows: ReturnType<typeof housePoints> }
  | { kind: "rows"; view: DisplayView; rows: ReturnType<typeof displayRows> };

function StudentRecords({ data, view }: { data: unknown; view: DisplayView | "housePoints" }) {
  const today = useToday();
  // An award can name its points category by reference; SBHS's category list turns that into the name.
  const categories = useCore("awardCategories", {}, { staleTime: 3_600_000, enabled: view === "awards" });
  // An issued award normally carries its award (name, category, points). SBHS's award list is read only when one doesn't.
  let needList = false;
  try { needList = view === "awards" && awardsNeedList(data); } catch { /* reported below */ }
  const awardList = useCore("awards", {}, { staleTime: 3_600_000, enabled: needList });
  let shown: Shown;
  try {
    if (view === "housePoints") {
      const year = today ? today.slice(0, 4) : "";
      shown = today ? { kind: "house", year, rows: housePoints(data, year) } : { kind: "wait" };
    } else {
      let categoryNames: Record<string, string> = {};
      try { if (categories.data !== undefined) categoryNames = categoryNamesById(categories.data); } catch { /* the award still shows, without a category */ }
      let awards: Record<string, Record<string, unknown>> = {};
      try { if (awardList.data !== undefined) awards = awardsById(awardList.data); } catch { /* the award still shows what it carries itself */ }
      shown = { kind: "rows", view, rows: displayRows(data, view, { categoryNames, awards }) };
    }
  } catch (e) {
    shown = { kind: "error", error: e instanceof Error ? e : new Error("SBHS records could not be displayed.") };
  }
  if (shown.kind === "error") return <ErrorState error={shown.error} />;
  if (shown.kind === "wait") return <Skeleton className="h-24" />;
  if (shown.kind === "house") {
    return shown.rows.length ? <HouseChart rows={shown.rows} year={shown.year} /> : <p className="text-sm text-muted-foreground">No house points recorded for {shown.year}.</p>;
  }
  const rows = shown.rows;
  if (!rows.length) return <p className="text-sm text-muted-foreground">No records from SBHS.</p>;
  if (shown.view === "nominations") {
    const years = [...new Set(rows.map((r) => r["Year"] ?? "Year not given"))].toSorted().toReversed();
    return <div className="space-y-4">{years.map((year) => <section key={year}><h3 className="mb-2 font-semibold">{year}</h3><ul className="divide-y text-sm">{rows.filter((r) => r["Year"] === year).map((r, i) => <li className="py-2" key={i}>{r["Nomination"]}</li>)}</ul></section>)}</div>;
  }
  if (shown.view === "awards") return <AwardList rows={rows} />;
  return <RecordTable data={rows} noun={NOUNS[shown.view] ?? "records"} />;
}

function Body({ q, empty, view, hide }: { q: Q; empty: string; view?: DisplayView | "housePoints"; hide?: string[] }) {
  const table = (data: unknown) => <RecordTable data={data} {...(hide ? { hide } : {})} />;
  // A failed refresh keeps the records already loaded and says the refresh failed.
  if (q.error && q.data !== undefined) {
    return (
      <div className="grid gap-3">
        <p role="alert" className="rounded-xl bg-warning-soft px-3 py-2 text-sm text-warning">Couldn't refresh from SBHS, so this shows what loaded earlier. {q.error.message}</p>
        {toRows(q.data).length === 0 ? <EmptyState icon={Database} title="Nothing here" text={empty} /> : view ? <StudentRecords data={q.data} view={view} /> : table(q.data)}
      </div>
    );
  }
  if (q.error) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  if (q.isPending && q.fetchStatus !== "idle") return <Skeleton className="h-24 w-full rounded-xl" />;
  if (q.isPending) return null;
  if (toRows(q.data).length === 0) return <EmptyState icon={Database} title="Nothing here" text={empty} />;
  return view ? <StudentRecords data={q.data} view={view} /> : table(q.data);
}

export function Refresh({ q, title }: { q: Q; title: string }) {
  return (
    <div className="flex items-center gap-2">
      <SourceBadge kind="verified" />
      <Button size="icon" variant="ghost" className="size-8" aria-label={`Reload ${title} from SBHS`} disabled={q.isFetching} onClick={() => void q.refetch()}>
        <RefreshCw className={q.isFetching ? "animate-spin" : undefined} />
      </Button>
    </div>
  );
}

export function NeedsSignIn() {
  return <EmptyState icon={Database} title="Sign in with SBHS" text="This comes straight from SBHS, so it only appears after you log in with SBHS." />;
}

export function StudentIdMissing({ reason }: { reason: string }) {
  return <EmptyState icon={UserX} title="Couldn't identify your student record" text={reason} />;
}

/** A school-wide endpoint. */
export function CorePanel({ title, endpoint, values = {}, empty = "SBHS returned no records.", action, view }: { title: string; endpoint: string; values?: Partial<Record<CoreParam, string>>; empty?: string; action?: ReactNode; view?: DisplayView | "housePoints" }) {
  const live = useLive();
  const today = useToday();
  const q = useCore(endpoint, values, view === "housePoints" ? { enabled: !!today, query: { context: today?.slice(0, 4) ?? "" } } : {});
  return (
    <Panel title={title} action={action ?? (live ? <Refresh q={q} title={title} /> : null)}>
      {live ? <Body q={q} empty={empty} {...(view ? { view } : {})} /> : <NeedsSignIn />}
    </Panel>
  );
}

/** A student-specific endpoint, waiting for the verified studentId. */
export function StudentCorePanel({ title, endpoint, extra = {}, empty = "SBHS returned no records for you.", view, hide }: { title: string; endpoint: string; extra?: Partial<Record<CoreParam, string>>; empty?: string; view?: DisplayView; hide?: string[] }) {
  const live = useLive();
  const { studentId, result } = useStudent();
  const q = useStudentCore(endpoint, studentId, extra);
  return (
    <Panel title={title} action={live && studentId ? <Refresh q={q} title={title} /> : null}>
      {!live ? <NeedsSignIn /> : !studentId ? (result.status === "unresolved" ? <StudentIdMissing reason={result.reason} /> : null) : <Body q={q} empty={empty} {...(view ? { view } : {})} {...(hide ? { hide } : {})} />}
    </Panel>
  );
}

/**
 * The student's Clipboard attendance records, one row each: the activity, the session, and the exact Sydney
 * date and time the roll was marked (roll.timeMarked), beside the status. The dropdown narrows the list to one activity.
 */
export function ClipboardAttendancePanel({ title = "Your attendance" }: { title?: string }) {
  const live = useLive();
  const { studentId, result } = useStudent();
  const q = useStudentCore("clipboardAttendance", studentId);
  const filled = useWithActivities(q.data);
  const [activity, setActivity] = useState("all");
  let rows: Record<string, string>[] | null = null;
  let error: Error | null = q.error;
  if (filled !== undefined) {
    try { rows = displayRows(filled, "clipboardAttendance"); } catch (e) { error = e instanceof Error ? e : new Error("Your attendance records could not be read."); }
  }
  const activities = [...new Set((rows ?? []).map((r) => r["Activity"] ?? "").filter(Boolean))].toSorted((a, b) => a.localeCompare(b));
  const picked = activity === "all" || activities.includes(activity) ? activity : "all";
  const shown = (rows ?? []).filter((r) => picked === "all" || r["Activity"] === picked);
  const body = () => {
    if (error && !rows) return <ErrorState error={error} onRetry={() => void q.refetch()} />;
    if (q.isPending && q.fetchStatus !== "idle") return <Skeleton className="h-24 w-full rounded-xl" />;
    if (!rows) return null;
    if (!rows.length) return <EmptyState icon={Database} title="Nothing here" text="SBHS returned no Clipboard attendance records for you." />;
    return (
      <div className="grid gap-3">
        {q.error ? <p role="alert" className="rounded-xl bg-warning-soft px-3 py-2 text-sm text-warning">Couldn't refresh from SBHS, so this shows what loaded earlier. {q.error.message}</p> : null}
        <div className="flex flex-wrap items-center gap-3">
          <Select value={picked} onValueChange={setActivity}>
            <SelectTrigger className="w-64 max-w-full bg-card" aria-label="Activity"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All activities</SelectItem>
              {activities.map((a) => <SelectItem key={a} value={a}>{a}</SelectItem>)}
            </SelectContent>
          </Select>
          <p className="text-sm text-muted-foreground" aria-live="polite">{shown.length} {shown.length === 1 ? "record" : "records"}, newest first. Marked times are Sydney time.</p>
        </div>
        <RecordTable key={picked} data={shown} noun="attendance records" />
      </div>
    );
  };
  return (
    <Panel title={title} action={live && studentId ? <Refresh q={q} title={title} /> : null}>
      {!live ? <NeedsSignIn /> : !studentId ? (result.status === "unresolved" ? <StudentIdMissing reason={result.reason} /> : null) : body()}
    </Panel>
  );
}
