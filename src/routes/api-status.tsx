import { createFileRoute } from "@tanstack/react-router";
import { Copy, Play } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { NeedsSignIn, StudentIdMissing } from "@/components/core-section";
import { PageHeader, Panel } from "@/components/ui-bits";
import { Button } from "@/components/ui/button";
import { useLive, useStudent } from "@/lib/core-data";
import { pageHead } from "@/lib/head";
import { ENDPOINT_SECTIONS, endpointFor } from "@/lib/sbhs/endpoint-list";
import { CHECK_STATUSES, runEndpointChecks, STATUS_LABEL, type CheckResult, type CheckStatus } from "@/lib/sbhs/endpoint-check";
import { sydneyParts } from "@/lib/time";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/api-status")({
  head: () => ({ meta: [...pageHead("SBHS connection check", "Tests every SBHS endpoint with your sign-in.").meta, { name: "robots", content: "noindex" }] }),
  component: ApiStatus,
});

const TONE: Record<CheckStatus, string> = { pass: "text-success", empty: "text-info", auth: "text-destructive", forbidden: "text-destructive", "invalid-id": "text-destructive", "not-found": "text-destructive", server: "text-destructive", network: "text-destructive", error: "text-destructive", skipped: "text-muted-foreground" };

function ApiStatus() {
  const live = useLive();
  const { studentId, username, result } = useStudent();
  const [results, setResults] = useState<Record<string, CheckResult>>({});
  const [running, setRunning] = useState(false);

  const run = async () => {
    setRunning(true);
    setResults({});
    const today = sydneyParts(new Date()).date;
    await runEndpointChecks({ username, studentId, date: today, year: today.slice(0, 4) }, (r) => setResults((prev) => ({ ...prev, [r.key]: r })));
    setRunning(false);
  };
  const report = () => {
    const rows = ENDPOINT_SECTIONS.flatMap((sec) => [`\n${sec.section}`, ...sec.entries.map((entry) => {
      const r = results[endpointFor(entry.path).key];
      return `- ${entry.path} ${entry.description} — ${r ? `${STATUS_LABEL[r.status].toUpperCase()}${r.httpStatus ? ` [HTTP ${r.httpStatus}]` : ""} (${r.note}${r.count !== null ? `, ${r.count} items` : ""}${r.shapes.length ? `; fields: ${r.shapes.join("; ")}` : r.fields.length ? `; fields: ${r.fields.join(", ")}` : ""})` : "not run"}`;
    })]);
    const summary = CHECK_STATUSES.map((k) => `${STATUS_LABEL[k]} ${counts[k] ?? 0}`).join(" · ");
    const header = `This Cadence SBHS connection check — ${new Date().toISOString()}\nstudentId verified: ${studentId && result.status === "resolved" ? `yes (from ${result.source})` : "no"}\n${summary}\n(No tokens, IDs or record values are included. Each field lists the kind of value it holds and in how many records.)\n`;
    void navigator.clipboard.writeText(header + rows.join("\n")).then(() => toast.success("Report copied"));
  };
  const counts = Object.values(results).reduce((a, r) => ({ ...a, [r.status]: (a[r.status] ?? 0) + 1 }), {} as Record<string, number>);

  return (
    <div>
      <PageHeader
        title="SBHS connection check"
        subtitle="Calls each of the 40 SBHS endpoints once with your sign-in, listed under every section SBHS files it in. Only the outcome, field names and the kind of value in each field are shown; nothing is saved or sent anywhere."
        actions={live ? (
          <>
            <Button size="sm" onClick={() => void run()} disabled={running}><Play /> {running ? "Running…" : "Run all checks"}</Button>
            <Button size="sm" variant="outline" onClick={report} disabled={!Object.keys(results).length}><Copy /> Copy report</Button>
          </>
        ) : null}
      />
      {!live ? <NeedsSignIn /> : (
        <div className="space-y-4">
          {!studentId && result.status === "unresolved" ? <StudentIdMissing reason={`${result.reason} Student-specific endpoints will be skipped.`} /> : null}
          {Object.keys(results).length ? <p className="text-sm text-muted-foreground">{CHECK_STATUSES.filter((k) => counts[k]).map((k) => `${STATUS_LABEL[k]} ${counts[k]}`).join(" · ")}</p> : null}
          {ENDPOINT_SECTIONS.map((sec) => (
            <Panel key={sec.section} title={sec.section}>
              <ul className="divide-y text-sm" aria-label={`${sec.section} endpoints`}>
                {sec.entries.map((entry, i) => {
                  const r = results[endpointFor(entry.path).key];
                  return (
                    <li key={i} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 py-2">
                      <span className="min-w-0">
                        <code className="break-all text-xs">{entry.path}</code>
                        <span className="block text-xs text-muted-foreground">{entry.description}</span>
                        {r ? <span className="block text-xs text-muted-foreground">{r.note}{r.count !== null ? ` · ${r.count} items` : ""}{r.shapes.length ? ` · ${r.shapes.slice(0, 12).join("; ")}` : ""}</span> : null}
                      </span>
                      <span className={cn("text-xs font-semibold uppercase", r ? TONE[r.status] : "text-muted-foreground")}>{r ? STATUS_LABEL[r.status] : "—"}</span>
                    </li>
                  );
                })}
              </ul>
            </Panel>
          ))}
        </div>
      )}
    </div>
  );
}
