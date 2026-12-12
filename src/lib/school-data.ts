// School data for the screens, live from SBHS once the student has logged in
// Responses stay in this browser's memory and are never sent to or kept on a server.
import { useQueries, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";

import { dayOffReason, termEvents } from "./calendar";
import {
  adaptBells, adaptCycle, adaptDayTimetable, adaptDays, adaptEvents, adaptNotices, adaptParticipation, adaptProfile,
  adaptTerms,
} from "./sbhs/adapters";
import { lastSyncStore, sessionEndedStore, tokensStore } from "./sbhs/auth";
import { sbhsGet } from "./sbhs/client";
import { addDays, addMonths, monthsBetween, shortDate, sydneyParts } from "./time";
import { buildRows } from "./timetable";
import type { NoticeList, SchoolEvent } from "./types";

const HOUR = 3_600_000;
const common = { retry: false, refetchOnWindowFocus: false } as const;

/** One definition per SBHS endpoint, shared by the screens and the import after login. */
const queries = {
  /** Term dates and non-teaching days for the current year. */
  terms: () => ({
    queryKey: ["sbhs", "terms"] as const,
    staleTime: 12 * HOUR,
    queryFn: async () => adaptTerms(await sbhsGet("calendar/terms.json")),
  }),
  days: (date: string) => ({
    queryKey: ["sbhs", "days", date] as const,
    staleTime: HOUR,
    queryFn: async () => adaptDays(await sbhsGet("calendar/days.json", { from: date, to: date })),
  }),
  bells: (date: string) => ({
    queryKey: ["sbhs", "bells", date] as const,
    staleTime: HOUR,
    queryFn: async () => adaptBells(await sbhsGet("timetable/bells.json", { date })),
  }),
  lessons: (date: string) => ({
    queryKey: ["sbhs", "lessons", date] as const,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const day = adaptDayTimetable(await sbhsGet("timetable/daytimetable.json", { date }, true));
      // SBHS can answer with a different day than the one asked for; never show it under the wrong date.
      if (day.date && day.date !== date) {
        throw new Error(`SBHS sent the timetable for ${shortDate(day.date)} instead of ${shortDate(date)}.`);
      }
      return day.lessons;
    },
  }),
  cycle: () => ({
    queryKey: ["sbhs", "cycle"] as const,
    staleTime: HOUR,
    queryFn: async () => adaptCycle(await sbhsGet("timetable/timetable.json", {}, true)),
  }),
  /** `date` asks for a particular day; null lets SBHS pick the current one. */
  notices: (today: string, date: string | null) => ({
    queryKey: ["sbhs", "notices", "daily", date ?? today] as const,
    staleTime: 10 * 60_000,
    queryFn: async (): Promise<NoticeList> => adaptNotices(await sbhsGet("dailynews/list.json", date ? { date } : {}, true)),
  }),
  /** School diary events for one month ("2026-12"), so every screen shares the same requests. */
  events: (month: string) => ({
    queryKey: ["sbhs", "events", month] as const,
    staleTime: 10 * 60_000,
    queryFn: async (): Promise<SchoolEvent[]> => {
      const start = `${month}-01`;
      return adaptEvents(await sbhsGet("diarycalendar/events.json", { from: start, to: addDays(addMonths(start, 1), -1) }, true));
    },
  }),
  profile: () => ({
    queryKey: ["sbhs", "profile"] as const,
    staleTime: HOUR,
    queryFn: async () => adaptProfile(await sbhsGet("details/userinfo.json", {}, true)),
  }),
  participation: () => ({
    queryKey: ["sbhs", "participation"] as const,
    staleTime: HOUR,
    queryFn: async () => adaptParticipation(await sbhsGet("details/participation.json", {}, true)),
  }),
};

function useMounted(): boolean {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return mounted;
}

/**
 * A query whose result only appears after this component has mounted, and that only
 * runs while an SBHS account is connected and only uses real SBHS responses.
 */
function useClientQuery<T>(options: { queryKey: readonly unknown[]; queryFn: () => Promise<T>; enabled?: boolean; staleTime: number }) {
  const mounted = useMounted();
  const connected = useConnected();
  const query = useQuery({ ...common, ...options, enabled: connected && (options.enabled ?? true) });
  return {
    data: mounted ? query.data : undefined,
    error: mounted ? query.error : null,
    isPending: !mounted || query.isPending,
    dataUpdatedAt: query.dataUpdatedAt,
    refetch: query.refetch,
  };
}

export function useConnected(): boolean {
  return tokensStore.use() !== null;
}

/** The connection state is based only on the student's SBHS session. */
export type ConnectionState = "connected" | "ended" | "disconnected";

export function useConnection(): ConnectionState {
  const connected = useConnected();
  const ended = sessionEndedStore.use();
  return connected ? "connected" : ended ? "ended" : "disconnected";
}

export function useTerms() {
  return useClientQuery(queries.terms());
}

/** Bell times, calendar day and lessons for one date. */
export function useDay(date: string | null) {
  const days = useClientQuery({ ...queries.days(date ?? ""), enabled: date !== null });
  const info = (date !== null ? days.data?.[date] : undefined) ?? null;
  // SBHS lists weekends and holidays too, with day number 0.
  const schoolDay = info !== null && info.dayNumber > 0;
  const terms = useTerms();
  const bells = useClientQuery({ ...queries.bells(date ?? ""), enabled: schoolDay });
  const lessons = useClientQuery({ ...queries.lessons(date ?? ""), enabled: schoolDay });

  const rows = useMemo(
    () => (bells.data && lessons.data ? buildRows(bells.data, lessons.data) : []),
    [bells.data, lessons.data],
  );
  const error = days.error ?? bells.error ?? lessons.error;

  return {
    info,
    rows,
    error,
    /** Why there's no school, when SBHS lists no school day for this date. */
    offReason: date !== null && !schoolDay && !days.isPending && !days.error ? dayOffReason(date, terms.data, info?.dayName) : "",
    loading: date === null || (!error && (days.isPending || (schoolDay && (bells.isPending || lessons.isPending)))),
    retry: () => {
      void days.refetch();
      void bells.refetch();
      void lessons.refetch();
    },
  };
}

export function useCycle(enabled: boolean) {
  return useClientQuery({ ...queries.cycle(), enabled });
}

/**
 * Daily notices. `date` asks for a particular day; without it SBHS picks the current one.
 * The date SBHS actually answered for is in the result's `date`.
 */
export function useNotices(today: string | null, options: { date?: string | null } = {}) {
  const date = options.date && options.date !== today ? options.date : null;
  return useClientQuery({ ...queries.notices(today ?? "", date), enabled: today !== null });
}

/** School diary events plus term dates for a range. Loads whichever months the range touches. */
export function useSchoolEvents(from: string | null, to: string | null) {
  const mounted = useMounted();
  const connected = useConnected();
  const terms = useTerms();
  const months = useMemo(() => (from && to ? monthsBetween(from, to) : []), [from, to]);
  const results = useQueries({ queries: months.map((month) => ({ ...common, ...queries.events(month), enabled: connected })) });

  let data: SchoolEvent[] | undefined;
  if (mounted && from && to && results.every((r) => r.data !== undefined)) {
    const seen = new Set<string>();
    const school = results.flatMap((r) => r.data ?? []).filter((e) => {
      const key = `${e.id}|${e.date}`;
      if (e.date < from || e.date > to || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    // Term dates and non-teaching days are public school information, added to the same list.
    data = terms.data ? [...termEvents(terms.data, from, to), ...school] : school;
  }
  return {
    data,
    error: mounted ? (results.find((r) => r.error)?.error ?? null) : null,
    isPending: data === undefined,
    refetch: () => Promise.all(results.map((r) => r.refetch())),
  };
}

export function useProfile() {
  return useClientQuery(queries.profile());
}

/** Participation records from the signed-in student's account. */
export function useParticipation() {
  return useClientQuery(queries.participation());
}

// ---- Import after login, and refreshing ----

export const IMPORT_STEPS = [
  "Connecting to SBHS...",
  "Importing your timetable...",
  "Loading school calendar...",
  "Loading notices...",
  "Preparing your dashboard...",
] as const;

function markSynced(client: QueryClient): boolean {
  const latest = Math.max(0, ...client.getQueryCache().getAll().map((q) => q.state.dataUpdatedAt));
  if (latest <= (lastSyncStore.get() ?? 0)) return false;
  lastSyncStore.set(latest);
  return true;
}

/**
 * Loads everything the dashboard needs, once per sign-in or app open. Only the profile is
 * required: any other part that fails shows its own error on the screen that uses it.
 */
export async function importSchoolData(client: QueryClient, onStep: (step: number) => void): Promise<void> {
  const today = sydneyParts(new Date()).date;
  onStep(0);
  await client.fetchQuery(queries.profile());
  onStep(1);
  const days = await client.fetchQuery(queries.days(today)).catch(() => null);
  const schoolDay = (days?.[today]?.dayNumber ?? 0) > 0;
  await Promise.all([
    client.prefetchQuery(queries.cycle()),
    ...(schoolDay ? [client.prefetchQuery(queries.bells(today)), client.prefetchQuery(queries.lessons(today))] : []),
  ]);
  onStep(2);
  await Promise.all([
    client.prefetchQuery(queries.terms()),
    ...monthsBetween(today, addDays(today, 14)).map((month) => client.prefetchQuery(queries.events(month))),
  ]);
  onStep(3);
  await client.prefetchQuery(queries.notices(today, null));
  onStep(4);
  markSynced(client);
}

/**
 * Runs the import when an SBHS account connects, clearing the previous session's in-memory data.
 */
export function useInitialImport(mode: "sbhs" | null) {
  const client = useQueryClient();
  const [state, setState] = useState<{ step: number; done: boolean; error: Error | null }>({ step: 0, done: false, error: null });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    setState({ step: 0, done: false, error: null });
    client.clear();
    if (mode === null) return;
    let cancelled = false;
    importSchoolData(client, (step) => {
      if (!cancelled) setState((s) => ({ ...s, step }));
    }).then(
      () => {
        if (!cancelled) setState((s) => ({ ...s, done: true }));
      },
      (e: unknown) => {
        if (!cancelled) setState((s) => ({ ...s, error: e instanceof Error ? e : new Error("Your school data didn't load.") }));
      },
    );
    return () => {
      cancelled = true;
    };
  }, [mode, attempt, client]);

  return { ...state, retry: () => setAttempt((a) => a + 1) };
}

let refreshing: Promise<boolean> | null = null;

/** Reloads what's on screen now and marks the rest to reload when next opened. True when new data arrived. */
export function refreshSchoolData(client: QueryClient): Promise<boolean> {
  refreshing ??= client
    .invalidateQueries()
    .then(() => markSynced(client))
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

/** How old the last sync may be before coming back to the app reloads it. */
export const STALE_AFTER = 30 * 60_000;

export function useRefresh() {
  const client = useQueryClient();
  const [busy, setBusy] = useState(false);
  const refresh = async (): Promise<boolean> => {
    setBusy(true);
    try {
      return await refreshSchoolData(client);
    } finally {
      setBusy(false);
    }
  };
  return { busy, refresh };
}

/** Refreshes on its own when the student comes back to the app after a long while. */
export function useAutoRefresh(active: boolean) {
  const client = useQueryClient();
  useEffect(() => {
    if (!active) return;
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      if (Date.now() - (lastSyncStore.get() ?? 0) > STALE_AFTER) void refreshSchoolData(client);
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [active, client]);
}
