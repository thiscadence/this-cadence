import { createFileRoute } from "@tanstack/react-router";
import { ClipboardCheck, RefreshCw } from "lucide-react";

import { NeedsSignIn, StudentIdMissing, usePager } from "@/components/core-section";
import { EmptyState, PageHeader, Panel, SourceBadge } from "@/components/ui-bits";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { assessmentLabel, type Assessment } from "@/lib/assessments";
import { useAssessments, useLive } from "@/lib/core-data";
import { pageHead } from "@/lib/head";
import { formatTime, fullDate, useToday, weekdayName } from "@/lib/time";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/assessments")({
  head: () => pageHead("Assessments", "Your class assessments and examinations from SBHS, with dates, times and details."),
  component: AssessmentsPage,
});

function AssessmentRow({ a }: { a: Assessment }) {
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 py-3">
      <div className="min-w-0">
        <p className="font-medium">{a.title}</p>
        <p className="mt-0.5 text-sm text-muted-foreground">
          {[a.subject || "Subject not given by SBHS", `${weekdayName(a.date)} ${fullDate(a.date)}`, a.time ? `${formatTime(a.time)}${a.end ? ` – ${formatTime(a.end)}` : ""}` : ""].filter(Boolean).join(" · ")}
        </p>
        {a.details.length ? <p className="mt-0.5 text-sm text-muted-foreground">{a.details.join(" · ")}</p> : null}
      </div>
      <span className={cn("shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold", a.kind === "exam" ? "bg-highlight/50 text-foreground" : "bg-secondary text-muted-foreground")}>{assessmentLabel(a)}</span>
    </li>
  );
}

function PastList({ items }: { items: Assessment[] }) {
  const { visible, control } = usePager(items, "assessments");
  return (
    <div>
      <ul className="divide-y" aria-label="Past assessments">{visible.map((a) => <AssessmentRow key={a.key} a={a} />)}</ul>
      {control}
    </div>
  );
}

function AssessmentsPage() {
  const live = useLive();
  const today = useToday();
  const list = useAssessments();
  const upcoming = today && list.items ? list.items.filter((a) => a.date >= today) : [];
  const past = today && list.items ? list.items.filter((a) => a.date < today).toReversed() : [];
  const refresh = live && list.studentId ? (
    <div className="flex items-center gap-2">
      <SourceBadge kind="verified" />
      <Button size="icon" variant="ghost" className="size-8" aria-label="Reload assessments from SBHS" disabled={list.loading} onClick={list.refetch}><RefreshCw className={list.loading ? "animate-spin" : undefined} /></Button>
    </div>
  ) : null;

  return (
    <div>
      <PageHeader title="Assessments" subtitle="Class assessments and examinations recorded by the school. Times are Sydney time." />
      {!live ? <Panel><NeedsSignIn /></Panel> : !list.studentId ? (
        <Panel>{list.result.status === "unresolved" ? <StudentIdMissing reason={list.result.reason} /> : <Skeleton className="h-24" />}</Panel>
      ) : (
        <div className="grid gap-4">
          {list.problems.map((p) => <p key={p} role="alert" className="rounded-xl bg-warning-soft px-3 py-2 text-sm text-warning">{p}</p>)}
          <Panel title="Upcoming" action={refresh}>
            {!list.items || !today ? <Skeleton className="h-24 w-full rounded-xl" /> : upcoming.length === 0 ? (
              <EmptyState icon={ClipboardCheck} title="Nothing coming up" text="SBHS lists no upcoming class assessments or examinations for you." />
            ) : <ul className="divide-y" aria-label="Upcoming assessments">{upcoming.map((a) => <AssessmentRow key={a.key} a={a} />)}</ul>}
          </Panel>
          {past.length ? <Panel title="Earlier this year"><PastList items={past} /></Panel> : null}
        </div>
      )}
    </div>
  );
}
