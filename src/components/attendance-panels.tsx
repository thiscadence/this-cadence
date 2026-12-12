// Attendance: absences with a type or reason filter. Authorised Flexible Late records never reach this list.
import { Database } from "lucide-react";
import { useState } from "react";

import { NeedsSignIn, RecordTable, Refresh, StudentIdMissing } from "@/components/core-section";
import { EmptyState, ErrorState, Panel } from "@/components/ui-bits";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useLive, useStudent, useStudentCore } from "@/lib/core-data";
import { displayRows } from "@/lib/student-display";

/** The types and reasons SBHS recorded on these absences, for the filter. */
export function absenceFilters(rows: Record<string, string>[]): string[] {
  const values = rows.flatMap((r) => [r["Reason"] ?? "", r["Type"] ?? ""]).filter(Boolean);
  return [...new Set(values)].toSorted((a, b) => a.localeCompare(b));
}

export const matchesAbsenceFilter = (row: Record<string, string>, picked: string): boolean =>
  picked === "all" || row["Reason"] === picked || row["Type"] === picked;

export function AbsencesPanel({ title = "Absences" }: { title?: string }) {
  const live = useLive();
  const { studentId, result } = useStudent();
  const q = useStudentCore("absences", studentId);
  const [filter, setFilter] = useState("all");
  let rows: Record<string, string>[] | null = null;
  let error: Error | null = q.error;
  if (q.data !== undefined) {
    try { rows = displayRows(q.data, "absences"); } catch (e) { error = e instanceof Error ? e : new Error("Your absences could not be read."); }
  }
  const options = absenceFilters(rows ?? []);
  const picked = filter === "all" || options.includes(filter) ? filter : "all";
  const shown = (rows ?? []).filter((r) => matchesAbsenceFilter(r, picked));
  const body = () => {
    if (error && !rows) return <ErrorState error={error} onRetry={() => void q.refetch()} />;
    if (q.isPending && q.fetchStatus !== "idle") return <Skeleton className="h-24 w-full rounded-xl" />;
    if (!rows) return null;
    if (!rows.length) return <EmptyState icon={Database} title="Nothing here" text="No absences recorded." />;
    return (
      <div className="grid gap-3">
        {q.error ? <p role="alert" className="rounded-xl bg-warning-soft px-3 py-2 text-sm text-warning">Couldn't refresh from SBHS, so this shows what loaded earlier. {q.error.message}</p> : null}
        <div className="flex flex-wrap items-center gap-3">
          <Select value={picked} onValueChange={setFilter}>
            <SelectTrigger className="w-56 max-w-full bg-card" aria-label="Absence type or reason"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All types and reasons</SelectItem>
              {options.map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}
            </SelectContent>
          </Select>
          <p className="text-sm text-muted-foreground" aria-live="polite">{shown.length} {shown.length === 1 ? "absence" : "absences"}, newest first.</p>
        </div>
        <RecordTable key={picked} data={shown} noun="absences" />
      </div>
    );
  };
  return (
    <Panel title={title} action={live && studentId ? <Refresh q={q} title={title} /> : null}>
      {!live ? <NeedsSignIn /> : !studentId ? (result.status === "unresolved" ? <StudentIdMissing reason={result.reason} /> : null) : body()}
    </Panel>
  );
}
