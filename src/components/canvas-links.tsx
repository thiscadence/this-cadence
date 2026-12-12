import { Check, ExternalLink, Flag, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { ErrorState, Panel } from "@/components/ui-bits";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { CANVAS_EXAMPLE, classKey, NO_CANVAS_LINK } from "@/lib/canvas";
import { communityCode, communityPick, confirmationLabel, useCommunityLinks, type CommunityLink } from "@/lib/canvas-community";
import { useLive, useStudent, useStudentCore } from "@/lib/core-data";
import { subjectsByCode } from "@/lib/next-class";
import { useCycle } from "@/lib/school-data";
import { courseLinksStore, removeCourseLink, saveCourseLink } from "@/lib/store";
import type { CourseLink } from "@/lib/types";
import { cn } from "@/lib/utils";

/** One of the student's classes: SBHS's class code when it is known, and the name the timetable shows. */
export interface LinkedClass { code: string; name: string }

/** The student's own saved link for a class, found by its class code or by the name on the timetable. */
export function findCourseLink(links: CourseLink[], cls: LinkedClass): CourseLink | undefined {
  const code = cls.code ? classKey(cls.code) : "";
  return links.find((l) => (code !== "" && (classKey(l.classCode ?? "") === code || l.id === code)) || l.id === classKey(cls.name));
}

/** The class code behind a name on the timetable, only when exactly one of the student's classes matches it. */
function useClassCode(title: string): string {
  const { studentId } = useStudent();
  const classes = useStudentCore("timetableClasses", studentId);
  let byCode: Record<string, string> = {};
  try { if (classes.data !== undefined) byCode = subjectsByCode(classes.data); } catch { /* no code: the link stays personal */ }
  const key = classKey(title);
  const matches = Object.entries(byCode).filter(([code, name]) => classKey(code) === key || classKey(name) === key);
  return matches.length === 1 ? matches[0]?.[0] ?? "" : "";
}

/** Paste, replace or remove the Canvas course for one class. Rendered only while open. */
export function CanvasLinkDialog({ title, code = "", onClose }: { title: string; code?: string; onClose: () => void }) {
  const links = courseLinksStore.use();
  const guessed = useClassCode(title);
  const classCode = code || guessed;
  const link = findCourseLink(links, { code: classCode, name: title });
  const community = useCommunityLinks(classCode ? [classCode] : []);
  const [value, setValue] = useState(link?.source === "community" ? "" : link?.url ?? "");
  const [error, setError] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const canShare = community.available && classCode !== "";
  const shared = (courseId: string) => community.links.find((l) => l.classCode === communityCode(classCode) && l.courseId === courseId && l.mine === "confirm");

  const save = () => {
    const saveAs = link?.className ?? title;
    const result = saveCourseLink(saveAs, value, confirmed, { ...(classCode ? { classCode } : {}), source: "own" });
    if (!result.ok) return setError(result.error);
    // Every link a student adds for a matched class is shared with that class automatically.
    if (canShare) {
      if (link && link.courseId !== result.courseId && shared(link.courseId)) community.vote.mutate({ classCode, courseId: link.courseId, kind: "withdraw" });
      community.vote.mutate({ classCode, courseId: result.courseId, kind: "confirm" }, {
        onSuccess: () => toast.success(`Your Canvas link for ${title} was saved and shared with your class.`),
        onError: (e) => toast.error(`Your link was saved for you, but it wasn't shared. ${e.message}`),
      });
    } else {
      // A link the student stops using is no longer vouched for by them.
      if (link && link.courseId !== result.courseId && shared(link.courseId)) community.vote.mutate({ classCode, courseId: link.courseId, kind: "withdraw" });
      toast.success(`Your Canvas link for ${title} was saved. Only you can see it.`);
    }
    onClose();
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{classCode && classKey(classCode) !== classKey(title) ? `${classCode} · ${title}` : title}</DialogTitle>
          <DialogDescription>
            {link ? "A Canvas link is saved for this class. Paste a different address to replace it." : NO_CANVAS_LINK}
          </DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save(); }}>
          <div className="space-y-1.5">
            <Label htmlFor="canvas-course-url">Canvas course address</Label>
            <Input
              id="canvas-course-url"
              autoFocus
              inputMode="url"
              value={value}
              placeholder={CANVAS_EXAMPLE}
              aria-invalid={error ? true : undefined}
              aria-describedby="canvas-course-help"
              onChange={(e) => { setValue(e.target.value); setError(""); }}
            />
            {error ? (
              <p id="canvas-course-help" role="alert" className="text-sm text-destructive">{error}</p>
            ) : (
              <p id="canvas-course-help" className="text-sm text-muted-foreground">
                Open the course in Canvas, copy the address from the top of the browser and paste it here.
              </p>
            )}
          </div>
          <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} /><span>I opened this course in Canvas and checked that its course name and class code match {title}.</span></label>
          <DialogFooter className="gap-2">
            {link ? (
              <Button
                type="button"
                variant="outline"
                className="text-destructive sm:mr-auto"
                onClick={() => {
                  if (shared(link.courseId)) community.vote.mutate({ classCode, courseId: link.courseId, kind: "withdraw" });
                  removeCourseLink(link.className);
                  toast.success(`Canvas link removed from ${title}.`);
                  onClose();
                }}
              >
                <Trash2 /> Remove link
              </Button>
            ) : null}
            <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={!confirmed}>Save link</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** A class name that opens its Canvas course in a new tab, or asks for the course link when none is saved. */
export function ClassLink({ title, className }: { title: string; className?: string }) {
  const links = courseLinksStore.use();
  const link = links.find((l) => l.id === classKey(title) || classKey(l.classCode ?? "") === classKey(title));
  const [asking, setAsking] = useState(false);
  const style = cn("cursor-pointer rounded-sm text-left underline-offset-4 hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring", className);

  if (link) {
    return (
      <a href={link.url} target="_blank" rel="noreferrer" className={style} title={`Open ${title} in Canvas (new tab)`}>
        {title}
      </a>
    );
  }
  return (
    <>
      <button type="button" className={style} title="Add this class's Canvas course" onClick={() => setAsking(true)}>
        {title}
      </button>
      {asking ? <CanvasLinkDialog title={title} onClose={() => setAsking(false)} /> : null}
    </>
  );
}

const chip = "inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-semibold";

function ClassRow({ cls, own, pick, sharing, busy, onEdit, onVote }: {
  cls: LinkedClass;
  own: CourseLink | undefined;
  pick: CommunityLink | null;
  sharing: boolean;
  busy: boolean;
  onEdit: () => void;
  onVote: (link: CommunityLink, kind: "confirm" | "report") => void;
}) {
  const usingCommunity = !!own && !!pick && own.courseId === pick.courseId;
  const label = cls.code && classKey(cls.code) !== classKey(cls.name) ? cls.code : cls.name;
  return (
    <li className="grid gap-2 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-3">
      <div className="min-w-0">
        <p className="flex flex-wrap items-baseline gap-x-2">
          <span className="font-semibold">{label}</span>
          {label !== cls.name ? <span className="truncate text-sm text-muted-foreground">{cls.name}</span> : null}
        </p>
        <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
          {own && !usingCommunity ? <span className={cn(chip, "bg-secondary text-foreground")}>Use my own</span> : null}
          {usingCommunity ? <span className={cn(chip, "bg-success-soft text-success")}>Community link</span> : null}
          {!own && pick ? <span className={cn(chip, "bg-highlight/50 text-foreground")}>Community link</span> : null}
          {!own && !pick ? <span className="text-warning">Needs a Canvas link</span> : null}
          {own ? (
            <a href={own.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-info underline-offset-2 hover:underline">
              Open in Canvas <ExternalLink className="size-3.5 shrink-0" />
            </a>
          ) : null}
          {pick && (usingCommunity || !own) ? <span className="text-muted-foreground">{confirmationLabel(pick)}</span> : null}
        </p>
        {own && pick && !usingCommunity ? (
          <p className="mt-1 text-sm text-muted-foreground">
            Your class also has a community link. {confirmationLabel(pick)}.{" "}
            <a href={pick.url} target="_blank" rel="noreferrer" className="text-info underline-offset-2 hover:underline">Check it in Canvas</a>
          </p>
        ) : null}
        {!own && pick ? (
          <p className="mt-1 text-sm text-muted-foreground">
            <a href={pick.url} target="_blank" rel="noreferrer" className="text-info underline-offset-2 hover:underline">Check it in Canvas</a> before confirming that it is your class.
          </p>
        ) : null}
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {pick && sharing && !usingCommunity ? (
          <Button size="sm" disabled={busy} aria-label={`Confirm the community link for ${label}`} onClick={() => onVote(pick, "confirm")}><Check /> Confirm</Button>
        ) : null}
        {pick && sharing && (usingCommunity || !own) ? (
          <Button size="sm" variant="ghost" disabled={busy} aria-label={`Report the community link for ${label} as wrong`} onClick={() => onVote(pick, "report")}><Flag /> Wrong link?</Button>
        ) : null}
        {own ? (
          <Button size="sm" variant="outline" aria-label={`Change the Canvas link for ${label}`} onClick={onEdit}><Pencil /> {usingCommunity ? "Use my own" : "Change"}</Button>
        ) : (
          <Button size="sm" variant="outline" aria-label={`Add a Canvas link for ${label}`} onClick={onEdit}><Plus /> {pick ? "Use my own" : "Add link"}</Button>
        )}
      </div>
    </li>
  );
}

/** Settings: every class with its own Canvas link, the community link classmates confirmed, or a prompt to add one. */
export function CanvasLinksPanel() {
  const live = useLive();
  const { studentId } = useStudent();
  const core = useStudentCore("timetableClasses", studentId);
  const cycle = useCycle(true);
  const links = courseLinksStore.use();
  const [editing, setEditing] = useState<LinkedClass | null>(null);

  // Signed in: SBHS's class list, with real class codes. Otherwise the names on the timetable.
  let byCode: Record<string, string> | null = null;
  let classError: Error | null = live ? core.error : cycle.error;
  if (live && core.data !== undefined) {
    try { byCode = subjectsByCode(core.data); } catch { classError = new Error("SBHS's class list could not be read."); }
  }
  const classes: LinkedClass[] = [];
  if (byCode) {
    for (const [code, name] of Object.entries(byCode)) classes.push({ code, name });
  } else if (!live) {
    const names = new Map<string, string>();
    for (const day of cycle.data ?? []) for (const lesson of Object.values(day.lessons)) if (lesson.period !== "RC") names.set(classKey(lesson.title), lesson.title);
    for (const name of names.values()) classes.push({ code: "", name });
  }
  // Links saved for classes that are no longer listed stay, so they can be removed.
  for (const l of links) if (!classes.some((c) => findCourseLink([l], c))) classes.push({ code: l.classCode ?? "", name: l.className });
  const sorted = classes.toSorted((a, b) => (a.code || a.name).localeCompare(b.code || b.name, undefined, { numeric: true }));

  const community = useCommunityLinks(classes.map((c) => c.code).filter(Boolean));
  const loading = live ? core.data === undefined && !core.error : !cycle.data && !cycle.error;
  const linked = classes.filter((c) => findCourseLink(links, c)).length;

  const vote = (cls: LinkedClass, link: CommunityLink, kind: "confirm" | "report") => {
    const own = findCourseLink(links, cls);
    if (kind === "confirm") {
      // Clicking Confirm is the student's own check that this is their class.
      if (own && own.courseId !== link.courseId) removeCourseLink(own.className);
      const saved = saveCourseLink(own?.className ?? cls.name, link.url, true, { classCode: cls.code, source: "community" });
      if (!saved.ok) return void toast.error(saved.error);
    }
    community.vote.mutate({ classCode: cls.code, courseId: link.courseId, kind }, {
      onSuccess: () => {
        if (kind === "report") {
          if (own && own.courseId === link.courseId) removeCourseLink(own.className);
          toast.success(`Thanks. The link for ${cls.code} was reported as wrong. Add the right one to replace it.`);
          setEditing(cls);
        } else toast.success(`Community link confirmed for ${cls.code}.`);
      },
      onError: (e) => toast.error(e.message),
    });
  };

  return (
    <Panel title="Canvas links" className="lg:col-span-2">
      <p className="-mt-1 mb-3 text-sm text-muted-foreground">
        Each class has its own Canvas link, and the class name on your timetable opens it in a new tab. A link you add is shared with classmates in the same class, who can confirm it or report it as wrong.
        {classes.length ? ` ${linked} of ${classes.length} classes linked.` : ""}
      </p>
      {classError ? <div className="mb-3"><ErrorState error={classError} onRetry={() => void (live ? core.refetch() : cycle.refetch())} /></div> : null}
      {community.error ? <p role="alert" className="mb-3 rounded-xl bg-warning-soft px-3 py-2 text-sm text-warning">{community.error.message} Your own links still work.</p> : null}
      {!live ? <p className="mb-3 rounded-xl bg-muted/60 px-3 py-2 text-sm text-muted-foreground">Community links, confirmations and reports are available after you log in with SBHS.</p> : null}
      <h3 className="mb-1 text-sm font-semibold text-muted-foreground">Your classes</h3>
      {loading ? <Skeleton className="h-32" /> : classes.length === 0 ? (
        <p className="py-3 text-sm text-muted-foreground">Your classes appear here once your timetable has loaded.</p>
      ) : (
        <ul className="divide-y" aria-label="Classes and their Canvas links">
          {sorted.map((cls) => (
            <ClassRow
              key={`${cls.code}|${classKey(cls.name)}`}
              cls={cls}
              own={findCourseLink(links, cls)}
              pick={cls.code ? communityPick(community.links, cls.code) : null}
              sharing={community.available && cls.code !== ""}
              busy={community.vote.isPending}
              onEdit={() => setEditing(cls)}
              onVote={(link, kind) => vote(cls, link, kind)}
            />
          ))}
        </ul>
      )}
      {editing ? <CanvasLinkDialog title={editing.name} code={editing.code} onClose={() => setEditing(null)} /> : null}
    </Panel>
  );
}
