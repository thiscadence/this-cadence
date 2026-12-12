import { createFileRoute } from "@tanstack/react-router";
import { Award, Circle, CircleCheck, Plus, Search, Sparkles, X } from "lucide-react";
import { useState } from "react";

import { CorePanel, NeedsSignIn, usePager } from "@/components/core-section";
import { EmptyState, ErrorState, PageHeader, Panel, Segmented, SourceBadge } from "@/components/ui-bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { planEntry, projectPlan, type PlannedAward, type Scheme } from "@/lib/awards";
import { useAwardScheme, useSchemeList, type AwardScheme } from "@/lib/core-data";
import { pageHead } from "@/lib/head";
import { awardsStore, uid } from "@/lib/store";
import { fullDate, shortDate } from "@/lib/time";

type Tab = "awards" | "progress" | "plan" | "houses";
const TABS: ReadonlyArray<{ value: Tab; label: string }> = [
  { value: "awards", label: "Awards" },
  { value: "progress", label: "My progress" },
  { value: "plan", label: "Plan" },
  { value: "houses", label: "House standings" },
];

export const Route = createFileRoute("/awards")({
  validateSearch: (s: Record<string, unknown>): { tab?: Tab } => {
    const tab = s["tab"];
    return tab === "progress" || tab === "plan" || tab === "houses" ? { tab } : {};
  },
  head: () => pageHead("Award Scheme", "Your awards and nominations, progress in each category, an award planner and house standings."),
  component: AwardsPage,
});

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const stat = "rounded-xl bg-muted/60 p-3";
const figure = "mt-1 text-2xl font-medium tabular-nums";

function AwardsPage() {
  const { tab = "awards" } = Route.useSearch();
  const navigate = Route.useNavigate();
  const data = useAwardScheme(true);

  return (
    <div>
      <PageHeader title="Award Scheme" subtitle="Your awards, nominations, progress and house standings from SBHS." actions={<SourceBadge kind="verified" />} />
      <div className="mb-4 max-w-full overflow-x-auto">
        <Segmented label="Award Scheme section" value={tab} options={TABS} onChange={(t) => void navigate({ to: "/awards", search: t === "awards" ? {} : { tab: t } })} />
      </div>
      {tab === "houses" ? (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4"><CorePanel title="House standings" endpoint="housePoints" view="housePoints" empty="SBHS returned no house points." /></div>
      ) : data.error && !data.scheme ? (
        <ErrorState error={data.error} onRetry={data.refetch} />
      ) : !data.scheme ? (
        data.loading ? <div className="grid gap-4 lg:grid-cols-2"><Skeleton className="h-64 rounded-2xl" /><Skeleton className="h-64 rounded-2xl" /></div> : <NeedsSignIn />
      ) : tab === "awards" ? (
        <AwardsTab data={data} scheme={data.scheme} />
      ) : tab === "progress" ? (
        <ProgressTab scheme={data.scheme} />
      ) : (
        <PlanTab data={data} scheme={data.scheme} />
      )}
    </div>
  );
}

/** Total and pending nominations, the tier reached and what the next tier needs. Shared by the Awards and Plan sections. */
function StatusPanel({ scheme, title }: { scheme: Scheme; title: string }) {
  const { current, next, totalNominations, pendingNominations } = scheme;
  return (
    <Panel title={title}>
      <p className="text-sm text-muted-foreground">Current tier</p>
      <p className="font-display text-3xl leading-tight tracking-tight">{current ? current.name : "No tier yet"}</p>
      <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
        <div className={stat}>
          <dt className="text-muted-foreground">Total nominations</dt>
          <dd className={figure}>{totalNominations}</dd>
        </div>
        <div className={stat}>
          <dt className="text-muted-foreground">Pending nominations</dt>
          <dd className={figure}>{pendingNominations}</dd>
        </div>
      </dl>
      <p className="mt-3 text-sm text-muted-foreground">
        {next ? <>Next tier: <span className="font-medium text-foreground">{next.name}</span> at {plural(next.nominationsRequired, "nomination")}, {plural(Math.max(0, next.nominationsRequired - totalNominations), "more nomination")} to go.</> : "Every tier has been reached."}
      </p>
      <p className="mt-2 text-xs text-muted-foreground">A pending nomination has enough points under SBHS's rules but hasn't been issued by the school yet, so it isn't counted in the total.</p>
    </Panel>
  );
}

function AwardsTab({ data, scheme }: { data: AwardScheme; scheme: Scheme }) {
  const honours = [
    ...(data.badges ?? []).map((a) => ({ ...a, kind: "Badge" })),
    ...(data.decorations ?? []).map((a) => ({ ...a, kind: "Decoration" })),
  ];
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="grid content-start gap-4">
        <StatusPanel scheme={scheme} title="Current tier" />
        {data.live ? (
          <Panel title="Badges and decorations">
            {data.badges === null || data.decorations === null ? <Skeleton className="h-10 rounded-xl" /> : honours.length ? (
              <ul className="flex flex-wrap gap-2" aria-label="Badges and decorations">
                {honours.map((a, i) => (
                  <li key={i} className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-accent/70 px-3 py-1 text-sm" title={a.date ? `${a.kind}, ${shortDate(a.date)}` : a.kind}>
                    {a.kind === "Badge" ? <Award className="size-3.5 shrink-0 text-info" /> : <Sparkles className="size-3.5 shrink-0 text-info" />}
                    <span className="truncate">{a.name}</span>
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-muted-foreground">None recorded by SBHS yet.</p>}
          </Panel>
        ) : null}
      </div>

      <Panel title="Nominations by year">
        {!data.live ? <NeedsSignIn /> : scheme.nominationYears.length === 0 ? (
          <p className="text-sm text-muted-foreground">SBHS has not issued you a nomination yet.</p>
        ) : (
          <div className="space-y-4">
            {scheme.nominationYears.map((y) => (
              <section key={y.year} aria-label={`Nominations in ${y.year}`}>
                <h3 className="flex items-baseline justify-between gap-3 text-sm font-semibold">{y.year}<span className="font-normal tabular-nums text-muted-foreground">{plural(y.total, "nomination")}</span></h3>
                <ul className="mt-1 divide-y text-sm">
                  {y.groups.map((g) => (
                    <li key={g.name} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 py-1.5"><span className="min-w-0 truncate">{g.name}</span><span className="tabular-nums font-medium">{g.count}</span></li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
        {scheme.pendingNominations > 0 ? <p className="mt-3 rounded-xl bg-muted/60 px-3 py-2 text-sm text-muted-foreground">{plural(scheme.pendingNominations, "nomination")} pending: the points are there, but SBHS hasn't issued {scheme.pendingNominations === 1 ? "it" : "them"} yet.</p> : null}
      </Panel>

      <div className="lg:col-span-2">
        <Panel title="Your issued awards" action={data.live ? <span className="text-xs tabular-nums text-muted-foreground">{plural(scheme.awards.length, "award")}</span> : null}>
          {!data.live ? <NeedsSignIn /> : scheme.awards.length === 0 ? <p className="text-sm text-muted-foreground">SBHS has not issued you an award yet.</p> : <AwardRecord scheme={scheme} />}
        </Panel>
      </div>
    </div>
  );
}

/** Every issued award (nominations are listed apart): date, award name, category and the points SBHS records. Ten a page, or all at once. */
function AwardRecord({ scheme }: { scheme: Scheme }) {
  const [all, setAll] = useState(false);
  const { visible, control } = usePager(scheme.awards, "awards");
  const rows = all ? scheme.awards : visible;
  return (
    <div>
      <div className="overflow-x-auto rounded-xl border">
        <table className="w-full text-left text-sm">
          <thead className="bg-muted/50 text-xs text-muted-foreground">
            <tr><th scope="col" className="px-3 py-2 font-medium">Date</th><th scope="col" className="px-3 py-2 font-medium">Award</th><th scope="col" className="px-3 py-2 font-medium">Category</th><th scope="col" className="px-3 py-2 text-right font-medium">Points</th></tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-t">
                <td className="whitespace-nowrap px-3 py-2 align-top">{r.date ? fullDate(r.date) : "—"}</td>
                <td className="px-3 py-2 align-top font-medium">{r.award?.name || "—"}</td>
                <td className="px-3 py-2 align-top text-muted-foreground">{r.award?.category?.name || "—"}</td>
                <td className="px-3 py-2 text-right align-top tabular-nums">{r.award?.points ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {all ? null : control}
      {scheme.awards.length > visible.length || all ? (
        <Button variant="link" size="sm" className="mt-1 px-0" onClick={() => setAll(!all)}>{all ? "Show ten a page" : `Show all ${scheme.awards.length} awards`}</Button>
      ) : null}
    </div>
  );
}

function CategoryRows({ scheme }: { scheme: Scheme }) {
  if (scheme.categories.length === 0) return <p className="text-sm text-muted-foreground">No categories or points from SBHS yet.</p>;
  return (
    <ol className="divide-y" aria-label="Category progress">
      {scheme.categories.map((c) => (
        <li key={c.key || "none"} className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 gap-y-1.5 py-2.5">
          <span className="min-w-0 font-medium">{c.name}</span>
          <span className="text-sm tabular-nums">{c.required !== null ? <>{c.points} <span className="text-muted-foreground">/ {c.required} points</span></> : <>{c.points} <span className="text-muted-foreground">points</span></>}</span>
          {c.required !== null ? <Progress className="col-span-2 h-1.5" value={Math.min(100, (c.points / c.required) * 100)} aria-label={`${c.name}: ${c.points} of ${c.required} points`} /> : null}
          <span className="col-span-2 text-xs text-muted-foreground">
            {c.required === null && c.reached === 0 ? "SBHS lists no further nomination for this category." : `${plural(c.issued, "nomination")} issued${c.pending ? ` · ${c.pending} pending` : ""}`}
          </span>
        </li>
      ))}
    </ol>
  );
}

function ProgressTab({ scheme }: { scheme: Scheme }) {
  const awards = awardsStore.use();
  const target = Number(awards.target) || 0;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel title="Category progress">
        <p className="mb-1 text-sm text-muted-foreground">Points earned in each category, against the points its next nomination needs.</p>
        <CategoryRows scheme={scheme} />
        <div className="mt-3 border-t pt-3">
          <p className="flex items-baseline gap-2"><span className="text-2xl font-medium tabular-nums">{scheme.totalPoints}</span><span className="text-sm text-muted-foreground">{target > 0 ? `of your ${target} point target` : "points in total"}</span></p>
          {target > 0 ? <Progress className="mt-2 h-1.5" value={Math.min(100, (scheme.totalPoints / target) * 100)} aria-label="Progress to your target" /> : null}
          <label className="mt-3 flex flex-wrap items-center gap-3 text-sm">
            <span className="text-muted-foreground">Your points target</span>
            <Input className="w-28" type="number" min={0} inputMode="numeric" value={awards.target} placeholder="Not set" onChange={(e) => awardsStore.update((a) => ({ ...a, target: e.target.value.slice(0, 6) }))} />
          </label>
        </div>
      </Panel>
      <Panel title="Prizes">
        <p className="mb-1 text-sm text-muted-foreground">Each prize needs a set number of issued nominations. You have {plural(scheme.totalNominations, "nomination")}.</p>
        <ol className="divide-y" aria-label="Prizes">
          {scheme.prizes.map((p) => (
            <li key={p.name} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 py-2.5">
              <span className="flex min-w-0 items-center gap-2 font-medium">
                {p.done ? <CircleCheck className="size-4 shrink-0 text-success" /> : <Circle className="size-4 shrink-0 text-muted-foreground" />}
                <span className="truncate">{p.name}</span>
              </span>
              <span className="text-sm tabular-nums text-muted-foreground">
                {p.received ? `Issued ${shortDate(p.received)}` : p.received === "" ? "Issued" : `${Math.min(scheme.totalNominations, p.nominationsRequired)} / ${p.nominationsRequired} nominations`}
              </span>
              <Progress className="col-span-2 h-1.5" value={p.done ? 100 : Math.min(100, (scheme.totalNominations / p.nominationsRequired) * 100)} aria-label={`Progress to ${p.name}`} />
            </li>
          ))}
        </ol>
      </Panel>
    </div>
  );
}

const toPlan = (items: Record<string, string>[]): PlannedAward[] =>
  items.map((i) => ({ id: i["id"] ?? "", awardId: i["awardId"] ?? "", name: i["name"] ?? "", category: i["category"] ?? "", key: i["key"] ?? "", points: Number(i["points"]) || 0 }));

function PlanTab({ data, scheme }: { data: AwardScheme; scheme: Scheme }) {
  const list = useSchemeList();
  const stored = awardsStore.use();
  const plan = toPlan(stored.plan);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");

  const all = list.awards ?? [];
  const categories = [...new Map(all.flatMap((a) => (a.category?.id && a.category.name ? [[a.category.id, a.category.name] as const] : []))).entries()].toSorted((a, b) => a[1].localeCompare(b[1]));
  const q = query.trim().toLowerCase();
  const matches = all.filter((a) => (category === "all" || a.category?.id === category) && (q === "" || `${a.name} ${a.category?.name ?? ""}`.toLowerCase().includes(q)));
  const add = (index: number) => {
    const award = matches[index];
    if (!award) return;
    const entry = planEntry(award, uid());
    awardsStore.update((a) => ({ ...a, plan: [...a.plan, { ...entry, points: String(entry.points) }] }));
  };
  const projected = projectPlan(scheme, plan, data.rules);
  const planned = plan.reduce((s, p) => s + p.points, 0);
  const extra = projected.reduce((s, p) => s + p.extra, 0);

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel title="Award search">
        <p className="mb-3 text-sm text-muted-foreground">Search the award scheme to plan hypothetical awards. Click an award to add it to your plan.</p>
        {!data.live ? <NeedsSignIn /> : (
          <>
            <div className="mb-3 grid gap-2 sm:grid-cols-[minmax(0,1fr)_14rem]">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input className="pl-9" placeholder="Search awards" aria-label="Search awards" value={query} onChange={(e) => setQuery(e.target.value)} />
              </div>
              <Select value={category} onValueChange={setCategory}>
                <SelectTrigger aria-label="Award category"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All categories</SelectItem>
                  {categories.map(([id, name]) => <SelectItem key={id} value={id}>{name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            {list.error && !list.awards ? <ErrorState error={list.error} onRetry={list.refetch} /> : list.loading ? <Skeleton className="h-48 rounded-xl" /> : (
              <>
                <p className="mb-1 text-xs text-muted-foreground" aria-live="polite">{plural(matches.length, "award")} {q || category !== "all" ? "match" : "in the scheme"}</p>
                {matches.length === 0 ? <EmptyState icon={Search} title="Nothing matches" text="Try a different search or category." /> : <SearchResults key={`${q}|${category}`} awards={matches} onAdd={add} />}
              </>
            )}
          </>
        )}
      </Panel>

      <div className="grid content-start gap-4">
        <Panel title="Your plan" action={plan.length ? <Button variant="ghost" size="sm" onClick={() => awardsStore.update((a) => ({ ...a, plan: [] }))}>Clear plan</Button> : null}>
          {plan.length === 0 ? <p className="text-sm text-muted-foreground">Nothing planned yet. A plan is only a what-if: it never changes your real awards or points.</p> : (
            <>
              <ul className="divide-y" aria-label="Planned awards">
                {plan.map((p) => (
                  <li key={p.id} className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-3 py-2">
                    <span className="min-w-0"><span className="block truncate text-sm font-medium">{p.name}</span><span className="block truncate text-xs text-muted-foreground">{p.category || "No category"}</span></span>
                    <span className="text-sm tabular-nums text-muted-foreground">+{p.points}</span>
                    <Button size="icon" variant="ghost" className="size-8" aria-label={`Remove ${p.name} from your plan`} onClick={() => awardsStore.update((a) => ({ ...a, plan: a.plan.filter((x) => x.id !== p.id) }))}><X /></Button>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-sm text-muted-foreground">Hypothetical: <span className="font-medium text-foreground">+{planned} points</span>{extra ? <>, enough for <span className="font-medium text-foreground">{plural(extra, "more nomination")}</span> if SBHS issues {extra === 1 ? "it" : "them"}</> : null}. Your real record is unchanged.</p>
            </>
          )}
        </Panel>

        <Panel title="Nominations Breakdown">
          {projected.length === 0 ? <p className="text-sm text-muted-foreground">No categories or points from SBHS yet.</p> : (
            <ol className="divide-y" aria-label="Nominations breakdown">
              {projected.map((p) => {
                const real = scheme.categories.find((c) => c.key === p.key);
                return (
                  <li key={p.key || "none"} className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 gap-y-1 py-2.5">
                    <span className="min-w-0 font-medium">{p.name}</span>
                    <span className="text-sm tabular-nums">{real?.issued ?? 0} <span className="text-muted-foreground">earned</span></span>
                    <span className="text-xs tabular-nums text-muted-foreground">
                      {real?.points ?? 0}{real && real.required !== null ? ` / ${real.required}` : ""} points
                      {p.planned ? <span className="font-medium text-info"> · with plan {p.points}{p.required !== null ? ` / ${p.required}` : ""}</span> : null}
                    </span>
                    <span className="text-xs text-muted-foreground">{real?.pending ? `${real.pending} pending` : ""}{p.extra ? `${real?.pending ? " · " : ""}+${p.extra} with plan` : ""}</span>
                    {p.required !== null ? <Progress className="col-span-2 h-1.5" value={Math.min(100, (p.points / p.required) * 100)} aria-label={`${p.name}: ${p.points} of ${p.required} points${p.planned ? " including your plan" : ""}`} /> : null}
                  </li>
                );
              })}
            </ol>
          )}
        </Panel>

        <StatusPanel scheme={scheme} title="Current Status" />
      </div>
    </div>
  );
}

function SearchResults({ awards, onAdd }: { awards: { id: string; name: string; points: number | null; category: { name: string } | null }[]; onAdd: (index: number) => void }) {
  const indexed = awards.map((award, index) => ({ award, index }));
  const { visible, control } = usePager(indexed, "awards");
  return (
    <div>
      <ul className="divide-y" aria-label="Matching awards">
        {visible.map(({ award, index }) => (
          <li key={`${award.id}-${index}`}>
            <button type="button" onClick={() => onAdd(index)} className="grid w-full grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-accent/60" aria-label={`Add ${award.name} to your plan`}>
              <span className="min-w-0"><span className="block truncate text-sm font-medium">{award.name}</span><span className="block truncate text-xs text-muted-foreground">{award.category?.name || "No category"}</span></span>
              <span className="rounded-full bg-accent/70 px-2.5 py-0.5 text-xs font-semibold tabular-nums">{award.points === null ? "Points not given" : plural(award.points, "point")}</span>
              <Plus className="size-4 text-info" />
            </button>
          </li>
        ))}
      </ul>
      {control}
    </div>
  );
}
