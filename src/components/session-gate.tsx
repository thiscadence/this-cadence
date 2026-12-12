// Decides what a visitor sees: the login page, the import screen, or the app itself.
import { useRouterState } from "@tanstack/react-router";
import { Check, Loader2 } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";

import { AppShell, Logo } from "@/components/app-shell";
import { ErrorState } from "@/components/ui-bits";
import { Button } from "@/components/ui/button";
import { IMPORT_STEPS, useAutoRefresh, useConnection, useInitialImport } from "@/lib/school-data";
import { disconnect, NOT_CONFIGURED, startLogin, useSbhsConfigured } from "@/lib/sbhs/auth";
import { interfaceAttributes } from "@/lib/interface";
import { prefsStore } from "@/lib/store";
import { cn } from "@/lib/utils";

function Frame({ children, busy }: { children?: ReactNode; busy?: boolean }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 py-10" aria-busy={busy ? "true" : undefined}>
      <div className="w-full max-w-md rounded-3xl border bg-surface px-6 py-10 text-center sm:px-10">
        <Logo className="mx-auto size-16" />
        {children}
      </div>
    </main>
  );
}

/** The one way in: sends the student to the official SBHS sign-in page. */
export function LoginButton({ label, className, disabled }: { label: string; className?: string; disabled?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    // Coming back with the browser's Back button restores this page as it was left.
    const reset = () => setBusy(false);
    window.addEventListener("pageshow", reset);
    return () => window.removeEventListener("pageshow", reset);
  }, []);

  return (
    <div className={className}>
      <Button
        size="lg"
        className="h-12 w-full text-base"
        disabled={busy || disabled === true}
        onClick={() => {
          setBusy(true);
          setError("");
          startLogin().catch((e: unknown) => {
            setBusy(false);
            setError(e instanceof Error ? e.message : "Couldn't start the SBHS sign-in. Please try again.");
          });
        }}
      >
        {busy ? <Loader2 className="animate-spin" /> : null}
        {label}
      </Button>
      {error ? <p role="alert" className="mt-3 text-sm text-destructive">{error}</p> : null}
    </div>
  );
}

function LoginScreen({ ended }: { ended: boolean }) {
  const config = useSbhsConfigured();
  return (
    <Frame>
      <h1 className="mt-6 font-display text-5xl leading-none tracking-tight">This Cadence</h1>
      {ended ? (
        <div role="status" className="mt-6 rounded-2xl bg-warning-soft px-4 py-3 text-warning">
          <p className="font-semibold">Session ended</p>
          <p className="mt-1 text-sm">SBHS ended your sign-in, or access was removed. Reconnect to load your school data again.</p>
        </div>
      ) : (
        <p className="mt-4 text-muted-foreground">
          Your timetable, notices, school calendar and award points from Sydney Boys High School, in one place.
        </p>
      )}
      {config !== "missing" ? null : (
        <div role="alert" className="mt-6 rounded-2xl bg-warning-soft px-4 py-3 text-warning">
          <p className="font-medium">{NOT_CONFIGURED}</p>
        </div>
      )}
      <LoginButton label={ended ? "Reconnect SBHS" : "Log in with SBHS"} className="mt-8" disabled={config === "loading" || config === "missing"} />
      <p className="mt-5 text-sm text-muted-foreground">
        You sign in on the official SBHS page. This Cadence never sees your password, only reads your data, and keeps it in this browser.
      </p>
    </Frame>
  );
}

/** The step-by-step loading screen shown from the moment SBHS sends the student back. */
export function ImportProgress({ step }: { step: number }) {
  return (
    <Frame busy>
      <p role="status" className="mt-6 text-xl font-semibold tracking-tight">{IMPORT_STEPS[step] ?? IMPORT_STEPS[0]}</p>
      <div className="mt-5 h-1.5 overflow-hidden rounded-full bg-accent" aria-hidden="true">
        <div className="h-full rounded-full bg-info transition-[width] duration-500" style={{ width: `${((step + 1) / IMPORT_STEPS.length) * 100}%` }} />
      </div>
      <ul className="mx-auto mt-6 w-fit space-y-2 text-left text-sm" aria-hidden="true">
        {IMPORT_STEPS.map((label, i) => (
          <li key={label} className={cn("flex items-center gap-2.5", i > step ? "text-muted-foreground/60" : i < step ? "text-muted-foreground" : "font-medium")}>
            <span className="flex size-4 items-center justify-center">
              {i < step ? <Check className="size-4 text-success" /> : i === step ? <Loader2 className="size-4 animate-spin text-info" /> : <span className="size-1.5 rounded-full bg-current" />}
            </span>
            {label.replace("...", "")}
          </li>
        ))}
      </ul>
    </Frame>
  );
}

export function SessionGate({ children }: { children: ReactNode }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const prefs = prefsStore.use();
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("dark", prefs.theme === "dark");
    for (const [name, value] of Object.entries(interfaceAttributes(prefs))) {
      if (value) root.setAttribute(name, value);
      else root.removeAttribute(name);
    }
  }, [prefs]);

  const connection = useConnection();
  const connected = connection === "connected";
  const initial = useInitialImport(connected ? "sbhs" : null);
  useAutoRefresh(connected && initial.done);
  // The sign-in itself is only known in the browser, so the server sends a neutral page.
  if (!mounted) return <Frame busy />;
  if (pathname === "/auth/callback") return <>{children}</>;
  if (!connected) return <LoginScreen ended={connection === "ended"} />;
  if (initial.error) {
    return (
      <Frame>
        <div className="mt-6">
          <ErrorState error={initial.error} onRetry={initial.retry} />
        </div>
        <Button variant="ghost" size="sm" className="mt-4" onClick={disconnect}>Log out</Button>
      </Frame>
    );
  }
  if (!initial.done) return <ImportProgress step={initial.step} />;
  return <AppShell>{children}</AppShell>;
}
