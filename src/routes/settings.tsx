import { createFileRoute, Link } from "@tanstack/react-router";
import { RefreshCw } from "lucide-react";
import { toast } from "sonner";

import { CanvasLinksPanel } from "@/components/canvas-links";
import { JsonButtons } from "@/components/json-io";
import { Toggle } from "@/components/settings-bits";
import { InterfaceSettings } from "@/components/settings-interface";
import { PrivacySettings } from "@/components/settings-privacy";
import { PageHeader, Panel, Segmented, SourceBadge } from "@/components/ui-bits";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { pageHead } from "@/lib/head";
import { useConnection, useProfile, useRefresh } from "@/lib/school-data";
import { disconnect, lastSyncStore } from "@/lib/sbhs/auth";
import { downloadJson, exportAll, importAll, prefsStore, resetAll } from "@/lib/store";
import { syncedLabel } from "@/lib/time";
import type { Prefs } from "@/lib/types";

type Tab = "general" | "interface" | "privacy";

export const Route = createFileRoute("/settings")({
  validateSearch: (s: Record<string, unknown>): { tab?: "interface" | "privacy" } => (s["tab"] === "interface" || s["tab"] === "privacy" ? { tab: s["tab"] } : {}),
  head: () => pageHead("Settings", "Your SBHS connection, calendar and notifications, the look of the app, and how your data is handled."),
  component: SettingsPage,
});

const patch = (p: Partial<Prefs>) => prefsStore.update((old) => ({ ...old, ...p }));

function SettingsPage() {
  const { tab = "general" } = Route.useSearch();
  const navigate = Route.useNavigate();
  const tabs = (
    <div className="mb-4">
      <Segmented<Tab>
        label="Settings section"
        value={tab}
        options={[{ value: "general", label: "General" }, { value: "interface", label: "Interface" }, { value: "privacy", label: "Privacy" }]}
        onChange={(next) => void navigate({ to: "/settings", search: next === "general" ? {} : { tab: next } })}
      />
    </div>
  );
  if (tab === "interface") return <div><PageHeader title="Settings" />{tabs}<InterfaceSettings /></div>;
  if (tab === "privacy") return <div><PageHeader title="Settings" />{tabs}<PrivacySettings /></div>;
  return <div><PageHeader title="Settings" />{tabs}<GeneralSettings /></div>;
}

function GeneralSettings() {
  const prefs = prefsStore.use();
  const connection = useConnection();
  const connected = connection === "connected";
  const profile = useProfile();
  const lastSync = lastSyncStore.use();
  const sync = useRefresh();
  const student = profile.data ? `${profile.data.givenName} ${profile.data.surname}`.trim() : "";
  const refresh = () => {
    sync.refresh().then(
      (fresh) => (fresh ? toast.success("School data refreshed.") : toast.error("Couldn't refresh your school data. Try again in a moment.")),
      () => toast.error("Couldn't refresh your school data. Try again in a moment."),
    );
  };

  return (
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="SBHS account" action={<SourceBadge kind="verified" />}>
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-6 gap-y-2.5 text-sm">
            <dt className="text-muted-foreground">Status</dt>
            <dd role="status">
              <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-medium bg-success-soft text-success`}>
                <span className="size-1.5 rounded-full bg-current" />
                {connected ? "Connected" : "Not connected"}
              </span>
            </dd>
            <dt className="text-muted-foreground">Student</dt>
            <dd className="truncate font-medium">{student ? student : profile.error ? "Name didn't load" : "…"}</dd>
            <dt className="text-muted-foreground">Last successful sync</dt>
            <dd>{lastSync ? syncedLabel(lastSync) : "Not yet"}</dd>
          </dl>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button onClick={refresh} disabled={sync.busy}>
              <RefreshCw className={sync.busy ? "animate-spin" : ""} />
              Refresh data
            </Button>
            <Button variant="outline" onClick={() => { disconnect(); toast.success("SBHS account disconnected."); }}>Disconnect account</Button>
            <Button variant="ghost" asChild><Link to="/api-status">Check SBHS connection</Link></Button>
          </div>
          <p className="mt-3 text-sm text-muted-foreground">
            Your timetable, notices, calendar and award points come straight from SBHS to this browser and are not stored on any server. Disconnecting removes your sign-in from this browser. The Privacy tab explains this in full.
          </p>
        </Panel>

        <Panel title="Student profile">
          <div className="space-y-1.5">
            <Label htmlFor="display-name">Name to greet you with</Label>
            <Input id="display-name" maxLength={60} value={prefs.displayName} placeholder={profile.data?.givenName ?? "Your first name"} onChange={(e) => patch({ displayName: e.target.value })} />
            <p className="text-sm text-muted-foreground">Leave empty to use the name from your SBHS account.</p>
          </div>
          {connected && profile.data ? (
            <dl className="mt-4 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm">
              <dt className="text-muted-foreground">Name</dt><dd>{profile.data.givenName} {profile.data.surname}</dd>
              {profile.data.yearGroup ? <><dt className="text-muted-foreground">Year</dt><dd>{profile.data.yearGroup}</dd></> : null}
              {profile.data.rollClass ? <><dt className="text-muted-foreground">Roll class</dt><dd>{profile.data.rollClass}</dd></> : null}
              {profile.data.email ? <><dt className="text-muted-foreground">Email</dt><dd className="truncate">{profile.data.email}</dd></> : null}
            </dl>
          ) : null}
        </Panel>

        <Panel title="Timetable">
          <div className="flex flex-wrap items-center justify-between gap-3 py-2">
            <span>
              <span className="block font-medium">School cycle</span>
              <span className="block text-sm text-muted-foreground">Which timetable opens first on My day.</span>
            </span>
            <Segmented label="Default timetable" value={prefs.timetableView} options={[{ value: "daily", label: "Daily" }, { value: "cycle", label: "Cycle" }]} onChange={(timetableView) => patch({ timetableView })} />
          </div>
        </Panel>

        <Panel title="Calendar">
          <Toggle label="School calendar" checked={prefs.calendarVisibility.school} onChange={(school) => patch({ calendarVisibility: { ...prefs.calendarVisibility, school } })} />
          <Toggle label="Clipboard sessions" checked={prefs.calendarVisibility.clipboard} onChange={(clipboard) => patch({ calendarVisibility: { ...prefs.calendarVisibility, clipboard } })} />
          <Toggle label="Personal events" checked={prefs.calendarVisibility.personal} onChange={(personal) => patch({ calendarVisibility: { ...prefs.calendarVisibility, personal } })} />
          <Toggle label="Homework deadlines" checked={prefs.calendarVisibility.homework} onChange={(homework) => patch({ calendarVisibility: { ...prefs.calendarVisibility, homework } })} />
          <Toggle label="Show weekends" checked={prefs.showWeekends} onChange={(showWeekends) => patch({ showWeekends })} />
        </Panel>

        <Panel title="Notifications">
          <Toggle label="Homework due" hint="Overdue homework and homework due today, under the bell." checked={prefs.notifications.homework} onChange={(homework) => patch({ notifications: { ...prefs.notifications, homework } })} />
          <Toggle label="Unread notices" hint="Count school notices you haven't opened." checked={prefs.notifications.notices} onChange={(notices) => patch({ notifications: { ...prefs.notifications, notices } })} />
        </Panel>

        <CanvasLinksPanel />

        <Panel title="Your data">
          <p className="text-sm text-muted-foreground">
            Homework, personal events, links, your own Canvas links, award and Clipboard tracking, and preferences are saved only in this browser. A Canvas link you add, confirm or report for one of your classes is shared with that class. They stay when you log out. Export a copy to move them to another device. Exports never include your SBHS sign-in or school data.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <JsonButtons
              onExport={() => downloadJson("cadence-backup.json", exportAll())}
              onImport={(data) => {
                const sections = importAll(data);
                return sections ? `Imported ${sections} ${sections === 1 ? "section" : "sections"} from your backup.` : "That file isn't a backup from This Cadence.";
              }}
            />
            <AlertDialog>
              <AlertDialogTrigger asChild><Button variant="outline" size="sm" className="text-destructive">Reset local data</Button></AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Reset everything saved in this browser?</AlertDialogTitle>
                  <AlertDialogDescription>
                    This deletes your homework, personal events, links, Canvas course links, award and Clipboard tracking, and preferences. It can't be undone. Your SBHS connection stays as it is.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={() => { resetAll(); toast.success("Local data reset."); }}>Reset data</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </Panel>
      </div>
  );
}
