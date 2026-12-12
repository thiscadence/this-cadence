// Settings > Privacy. Every statement here describes what the code does: see src/lib/sbhs/client.ts (requests),
// src/lib/sbhs/auth.ts and src/lib/store.ts (browser storage), src/lib/sbhs/token.functions.ts (the only server
// code that contacts SBHS) and src/lib/canvas-community.ts (the shared Canvas link store). Update both together.
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { Panel } from "@/components/ui-bits";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { forgetCommunityVotes, studentMarker } from "@/lib/canvas-community";
import { useStudent } from "@/lib/core-data";
import { useConnection } from "@/lib/school-data";
import { disconnect } from "@/lib/sbhs/auth";
import { resetAll } from "@/lib/store";

const SECTIONS: ReadonlyArray<{ title: string; points: string[] }> = [
  {
    title: "What student data the app accesses",
    points: [
      "After you log in with SBHS, This Cadence reads (never changes) your name, year, roll class and school email; your timetable, bell times and classes; the school calendar and daily notices; your absences and scan-ins; your enrolments; your class assessments and examinations; your award scheme records; and your Clipboard sessions and attendance.",
      "It only reads what the SBHS permission you approved at sign-in allows, and only when you open a page that shows it.",
    ],
  },
  {
    title: "Which data is fetched directly from SBHS",
    points: [
      "All of the school data above. Your own browser asks SBHS for it directly; it does not pass through a This Cadence server.",
      "The page's fonts are loaded from Google Fonts, so Google sees an ordinary web request from your browser (not your school data).",
    ],
  },
  {
    title: "Where SBHS data is stored",
    points: [
      "Only in this page's memory while it is open. It is not written to this browser's storage, and it is gone when you close or reload the tab, then loaded again from SBHS.",
      "It is never stored, logged or cached on a This Cadence server.",
    ],
  },
  {
    title: "How sign-in tokens are stored and used",
    points: [
      "You sign in on SBHS's own page. This Cadence never sees your password.",
      "SBHS issues an access token and a refresh token. They are saved in this browser's local storage, together with the identity details SBHS verified at sign-in (such as your username) and the time of your last sync. They are never included in exports.",
      "The access token is sent only to SBHS, with each request for your data. During sign-in, three one-off check values are kept in this tab's session storage and deleted as soon as sign-in finishes.",
    ],
  },
  {
    title: "What is sent to the This Cadence server",
    points: [
      "Sign-in: the one-time code SBHS hands back, with its check values, is sent to a small This Cadence server function, which swaps it with SBHS for your tokens, checks SBHS's signature on your identity, and hands the result straight back to your browser.",
      "Staying signed in: when the access token expires, your refresh token is sent through the same function to SBHS for a new one.",
      "Community Canvas links, when you add, confirm or report a link for one of your classes: the class code, the Canvas course link and a scrambled marker made from your student number are sent to This Cadence's shared store. To show community links, the class codes of your classes and the same marker are sent. No names, timetables or other school records are sent.",
    ],
  },
  {
    title: "What the server keeps",
    points: [
      "The sign-in function keeps nothing: no tokens, codes or school data are stored or written to logs. It holds SBHS's public signing keys in memory for up to an hour; those are not student data. If the function itself crashes, an error entry without tokens or school data is written to the hosting log, and the hosting provider keeps ordinary request logs that This Cadence doesn't control.",
      "The shared Canvas store keeps, for each shared link: the class code, the Canvas course number, and one scrambled marker per student who confirmed or reported it. The marker is scrambled again with a secret kept in the store, is never sent back to any browser, and is used only to count each student once.",
      "The scrambled marker can't prove who sent it, so confirmation counts are a guide between classmates, not a guarantee.",
    ],
  },
  {
    title: "What is cleared when you sign out",
    points: [
      "\"Disconnect account\" removes your tokens, your verified identity details and your last sync time from this browser, and the school data in memory is dropped.",
      "Things you created (homework, personal events, links, your own Canvas links, award and Clipboard tracking, preferences and read notices) stay in this browser until you reset them or use \"Sign out and clear local data\" below.",
    ],
  },
  {
    title: "Offline use and installing as an app",
    points: [
      "This Cadence has no offline mode and does not install a background worker, so nothing is cached for offline use. Without a connection your school data can't load. Your browser may keep ordinary copies of the app's own files (not your data) to load it faster.",
    ],
  },
  {
    title: "Account deletion and data deletion",
    points: [
      "This Cadence has no accounts of its own: there is no profile, password or record of you on a This Cadence server to delete. Your SBHS account belongs to the school and is not changed by this app.",
      "The only data held outside your browser is anything you shared in the community Canvas store. \"Sign out and clear local data\" removes that too, along with everything saved in this browser. You can also remove This Cadence's access from your SBHS account's connected apps.",
    ],
  },
];

const TABLE: ReadonlyArray<[string, string, string, string]> = [
  ["School data from SBHS (timetable, notices, calendar, attendance, assessments, awards, Clipboard, enrolments, profile)", "This page's memory only", "Until the tab is closed or reloaded, or you disconnect", "Close the tab or disconnect; nothing else is kept"],
  ["SBHS access and refresh tokens", "This browser's local storage", "Until you disconnect, or SBHS ends the session", "Disconnect account, or Sign out and clear local data"],
  ["Verified identity details from sign-in, last sync time", "This browser's local storage", "Until you disconnect", "Disconnect account, or Sign out and clear local data"],
  ["Sign-in check values", "This tab's session storage", "A few seconds, during sign-in", "Deleted automatically when sign-in finishes"],
  ["Homework, personal events, links, award and Clipboard tracking, read notices", "This browser's local storage", "Until you delete them", "Delete items one by one, Reset local data, or Sign out and clear local data"],
  ["Your Canvas links", "This browser's local storage", "Until you remove them", "Remove link, Reset local data, or Sign out and clear local data"],
  ["Preferences and interface settings", "This browser's local storage", "Until you reset them", "Reset local data, or Sign out and clear local data"],
  ["Community Canvas links you shared, confirmed or reported (class code, Canvas course link, scrambled student marker)", "This Cadence's shared store", "Until you withdraw it; a link nobody confirms any more is removed", "Remove or replace the link, or Sign out and clear local data"],
  ["Sign-in code and tokens passing through the server", "Not stored", "Only for the moment of the exchange", "Nothing to delete"],
];

export function PrivacySettings() {
  const client = useQueryClient();
  const connection = useConnection();
  const { studentId } = useStudent();

  const clearEverything = async () => {
    let sharedRemoved = true;
    if (connection === "connected" && studentId) {
      try { await forgetCommunityVotes(await studentMarker(studentId)); } catch { sharedRemoved = false; }
    }
    resetAll();
    disconnect();
    client.clear();
    if (sharedRemoved) toast.success("Signed out. Everything saved in this browser was cleared.");
    else toast.error("Signed out and cleared this browser, but your shared Canvas confirmations couldn't be removed. Log in and try again to remove them.");
  };

  return (
    <div className="grid gap-4">
      <Panel title="Your data at a glance">
        <div className="overflow-x-auto rounded-xl border">
          <table className="record-table w-full text-left text-sm">
            <thead className="bg-muted/50 text-xs text-muted-foreground">
              <tr>{["Data type", "Storage location", "Retention period", "How to delete it"].map((h) => <th key={h} scope="col" className="px-3 py-2 font-medium">{h}</th>)}</tr>
            </thead>
            <tbody>
              {TABLE.map((row) => (
                <tr key={row[0]} className="border-t align-top">
                  <th scope="row" data-label="Data type" className="px-3 py-2 font-medium">{row[0]}</th>
                  <td data-label="Storage location" className="px-3 py-2">{row[1]}</td>
                  <td data-label="Retention period" className="px-3 py-2">{row[2]}</td>
                  <td data-label="How to delete it" className="px-3 py-2">{row[3]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2">
        {SECTIONS.map((s) => (
          <Panel key={s.title} title={s.title}>
            <ul className="space-y-2 text-sm text-muted-foreground">{s.points.map((p) => <li key={p}>{p}</li>)}</ul>
          </Panel>
        ))}
      </div>

      <Panel title="Delete your data">
        <p className="text-sm text-muted-foreground">
          This signs you out, deletes everything This Cadence saved in this browser, and removes anything you shared in the community Canvas store. There is no This Cadence account to delete beyond this.
        </p>
        <AlertDialog>
          <AlertDialogTrigger asChild><Button variant="outline" className="mt-4 text-destructive">Sign out and clear local data</Button></AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Sign out and permanently delete your data?</AlertDialogTitle>
              <AlertDialogDescription>
                This removes your SBHS sign-in from this browser and permanently deletes your homework, personal events, links, Canvas links, award and Clipboard tracking, preferences and read notices here, plus any Canvas links you shared or confirmed. It can't be undone. Export a backup first if you want to keep a copy.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction onClick={() => void clearEverything()}>Delete and sign out</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </Panel>
    </div>
  );
}
