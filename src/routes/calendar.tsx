import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { MonthGrid, TimeGrid } from "@/components/calendar-views";
import { PageHeader, Segmented, SourceBadge } from "@/components/ui-bits";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { buildCalItems, CATEGORY_COLORS, KIND_COLORS, type CalItem } from "@/lib/calendar";
import { pageHead } from "@/lib/head";
import { useAssessments, useClipboardEvents } from "@/lib/core-data";
import { useSchoolEvents } from "@/lib/school-data";
import { eventsStore, homeworkStore, prefsStore, remove, uid, upsert } from "@/lib/store";
import { addDays, addMonths, dayMonth, monthYear, shortDate, startOfMonth, startOfWeek, useToday, weekdayIndex, weekdayName } from "@/lib/time";
import type { EventCategory, PersonalEvent } from "@/lib/types";
import { cn } from "@/lib/utils";

type View = "month" | "week" | "day";

export const Route = createFileRoute("/calendar")({
  validateSearch: (search: Record<string, unknown>): { view?: View } => {
    const view = search["view"];
    return view === "week" || view === "day" ? { view } : {};
  },
  head: () => pageHead("Calendar", "School calendar, Clipboard sessions, personal events and homework deadlines in month, week and day views."),
  component: CalendarPage,
});

const CATEGORIES: Array<{ value: EventCategory; label: string }> = [
  { value: "personal", label: "Personal" },
  { value: "study", label: "Study" },
  { value: "sport", label: "Sport" },
  { value: "music", label: "Music" },
  { value: "other", label: "Other" },
];
interface Draft {
  id: string | null;
  title: string;
  allDay: boolean;
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
  category: EventCategory;
  notes: string;
}

const newDraft = (date: string): Draft => ({
  id: null, title: "", allDay: true, startDate: date, startTime: "16:00", endDate: date, endTime: "17:00", category: "personal", notes: "",
});

const toDraft = (e: PersonalEvent): Draft => ({
  id: e.id, title: e.title, allDay: e.allDay, startDate: e.start.slice(0, 10), startTime: e.start.slice(11, 16),
  endDate: e.end.slice(0, 10), endTime: e.end.slice(11, 16), category: e.category, notes: e.notes,
});

function CalendarPage() {
  const { view = "month" } = Route.useSearch();
  const navigate = useNavigate();
  const today = useToday();
  const [anchorPick, setAnchor] = useState<string | null>(null);
  const anchor = anchorPick ?? today;
  const [draft, setDraft] = useState<Draft | null>(null);

  const prefs = prefsStore.use();
  const vis = prefs.calendarVisibility;
  const personal = eventsStore.use();
  const homework = homeworkStore.use();

  let from: string | null = null;
  let to: string | null = null;
  if (anchor) {
    if (view === "month") {
      from = startOfWeek(startOfMonth(anchor));
      to = addDays(from, 41);
    } else if (view === "week") {
      from = startOfWeek(anchor);
      to = addDays(from, 6);
    } else {
      from = anchor;
      to = anchor;
    }
  }
  const school = useSchoolEvents(vis.school ? from : null, vis.school ? to : null);
  const clipboard = useClipboardEvents();
  const assessments = useAssessments();
  const items = buildCalItems({ school: school.data ?? [], clipboard: clipboard.data ?? [], assessments: assessments.events, personal, homework, visibility: vis });
  const days = from ? Array.from({ length: view === "month" ? 42 : view === "week" ? 7 : 1 }, (_, i) => addDays(from, i)) : [];
  const shownDays = prefs.showWeekends || view === "day" ? days : days.filter((d) => weekdayIndex(d) < 5);
  const columns = prefs.showWeekends ? 7 : 5;
  const setView = (v: View) => void navigate({ to: "/calendar", search: v === "month" ? {} : { view: v } });
  const pickDay = (date: string) => { setAnchor(date); setView("day"); };

  const open = (item: CalItem) => {
    if (item.kind === "personal") {
      const event = personal.find((e) => e.id === item.refId);
      if (event) setDraft(toDraft(event));
    } else if (item.kind === "homework") {
      void navigate({ to: "/homework" });
    }
  };
  const openable = (item: CalItem) => (item.kind === "school" ? undefined : () => open(item));
  const setVis = (key: keyof typeof vis, value: boolean) =>
    prefsStore.update((p) => ({ ...p, calendarVisibility: { ...p.calendarVisibility, [key]: value } }));
  const step = (dir: number) => {
    if (!anchor) return;
    setAnchor(view === "month" ? addMonths(anchor, dir) : addDays(anchor, dir * (view === "week" ? 7 : 1)));
  };

  const save = () => {
    if (!draft) return;
    const title = draft.title.trim();
    if (!title) return void toast.error("Give the event a title.");
    const start = `${draft.startDate}T${draft.allDay ? "00:00" : draft.startTime}:00`;
    const end = `${draft.endDate < draft.startDate ? draft.startDate : draft.endDate}T${draft.allDay ? "23:59" : draft.endTime}:00`;
    if (end < start) return void toast.error("The event can't end before it starts.");
    upsert(eventsStore, {
      id: draft.id ?? uid(), title, start, end, allDay: draft.allDay, calendar: "personal", category: draft.category, notes: draft.notes.trim(),
    });
    setDraft(null);
    toast.success(draft.id ? "Event updated." : "Event added.");
  };

  return (
    <div>
      <PageHeader
        title="Calendar"
        subtitle="School events, assessments and exams, Clipboard sessions, homework and your own events, each on its date."
        actions={<Button size="sm" disabled={!anchor} onClick={() => anchor && setDraft(newDraft(today ?? anchor))}><Plus /> New event</Button>}
      />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="grid min-w-0 grid-cols-[auto_auto_minmax(0,1fr)] items-center gap-1">
          <Button variant="ghost" size="icon" aria-label="Earlier" onClick={() => step(-1)}><ChevronLeft /></Button>
          <Button variant="ghost" size="icon" aria-label="Later" onClick={() => step(1)}><ChevronRight /></Button>
          <h2 className="min-w-0 ml-2 break-words text-xl font-semibold tracking-tight">
            {anchor ? (view === "month" ? monthYear(anchor) : view === "week" && from && to ? `${shortDate(from)} – ${shortDate(to)}` : `${weekdayName(anchor)} ${dayMonth(anchor)}`) : ""}
          </h2>
          {anchorPick ? <Button variant="link" size="sm" onClick={() => setAnchor(null)}>Today</Button> : null}
        </div>
        <Segmented
          label="Calendar view"
          value={view}
          options={[{ value: "month", label: "Month" }, { value: "week", label: "Week" }, { value: "day", label: "Day" }]}
          onChange={setView}
        />
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div role="group" aria-label="Calendars shown" className="inline-flex max-w-full flex-wrap rounded-3xl bg-accent/70 p-1">
          {([
            ["school", "School calendar", KIND_COLORS.school],
            ["clipboard", "Clipboard sessions", KIND_COLORS.clipboard],
            ["personal", "Personal events", CATEGORY_COLORS["personal"] ?? ""],
            ["homework", "Homework", KIND_COLORS.homework],
          ] as const).map(([key, label, color]) => (
            <button
              key={key}
              type="button"
              aria-pressed={vis[key]}
              onClick={() => setVis(key, !vis[key])}
              className={cn("inline-flex items-center gap-2 rounded-full px-4 py-1 text-sm font-medium transition-colors", vis[key] ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground")}
            >
              <span className={cn("size-2 rounded-full", !vis[key] && "opacity-40")} style={{ backgroundColor: color }} />
              {label}
            </button>
          ))}
        </div>
        {vis.school || vis.clipboard ? <SourceBadge kind="verified" /> : null}
      </div>
      {school.error && vis.school ? (
        <p role="alert" className="mb-4 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-2 text-sm">
          School events didn't load: {school.error.message}{" "}
          <button type="button" className="font-medium text-info hover:underline" onClick={() => void school.refetch()}>Try again</button>
        </p>
      ) : null}

      {clipboard.error && vis.clipboard ? <p role="alert" className="mb-4 text-sm text-warning">Clipboard events didn't load. <button onClick={() => void clipboard.refetch()} className="text-info">Try again</button></p> : null}

      {!anchor ? (
        <Skeleton className="h-[32rem] rounded-2xl" />
      ) : view === "month" ? (
        <MonthGrid days={shownDays} items={items} today={today} onOpen={openable} onAdd={(d) => setDraft(newDraft(d))} onPickDay={pickDay} month={anchor.slice(0, 7)} columns={columns} />
      ) : (
        <TimeGrid days={shownDays} items={items} today={today} onOpen={openable} onAdd={(d) => setDraft(newDraft(d))} onPickDay={pickDay} />
      )}

      <Dialog open={draft !== null} onOpenChange={(o) => !o && setDraft(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>{draft?.id ? "Edit event" : "New personal event"}</DialogTitle></DialogHeader>
          {draft ? (
            <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save(); }}>
              <div className="space-y-1.5">
                <Label htmlFor="ev-title">Title</Label>
                <Input id="ev-title" value={draft.title} maxLength={200} autoFocus onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
              </div>
              <label className="flex items-center gap-2 text-sm">
                <Switch checked={draft.allDay} onCheckedChange={(allDay) => setDraft({ ...draft, allDay })} /> All day
              </label>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="ev-start">Starts</Label>
                  <Input id="ev-start" type="date" required value={draft.startDate} onChange={(e) => setDraft({ ...draft, startDate: e.target.value, endDate: e.target.value > draft.endDate ? e.target.value : draft.endDate })} />
                  {!draft.allDay ? <Input type="time" required aria-label="Start time" value={draft.startTime} onChange={(e) => setDraft({ ...draft, startTime: e.target.value })} /> : null}
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="ev-end">Ends</Label>
                  <Input id="ev-end" type="date" required value={draft.endDate} min={draft.startDate} onChange={(e) => setDraft({ ...draft, endDate: e.target.value })} />
                  {!draft.allDay ? <Input type="time" required aria-label="End time" value={draft.endTime} onChange={(e) => setDraft({ ...draft, endTime: e.target.value })} /> : null}
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>Category</Label>
                <Select value={draft.category} onValueChange={(v) => { const picked = CATEGORIES.find((c) => c.value === v); if (picked) setDraft({ ...draft, category: picked.value }); }}>
                  <SelectTrigger aria-label="Category"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {CATEGORIES.map((c) => (
                      <SelectItem key={c.value} value={c.value}>
                        <span className="mr-2 inline-block size-2 rounded-full" style={{ backgroundColor: CATEGORY_COLORS[c.value] }} />
                        {c.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ev-notes">Notes</Label>
                <Textarea id="ev-notes" rows={3} maxLength={5000} value={draft.notes} onChange={(e) => setDraft({ ...draft, notes: e.target.value })} />
              </div>
              <DialogFooter className="gap-2 sm:justify-between">
                {draft.id ? (
                  <Button type="button" variant="ghost" className="text-destructive" onClick={() => { remove(eventsStore, draft.id ?? ""); setDraft(null); toast.success("Event deleted."); }}>
                    <Trash2 /> Delete
                  </Button>
                ) : <span />}
                <div className="flex gap-2">
                  <Button type="button" variant="outline" onClick={() => setDraft(null)}>Cancel</Button>
                  <Button type="submit">Save event</Button>
                </div>
              </DialogFooter>
            </form>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
