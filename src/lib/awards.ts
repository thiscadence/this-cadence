// Award scheme sums. The rules are the ones the school publishes for its Student Awards Scheme:
// one nomination for every 30 points in the same category, points carry over between years,
// and awards are reached at set numbers of nominations.
import type { IssuedRecord, NominationRule, PrizeRule, SchemeAward, SchemeCategory } from "./student-display";
import type { ManualItem, Participation } from "./types";

export const POINTS_PER_NOMINATION = 30;

export const AWARD_LEVELS = [
  { name: "Bronze award", nominations: 4 },
  { name: "Silver award", nominations: 8 },
  { name: "Gold award", nominations: 13 },
  { name: "Platinum award", nominations: 18 },
  { name: "School Plaque", nominations: 24 },
  { name: "The School Trophy", nominations: 30 },
  { name: "Nathan McDonnell Award", nominations: 37 },
  { name: "Joseph Coates Award", nominations: 44 },
] as const;

/** The scheme's categories as the school lists them, offered when the student types in points. */
export const AWARD_CATEGORIES = [
  "Academic",
  "Sports",
  "Co-Curricular Teams",
  "Co-Curricular Performing Arts",
  "High Spirit",
  "School & Community Service, Clubs and Societies",
  "Leadership",
  "Presentation Night & Co-Curricular Awards",
];

export interface CategorySummary {
  key: string;
  name: string;
  verified: number;
  manual: number;
  points: number;
  nominations: number;
  /** Points still needed for this category's next nomination. */
  toNext: number;
}

export interface AwardsSummary {
  categories: CategorySummary[];
  verified: number;
  manual: number;
  total: number;
  nominations: number;
  /** Nominations from SBHS points alone. */
  verifiedNominations: number;
  /** Nominations worked out from points alone, before SBHS's own recorded count is considered. */
  calculatedNominations: number;
  reached: (typeof AWARD_LEVELS)[number] | null;
  next: (typeof AWARD_LEVELS)[number] | null;
}

const norm = (name: string) => name.trim().toLowerCase().replace(/\s+/g, " ");
const NO_CATEGORY = "No category";

/** What SBHS records beside the points: its category names by id and its own nomination count. */
export interface AwardsExtra {
  categoryNames?: Record<string, string>;
  /** Nominations SBHS itself records (issued or carried over). Used when higher than the points give. */
  recordedNominations?: number | null;
}

function categoryOf(p: Participation, names: Record<string, string> = {}): { key: string; name: string } {
  // A row that only carries a category id joins the same category as rows that carry its name.
  const name = p.categoryName || (p.category ? names[p.category] : "") || "";
  if (name) return { key: norm(name), name };
  if (p.category) return { key: `#${p.category}`, name: `Category ${p.category}` };
  return { key: "", name: NO_CATEGORY };
}

/** Category names to choose from: the ones SBHS sent for this student, then the school's list. */
export function categoryNames(rows: Participation[]): string[] {
  const seen = new Map<string, string>();
  for (const name of [...rows.map((p) => p.categoryName), ...AWARD_CATEGORIES]) {
    if (name && !seen.has(norm(name))) seen.set(norm(name), name);
  }
  return [...seen.values()];
}

/** Adds up points from every year, per category, and turns them into nominations and levels. */
export function summariseAwards(rows: Participation[], manualEntries: ManualItem[], extra: AwardsExtra = {}): AwardsSummary {
  const map = new Map<string, { name: string; verified: number; manual: number }>();
  const bucket = (key: string, name: string) => {
    let b = map.get(key);
    if (!b) map.set(key, (b = { name, verified: 0, manual: 0 }));
    return b;
  };
  for (const p of rows) {
    const { key, name } = categoryOf(p, extra.categoryNames);
    bucket(key, name).verified += p.points;
  }
  for (const e of manualEntries) {
    const name = (e["category"] ?? "").trim();
    bucket(name ? norm(name) : "", name || NO_CATEGORY).manual += Number(e["points"]) || 0;
  }

  let verifiedNominations = 0;
  const categories = [...map.entries()].map(([key, b]): CategorySummary => {
    const points = b.verified + b.manual;
    // Points without a category can't be matched to a nomination.
    const counts = key !== "";
    const nominations = counts ? Math.floor(points / POINTS_PER_NOMINATION) : 0;
    if (counts) verifiedNominations += Math.floor(b.verified / POINTS_PER_NOMINATION);
    return { key, ...b, points, nominations, toNext: counts ? POINTS_PER_NOMINATION - (points % POINTS_PER_NOMINATION) : 0 };
  }).toSorted((a, b) => b.points - a.points);

  const verified = categories.reduce((sum, c) => sum + c.verified, 0);
  const manual = categories.reduce((sum, c) => sum + c.manual, 0);
  const calculatedNominations = categories.reduce((sum, c) => sum + c.nominations, 0);
  // SBHS's own count never lowers the figure; it only adds nominations the points on record don't show.
  const nominations = Math.max(calculatedNominations, extra.recordedNominations ?? 0);
  return {
    categories, verified, manual, total: verified + manual, nominations, verifiedNominations, calculatedNominations,
    reached: AWARD_LEVELS.filter((l) => l.nominations <= nominations).at(-1) ?? null,
    next: AWARD_LEVELS.find((l) => l.nominations > nominations) ?? null,
  };
}

export interface LevelProgress {
  name: string;
  nominations: number;
  done: boolean;
  /** The date SBHS issued this level's prize (YYYY-MM-DD), "" when issued without a date, null when not issued. */
  received: string | null;
}

interface PrizeRecord { name: string; date: string; nominationsRequired: number | null }

/** Award levels with the prizes SBHS has issued folded in; prizes that match no level are returned apart. */
export function levelProgress(nominations: number, prizes: PrizeRecord[]): { levels: LevelProgress[]; otherPrizes: PrizeRecord[] } {
  const used = new Set<PrizeRecord>();
  const levels = AWARD_LEVELS.map((level): LevelProgress => {
    const prize = prizes.find((p) => p.nominationsRequired === level.nominations || norm(p.name) === norm(level.name));
    if (prize) used.add(prize);
    return { ...level, done: nominations >= level.nominations || !!prize, received: prize ? prize.date : null };
  });
  return { levels, otherPrizes: prizes.filter((p) => !used.has(p)) };
}

// ---- The award scheme as SBHS's Core API records it ----
// Points come from the awards SBHS has issued (award.points), counted per category group (category.group).
// A nomination rule (award-scheme/nomination) says how many points a group (fromGroup) needs (pointsRequired).
// A nomination only counts as held once SBHS has issued it (an issued award whose `nomination` is set):
// points that have reached a rule without an issued nomination are shown as pending, never as a nomination.

export interface CategoryProgress {
  /** "g3" for a category group, "c<id>" for a category without a group, "" for awards without a category. */
  key: string;
  name: string;
  /** Points from issued awards in this group. */
  points: number;
  /** Points needed for this group's next nomination; null when SBHS has no nomination rule for it or every rule is met. */
  required: number | null;
  /** Nominations the points have reached under SBHS's rules. */
  reached: number;
  /** Nominations SBHS has actually issued for this group. */
  issued: number;
  /** Reached but not yet issued. */
  pending: number;
}

export interface PrizeProgress { name: string; nominationsRequired: number; done: boolean; received: string | null }

export interface Scheme {
  /** Issued awards that are not nominations, newest first. */
  awards: IssuedRecord[];
  /** Issued nominations, newest first. */
  nominations: IssuedRecord[];
  nominationYears: { year: string; total: number; groups: { name: string; count: number }[] }[];
  categories: CategoryProgress[];
  totalPoints: number;
  totalNominations: number;
  pendingNominations: number;
  prizes: PrizeProgress[];
  current: PrizeProgress | null;
  next: PrizeProgress | null;
}

export interface SchemeInput {
  issued: IssuedRecord[];
  rules: NominationRule[];
  categories: SchemeCategory[];
  prizes: PrizeRule[];
  issuedPrizes: { name: string; date: string; nominationsRequired: number | null }[];
  /** The nomination count SBHS carried over (rollover-prize nominationCount), when it sends one. */
  rollover: number | null;
}

const keyOf = (c: SchemeCategory | null): string => (!c ? "" : c.group !== null ? `g${c.group}` : c.id ? `c${c.id}` : "");

/** Points a group's next nomination needs, and how many nominations its points have reached, under SBHS's rules for that group. */
export function nominationProgress(points: number, rules: NominationRule[]): { reached: number; required: number | null } {
  const thresholds = [...new Set(rules.map((r) => r.pointsRequired).filter((n): n is number => n !== null && n > 0))].toSorted((a, b) => a - b);
  const only = thresholds[0];
  if (only === undefined) return { reached: 0, required: null };
  // One rule for the group: it repeats (the published scheme gives a nomination for every such block of points).
  if (thresholds.length === 1) { const reached = Math.floor(points / only); return { reached, required: (reached + 1) * only }; }
  // Several rules: each tier has its own threshold.
  return { reached: thresholds.filter((t) => t <= points).length, required: thresholds.find((t) => t > points) ?? null };
}

/** The prize ladder: SBHS's prize list when it has loaded, otherwise the levels the school publishes. */
function ladder(prizes: PrizeRule[]): { name: string; nominationsRequired: number }[] {
  const listed = prizes.flatMap((p) => (p.nominationsRequired !== null ? [{ name: p.name, nominationsRequired: p.nominationsRequired }] : []));
  return listed.length ? listed : AWARD_LEVELS.map((l) => ({ name: l.name, nominationsRequired: l.nominations }));
}

function prizeProgress(total: number, prizes: PrizeRule[], issued: SchemeInput["issuedPrizes"]): Pick<Scheme, "prizes" | "current" | "next"> {
  const list = ladder(prizes).map((p): PrizeProgress => {
    const got = issued.find((i) => norm(i.name) === norm(p.name) || i.nominationsRequired === p.nominationsRequired);
    return { ...p, done: total >= p.nominationsRequired || !!got, received: got ? got.date : null };
  });
  return { prizes: list, current: list.filter((p) => p.done).at(-1) ?? null, next: list.find((p) => !p.done) ?? null };
}

/** Category names for one key: the names SBHS gives the categories in that group. */
function groupNames(categories: SchemeCategory[], issued: IssuedRecord[]): Map<string, string> {
  const names = new Map<string, string[]>();
  const add = (c: SchemeCategory | null, archivedToo: boolean) => {
    const key = keyOf(c);
    if (!c || !key || !c.name || (c.archived && !archivedToo)) return;
    const list = names.get(key) ?? [];
    if (!list.some((n) => norm(n) === norm(c.name))) names.set(key, [...list, c.name]);
  };
  for (const c of categories) add(c, false);
  // A group only seen on the student's own awards (or only archived) still gets its name.
  for (const r of issued) if (!names.has(keyOf(r.award?.category ?? null))) add(r.award?.category ?? null, true);
  for (const c of categories) if (!names.has(keyOf(c))) add(c, true);
  return new Map([...names].map(([k, v]) => [k, v.join(" / ")]));
}

const ruleKey = (r: NominationRule) => (r.fromGroup !== null ? `g${r.fromGroup}` : "");

export function buildScheme(input: SchemeInput): Scheme {
  const nominations = input.issued.filter((r) => r.nomination !== null);
  const awards = input.issued.filter((r) => r.nomination === null);
  const names = groupNames(input.categories, input.issued);
  const nameFor = (key: string, fallback = "") => names.get(key) || fallback || (key ? "Category not named by SBHS" : NO_CATEGORY);

  const points = new Map<string, number>();
  for (const r of awards) {
    const key = keyOf(r.award?.category ?? null);
    points.set(key, (points.get(key) ?? 0) + (r.award?.points ?? 0));
  }
  const keys = new Set<string>([...points.keys(), ...input.rules.map(ruleKey).filter(Boolean)]);
  const categories = [...keys].map((key): CategoryProgress => {
    const rules = key ? input.rules.filter((r) => ruleKey(r) === key) : [];
    const earned = points.get(key) ?? 0;
    const { reached, required } = nominationProgress(earned, rules);
    const issued = key ? nominations.filter((n) => n.nomination && ruleKey(n.nomination) === key).length : 0;
    return { key, name: nameFor(key, rules[0]?.name), points: earned, required, reached, issued, pending: Math.max(0, reached - issued) };
  }).toSorted((a, b) => b.points - a.points || a.name.localeCompare(b.name));

  const years = new Map<string, Map<string, number>>();
  for (const n of nominations) {
    const year = n.date.slice(0, 4) || "Year not given";
    const name = (n.nomination ? names.get(ruleKey(n.nomination)) : "") || n.nomination?.name || n.award?.name || "Nomination";
    const counts = years.get(year) ?? new Map<string, number>();
    years.set(year, counts.set(name, (counts.get(name) ?? 0) + 1));
  }
  // SBHS's carried-over count never lowers the figure; it only adds nominations the issued list doesn't show.
  const totalNominations = Math.max(nominations.length, input.rollover ?? 0);
  return {
    awards, nominations, categories,
    nominationYears: [...years].toSorted((a, b) => b[0].localeCompare(a[0])).map(([year, counts]) => ({
      year, total: [...counts.values()].reduce((s, n) => s + n, 0),
      groups: [...counts].map(([name, count]) => ({ name, count })).toSorted((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
    })),
    totalPoints: categories.reduce((s, c) => s + c.points, 0),
    totalNominations,
    pendingNominations: categories.reduce((s, c) => s + c.pending, 0),
    ...prizeProgress(totalNominations, input.prizes, input.issuedPrizes),
  };
}

/** The demo preview's scheme, from its made-up points: no issued awards or nominations are invented. */
export function schemeFromParticipation(rows: Participation[]): Scheme {
  const summary = summariseAwards(rows, []);
  return {
    awards: [], nominations: [], nominationYears: [],
    categories: summary.categories.map((c) => ({ key: c.key, name: c.name, points: c.points, required: c.key ? (c.nominations + 1) * POINTS_PER_NOMINATION : null, reached: c.nominations, issued: c.nominations, pending: 0 })),
    totalPoints: summary.total, totalNominations: summary.nominations, pendingNominations: 0,
    ...prizeProgress(summary.nominations, [], []),
  };
}

export interface PlannedAward { id: string; awardId: string; name: string; category: string; key: string; points: number }

/** An award from SBHS's list as a plan entry. The plan is hypothetical and never touches the student's record. */
export function planEntry(award: SchemeAward, id: string): PlannedAward {
  return { id, awardId: award.id, name: award.name, category: award.category?.name ?? "", key: keyOf(award.category), points: award.points ?? 0 };
}

/** What the plan would add: each category's points and reached nominations with the planned awards on top of the real ones. */
export function projectPlan(scheme: Scheme, plan: PlannedAward[], rules: NominationRule[]): { key: string; name: string; planned: number; points: number; required: number | null; reached: number; extra: number }[] {
  const planned = new Map<string, number>();
  for (const p of plan) planned.set(p.key, (planned.get(p.key) ?? 0) + p.points);
  const keys = [...new Set([...scheme.categories.map((c) => c.key), ...planned.keys()])];
  return keys.map((key) => {
    const real = scheme.categories.find((c) => c.key === key);
    const add = planned.get(key) ?? 0, points = (real?.points ?? 0) + add;
    const own = rules.filter((r) => r.fromGroup !== null && `g${r.fromGroup}` === key);
    const p = own.length ? nominationProgress(points, own) : { reached: real?.reached ?? 0, required: real?.required ?? null };
    return { key, name: real?.name ?? plan.find((x) => x.key === key)?.category ?? NO_CATEGORY, planned: add, points, required: p.required, reached: p.reached, extra: Math.max(0, p.reached - (real?.reached ?? 0)) };
  });
}
