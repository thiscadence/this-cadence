import { createFileRoute } from "@tanstack/react-router";
import { ExternalLink } from "lucide-react";

import { PageHeader, Segmented } from "@/components/ui-bits";
import { Button } from "@/components/ui/button";
import { ClipboardAttendancePanel, StudentCorePanel } from "@/components/core-section";
import { SessionsCalendar } from "@/components/sessions-calendar";
import { ClipboardAttendanceOverview } from "@/components/clipboard-attendance";
import { pageHead } from "@/lib/head";
import { linksStore } from "@/lib/store";

export const Route = createFileRoute("/clipboard")({
  validateSearch: (s: Record<string, unknown>): { tab?: "calendar" | "attendance" } => s["tab"] === "attendance" ? { tab: "attendance" } : {},
  head: () => pageHead("Clipboard", "Your Clipboard sessions calendar and attendance."),
  component: ClipboardPage,
});

function ClipboardPage() {
  const { tab = "calendar" } = Route.useSearch();
  const navigate = Route.useNavigate();
  const links = linksStore.use();
  const official = links.find((l) => l.id === "clipboard")?.["url"] ?? "https://portal.clipboard.app/sbhs/calendar";

  return (
    <div>
      <PageHeader
        title="Clipboard"
        subtitle="Your sessions and attendance."
        actions={<Button asChild size="sm"><a href={official} target="_blank" rel="noreferrer">Open official Clipboard <ExternalLink /></a></Button>}
      />
      <div className="mb-4"><Segmented label="Clipboard view" value={tab} options={[{ value: "calendar", label: "Calendar" }, { value: "attendance", label: "Attendance" }]} onChange={(tab) => void navigate({ to: "/clipboard", search: { tab } })} /></div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
        {tab === "calendar" ? <SessionsCalendar /> : null}
        {tab === "attendance" ? <><ClipboardAttendanceOverview /><ClipboardAttendancePanel title="All attendance records" /><StudentCorePanel title="Pre-explained absences" endpoint="preExplainedAbsences" view="preAbsences" /></> : null}
      </div>
    </div>
  );
}
