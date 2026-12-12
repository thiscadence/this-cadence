import { useEffect, useState } from "react";

export const SCHOOL_TZ = "Australia/Sydney";

/** The calendar date and seconds since midnight in Sydney for an instant. */
export function sydneyParts(d: Date): { date: string; seconds: number } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: SCHOOL_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(d);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "00";
  return {
    date: `${get("year")}-${get("month")}-${get("day")}`,
    seconds: Number(get("hour")) * 3600 + Number(get("minute")) * 60 + Number(get("second")),
  };
}

export function hmToSeconds(hm: string): number {
  const [h, m] = hm.split(":");
  return Number(h ?? 0) * 3600 + Number(m ?? 0) * 60;
}

/** "14:10" -> "2:10 pm" */
export function formatTime(hm: string): string {
  const [hs, ms] = hm.split(":");
  const h = Number(hs ?? 0);
  const suffix = h >= 12 ? "pm" : "am";
  return `${h % 12 === 0 ? 12 : h % 12}:${(ms ?? "00").padStart(2, "0")} ${suffix}`;
}

/** 323 -> "5:23", 3723 -> "1:02:03" */
export function formatClock(total: number): string {
  const s = Math.max(0, Math.floor(total));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}

const utc = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00Z`);
const toIso = (d: Date) => d.toISOString().slice(0, 10);

export function addDays(iso: string, n: number): string {
  const d = utc(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return toIso(d);
}

export function addMonths(iso: string, n: number): string {
  const d = utc(`${iso.slice(0, 8)}01`);
  d.setUTCMonth(d.getUTCMonth() + n);
  return toIso(d);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((utc(to).getTime() - utc(from).getTime()) / 86_400_000);
}

/** Monday = 0 ... Sunday = 6 */
export function weekdayIndex(iso: string): number {
  return (utc(iso).getUTCDay() + 6) % 7;
}

export const startOfWeek = (iso: string) => addDays(iso, -weekdayIndex(iso));
export const startOfMonth = (iso: string) => `${iso.slice(0, 8)}01`;

function fmt(iso: string, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat("en-AU", { timeZone: "UTC", ...options }).format(utc(iso));
}

export const weekdayName = (iso: string) => fmt(iso, { weekday: "long" });
export const dayMonth = (iso: string) => fmt(iso, { day: "numeric", month: "long" });
export const shortDate = (iso: string) => fmt(iso, { weekday: "short", day: "numeric", month: "short" });
/** "30 July 2026" */
export const fullDate = (iso: string) => fmt(iso, { day: "numeric", month: "long", year: "numeric" });
export const monthYear = (iso: string) => fmt(iso, { month: "long", year: "numeric" });

export function dueLabel(due: string, today: string): string {
  const diff = daysBetween(today, due);
  if (diff === 0) return "Due today";
  if (diff === 1) return "Due tomorrow";
  if (diff > 1) return `Due in ${diff} days`;
  return diff === -1 ? "1 day overdue" : `${-diff} days overdue`;
}

/** The current time, or null until the page is running in the browser. */
export function useNow(intervalMs = 1000): Date | null {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const id = window.setInterval(() => setNow(new Date()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}

/** Today's date in Sydney, or null before the page is running in the browser. */
export function useToday(): string | null {
  const now = useNow(30_000);
  return now ? sydneyParts(now).date : null;
}

/** Every month ("2026-12") a date range touches, capped so one screen can't ask for years. */
export function monthsBetween(from: string, to: string): string[] {
  const out: string[] = [];
  const end = to.slice(0, 7);
  for (let m = from.slice(0, 7); m <= end && out.length < 18; m = addMonths(`${m}-01`, 1).slice(0, 7)) out.push(m);
  return out;
}

/** "today at 2:52 pm", or "Mon 30 Nov at 2:52 pm" for an earlier day (Sydney time). */
export function syncedLabel(timestamp: number, now: number = Date.now()): string {
  const at = new Date(timestamp);
  const time = new Intl.DateTimeFormat("en-AU", { timeZone: SCHOOL_TZ, hour: "numeric", minute: "2-digit" }).format(at);
  const date = sydneyParts(at).date;
  return date === sydneyParts(new Date(now)).date ? `today at ${time}` : `${shortDate(date)} at ${time}`;
}
