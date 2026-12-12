import { AlertTriangle, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="mb-5 grid min-w-0 gap-3 sm:flex sm:flex-wrap sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="font-display text-[1.7rem] leading-tight tracking-tight sm:text-[2rem] 2xl:text-[2.5rem]">{title}</h1>
        {subtitle ? <p className="mt-2 text-sm text-muted-foreground">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function Panel({ title, icon: Icon, action, children, className }: { title?: string; icon?: LucideIcon; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn("panel min-w-0 p-4 2xl:p-5", className)}>
      {title ? (
        <div className="mb-2.5 grid min-w-0 gap-2 sm:flex sm:items-center sm:justify-between sm:gap-3">
          <h2 className="flex min-w-0 items-center gap-2.5 text-[0.95rem] font-semibold">
            {Icon ? <Icon className="size-5 shrink-0 text-muted-foreground" strokeWidth={1.5} /> : null}
            <span className="min-w-0 break-words">{title}</span>
          </h2>
          {action}
        </div>
      ) : null}
      {children}
    </section>
  );
}

export function EmptyState({ icon: Icon, title, text, action }: { icon: LucideIcon; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed px-6 py-10 text-center">
      <Icon className="size-7 text-muted-foreground" strokeWidth={1.5} />
      <p className="mt-3 font-medium">{title}</p>
      {text ? <p className="mt-1 max-w-sm text-sm text-muted-foreground">{text}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center rounded-2xl border border-destructive/30 bg-destructive/5 px-6 py-8 text-center">
      <AlertTriangle className="size-6 text-destructive" strokeWidth={1.5} />
      <p className="mt-3 font-medium">This didn't load</p>
      <p className="mt-1 max-w-md text-sm text-muted-foreground">
        {error instanceof Error ? error.message : "Something went wrong. Please try again."}
      </p>
      {onRetry ? (
        <Button variant="outline" size="sm" className="mt-4" onClick={onRetry}>
          Try again
        </Button>
      ) : null}
    </div>
  );
}

const BADGES = {
  verified: ["From SBHS", "bg-success-soft text-success"],
  manual: ["Entered by you", "bg-secondary text-muted-foreground"],
} as const;

/** Says where a piece of information comes from: the school, or the student. */
export function SourceBadge({ kind, className }: { kind: keyof typeof BADGES; className?: string }) {
  const [label, tone] = BADGES[kind];
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium", tone, className)}>
      <span className="size-1.5 rounded-full bg-current" />
      {label}
    </span>
  );
}

export function Segmented<T extends string>({ value, options, onChange, label }: {
  value: T;
  options: ReadonlyArray<{ value: T; label: string }>;
  onChange: (value: T) => void;
  label: string;
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex max-w-full flex-wrap gap-1 rounded-lg bg-accent/70 p-1">
      {options.map((o) => (
        <Button
          variant="ghost"
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={cn(
            "h-auto min-h-11 whitespace-normal rounded-md px-3 py-2 text-sm font-medium transition-colors",
            o.value === value ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground",
          )}
        >
          {o.label}
        </Button>
      ))}
    </div>
  );
}
