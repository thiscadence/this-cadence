import { Link, useRouterState } from "@tanstack/react-router";
import {
  Bell, BookOpen, CalendarDays, Clipboard, ClipboardCheck, ExternalLink, Globe, Home, Link2, Mail, Medal, Menu, Moon, Newspaper,
  RefreshCw, Settings, Sun, User, UserCheck, type LucideIcon,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { groupHomework } from "@/lib/homework";
import { useNotices, useProfile, useRefresh } from "@/lib/school-data";
import { homeworkStore, prefsStore, readNoticesStore } from "@/lib/store";
import { dueLabel, useToday } from "@/lib/time";
import { CANVAS_HOME } from "@/lib/canvas";
import { cn } from "@/lib/utils";

const MAIN = [
  { to: "/", label: "My day", icon: Home },
  { to: "/calendar", label: "Calendar", icon: CalendarDays },
  { to: "/homework", label: "Homework", icon: BookOpen },
  { to: "/notices", label: "Notices", icon: Newspaper },
] as const;

const SCHOOL = [
  { to: "/assessments", label: "Assessments", icon: ClipboardCheck },
  { to: "/awards", label: "Awards", icon: Medal },
  { to: "/clipboard", label: "Clipboard", icon: Clipboard },
  { to: "/attendance", label: "Attendance", icon: UserCheck },
  { to: "/profile", label: "Profile", icon: User },
  { to: "/links", label: "School Links", icon: Link2 },
] as const;

const EXTERNAL: Array<{ href: string; label: string; icon: LucideIcon }> = [
  { href: "https://student.sbhs.net.au/", label: "Student Portal", icon: Globe },
  { href: CANVAS_HOME, label: "Canvas", icon: ExternalLink },
  { href: "https://mail.google.com/", label: "Gmail", icon: Mail },
];

const TITLES: Record<string, string> = {
  "/attendance": "Attendance",
  "/assessments": "Assessments",
  "/profile": "Profile",
  "/api-status": "SBHS connection check",
  "/": "My day", "/calendar": "Calendar", "/homework": "Homework", "/notices": "Notices", "/awards": "Awards",
  "/clipboard": "Clipboard", "/links": "School Links", "/settings": "Settings", "/auth/callback": "Connecting",
};

const itemClass = "flex items-center gap-3 rounded-xl min-h-11 px-3 py-2 text-sm font-medium 2xl:py-2.5 2xl:text-[0.95rem] text-muted-foreground transition-colors hover:bg-accent/60 hover:text-foreground";
const activeClass = "bg-highlight/35 text-foreground hover:bg-highlight/35";

export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={cn("size-9 shrink-0", className)} aria-hidden="true">
      <path d="M6 27c6.5-9 13-9 19.5 0s13 9 19.5 0 6.5-5 13-3" fill="none" className="stroke-info/70" strokeWidth="5" strokeLinecap="round" />
      <path d="M6 41c6.5-9 13-9 19.5 0s13 9 19.5 0 6.5-5 13-3" fill="none" className="stroke-highlight" strokeWidth="5" strokeLinecap="round" />
    </svg>
  );
}

function SidebarBody({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const profile = useProfile();
  const prefs = prefsStore.use();
  const given = prefs.displayName || profile.data?.givenName || "";
  const full = prefs.displayName || [profile.data?.givenName, profile.data?.surname].filter(Boolean).join(" ");
  const initials = (given.charAt(0) + (prefs.displayName ? "" : (profile.data?.surname.charAt(0) ?? ""))).toUpperCase();

  const group = (items: typeof MAIN | typeof SCHOOL) =>
    items.map((item) => (
      <Link key={item.to} to={item.to} {...(onNavigate ? { onClick: onNavigate } : {})} className={cn(itemClass, pathname === item.to && activeClass)}>
        <item.icon className="size-[1.125rem] shrink-0" strokeWidth={1.75} />
        <span className="truncate">{item.label}</span>
      </Link>
    ));

  return (
    <div className="flex h-full flex-col px-3 py-4">
      <Link to="/" {...(onNavigate ? { onClick: onNavigate } : {})} className="mb-4 flex items-center gap-3 px-3 2xl:mb-6">
        <Logo className="size-8" />
        <span className="text-lg font-semibold tracking-tight">This Cadence</span>
      </Link>
      <nav aria-label="Main" className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto 2xl:gap-1">
        {group(MAIN)}
        <hr className="my-2 2xl:my-3" />
        {group(SCHOOL)}
        {EXTERNAL.map((item) => (
          <a key={item.href} href={item.href} target="_blank" rel="noreferrer" className={itemClass}>
            <item.icon className="size-[1.125rem] shrink-0" strokeWidth={1.75} />
            <span className="truncate">{item.label}</span>
          </a>
        ))}
        <hr className="my-2 2xl:my-3" />
        <Link to="/settings" {...(onNavigate ? { onClick: onNavigate } : {})} className={cn(itemClass, pathname === "/settings" && activeClass)}>
          <Settings className="size-[1.125rem] shrink-0" strokeWidth={1.75} />
          Settings
        </Link>
      </nav>
      <div className="mt-3 flex items-center gap-3 px-3">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-highlight/40 text-sm font-medium">
          {initials || "S"}
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{full || "Student"}</p>
          <p className="truncate text-xs text-muted-foreground">
            {profile.data?.yearGroup ? `Year ${profile.data.yearGroup}` : "SBHS student"}
          </p>
        </div>
      </div>
    </div>
  );
}

function Notifications() {
  const today = useToday();
  const prefs = prefsStore.use();
  const homework = homeworkStore.use();
  const read = readNoticesStore.use();
  const notices = useNotices(today);
  const groups = today ? groupHomework(homework, today) : null;
  const due = prefs.notifications.homework && groups && today
    ? [...groups.overdue, ...groups.upcoming.filter((h) => h.dueDate === today)]
    : [];
  const unread = prefs.notifications.notices ? (notices.data?.notices.filter((n) => !read.includes(n.id)).length ?? 0) : 0;
  const total = due.length + unread;

  return (
    <Popover>
      <PopoverTrigger className="relative rounded-lg p-2 text-muted-foreground hover:bg-accent/60 hover:text-foreground" aria-label={`Notifications${total ? `, ${total} new` : ""}`}>
        <Bell className="size-5" strokeWidth={1.75} />
        {total > 0 ? <span className="absolute right-1.5 top-1.5 size-2 rounded-full bg-destructive" /> : null}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 max-w-[calc(100vw-2rem)]">
        <p className="mb-2 font-semibold">Notifications</p>
        {total === 0 ? <p className="text-sm text-muted-foreground">You're all caught up.</p> : null}
        <ul className="space-y-2 text-sm">
          {due.slice(0, 5).map((h) => (
            <li key={h.id}>
              <Link to="/homework" className="block rounded-lg p-2 hover:bg-accent/60">
                <span className="font-medium">{h.title}</span>
                <span className="block text-muted-foreground">{today ? dueLabel(h.dueDate, today) : ""}</span>
              </Link>
            </li>
          ))}
          {unread > 0 ? (
            <li>
              <Link to="/notices" className="block rounded-lg p-2 hover:bg-accent/60">
                <span className="font-medium">{unread} unread {unread === 1 ? "notice" : "notices"}</span>
                <span className="block text-muted-foreground">Open Notices to read them</span>
              </Link>
            </li>
          ) : null}
        </ul>
      </PopoverContent>
    </Popover>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [open, setOpen] = useState(false);
  const prefs = prefsStore.use();
  const today = useToday();
  const sync = useRefresh();
  const refresh = () => {
    sync.refresh().then(
      (fresh) => (fresh ? toast.success("School data refreshed.") : toast.error("Couldn't refresh your school data. Try again in a moment.")),
      () => toast.error("Couldn't refresh your school data. Try again in a moment."),
    );
  };

  return (
    <>
    <div className="app-frame flex min-h-screen bg-background">
      <aside className="frame-nav sticky top-0 hidden h-screen w-52 shrink-0 lg:block xl:w-56 2xl:w-64">
        <SidebarBody />
      </aside>
      <div className="flex min-w-0 flex-1 flex-col bg-surface lg:my-2 lg:mr-2 lg:rounded-3xl lg:border 2xl:my-3 2xl:mr-3">
        <header className="sticky top-0 z-20 grid h-16 grid-cols-[auto_minmax(0,1fr)_auto_auto_auto_auto] lg:grid-cols-[minmax(0,1fr)_auto_auto_auto_auto] items-center gap-1 border-b bg-surface/90 px-2 backdrop-blur-sm sm:px-6 lg:rounded-t-3xl xl:px-8">
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger className="rounded-lg p-2 hover:bg-accent/60 lg:hidden" aria-label="Open menu">
              <Menu className="size-5" />
            </SheetTrigger>
            <SheetContent side="left" className="frame-nav w-72 max-w-[90vw] bg-background p-0">
              <SheetTitle className="sr-only">Menu</SheetTitle>
              <SidebarBody onNavigate={() => setOpen(false)} />
            </SheetContent>
          </Sheet>
          <p className="min-w-0 flex-1 truncate text-base font-medium tracking-tight">{TITLES[pathname] ?? "This Cadence"}</p>
          <Link to="/settings" className="mr-1 flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
            <span className="size-2 rounded-full bg-success" />
            <span className="hidden sm:inline">Synced</span>
          </Link>
          <button
            type="button"
            className="rounded-lg p-2 text-muted-foreground hover:bg-accent/60 hover:text-foreground disabled:opacity-60"
            aria-label="Refresh school data"
            disabled={sync.busy}
            onClick={refresh}
          >
            <RefreshCw className={cn("size-5", sync.busy && "animate-spin")} strokeWidth={1.75} />
          </button>
          <Notifications />
          <button
            type="button"
            className="rounded-lg p-2 text-muted-foreground hover:bg-accent/60 hover:text-foreground"
            aria-label={prefs.theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            onClick={() => prefsStore.update((p) => ({ ...p, theme: p.theme === "dark" ? "light" : "dark" }))}
          >
            {prefs.theme === "dark" ? <Sun className="size-5" strokeWidth={1.75} /> : <Moon className="size-5" strokeWidth={1.75} />}
          </button>
        </header>
        <main className="mx-auto min-w-0 w-full max-w-7xl flex-1 px-4 py-5 sm:px-6 xl:px-8 2xl:py-8">{children}</main>
        <footer className="mx-auto w-full max-w-7xl px-4 pb-5 text-xs text-muted-foreground sm:px-6 xl:px-8">
          © This Cadence{today ? ` ${today.slice(0, 4)}` : ""}
        </footer>
      </div>
    </div>
    </>
  );
}
