import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";

import { RecordTable, StudentCorePanel } from "@/components/core-section";
import { ErrorState, PageHeader, Panel } from "@/components/ui-bits";
import { Input } from "@/components/ui/input";
import { useIdentity, useLive, useStudent } from "@/lib/core-data";
import { pageHead } from "@/lib/head";
import { useProfile } from "@/lib/school-data";
import { useToday } from "@/lib/time";

export const Route = createFileRoute("/profile")({
  head: () => pageHead("Profile", "Your SBHS account, verified identity and enrolments."),
  component: ProfilePage,
});

/** Record-keeping fields left out of both enrolment tables; the enrolment itself stays. */
const ENROLMENT_HIDDEN = ["timeFrame", "refId", "studentPersonalRefId"];

function ProfilePage() {
  const live = useLive();
  const identity = useIdentity();
  const profile = useProfile();
  const { result, username } = useStudent();
  const today = useToday();
  const [pickedYear, setYear] = useState<string | null>(null);
  const year = pickedYear ?? today?.slice(0, 4) ?? "";

  return (
    <div>
      <PageHeader title="Profile" subtitle="Who SBHS says you are, and what you're enrolled in." />
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Student details">
          {profile.error ? <ErrorState error={profile.error} onRetry={() => void profile.refetch()} /> : profile.data ? <RecordTable data={profile.data} /> : <p className="text-sm text-muted-foreground">Loading…</p>}
        </Panel>
        <Panel title="Verified sign-in">
          {!live ? <p className="text-sm text-muted-foreground">Log in with SBHS to see this.</p> : (
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-sm">
              <dt className="text-muted-foreground">Identity</dt><dd>{identity?.status === "verified" ? "Verified by SBHS" : "Not provided"}</dd>
              <dt className="text-muted-foreground">Username</dt><dd className="truncate">{username ?? "—"}</dd>
              <dt className="text-muted-foreground">Student ID</dt><dd>{result.status === "resolved" ? `${result.studentId} (from ${result.source === "id_token" ? "sign-in" : "your SBHS account"})` : result.reason}</dd>
              <dt className="text-muted-foreground">Access granted</dt><dd className="truncate">{identity?.scope ?? "—"}</dd>
            </dl>
          )}
        </Panel>
        <StudentCorePanel title="All enrolments" endpoint="enrolments" hide={ENROLMENT_HIDDEN} />
        <div className="lg:col-span-2 space-y-2">
          <label className="flex items-center gap-2 text-sm">School year <Input className="h-8 w-24" inputMode="numeric" value={year} onChange={(e) => setYear(e.target.value.replace(/\D/g, "").slice(0, 4))} /></label>
          <StudentCorePanel title={`Enrolments in ${year}`} endpoint="enrolmentsYear" extra={year.length === 4 ? { schoolYear: year } : {}} hide={ENROLMENT_HIDDEN} />
        </div>
        <StudentCorePanel title="Timetable classes" endpoint="timetableClasses" view="classes" />
        <StudentCorePanel title="Timetable" endpoint="studentTimetable" />
      </div>
    </div>
  );
}
