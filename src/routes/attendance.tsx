import { createFileRoute } from "@tanstack/react-router";

import { AbsencesPanel } from "@/components/attendance-panels";
import { StudentCorePanel } from "@/components/core-section";
import { PageHeader } from "@/components/ui-bits";
import { pageHead } from "@/lib/head";

export const Route = createFileRoute("/attendance")({
  head: () => pageHead("Attendance", "Your absences and scan-ins from SBHS."),
  component: AttendancePage,
});

function AttendancePage() {
  return (
    <div>
      <PageHeader title="Attendance" subtitle="Absences and scan-ins recorded by the school." />
      <div className="grid gap-4 lg:grid-cols-2">
        <AbsencesPanel />
        <StudentCorePanel title="Scan-ins" endpoint="scanIns" view="scans" empty="No scan-ins recorded." />
      </div>
    </div>
  );
}
