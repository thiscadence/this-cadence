// The calendar's month grid and its week/day time grid. Entries arrive already built by buildCalItems.
import { Button } from "@/components/ui/button";
import { layoutDay, type CalItem } from "@/lib/calendar";
import { formatTime, shortDate, sydneyParts, useNow, weekdayIndex } from "@/lib/time";
import { cn } from "@/lib/utils";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const HOUR_PX = 48;
const tint = (color: string) => ({ backgroundColor: `color-mix(in oklab, ${color} 16%, var(--card))`, borderLeftColor: color });

interface Shared {
  days: string[];
  items: CalItem[];
  today: string | null;
  /** The action for an entry that can be opened; none for school entries. */
  onOpen: (item: CalItem) => (() => void) | undefined;
  onAdd: (date: string) => void;
  onPickDay: (date: string) => void;
  /** True where nothing can be added (synced-only calendars): a day's number opens that day instead. */
  readOnly?: boolean;
}

function Entry({ item, onClick, className, stacked = false }: { item: CalItem; onClick: (() => void) | undefined; className?: string; stacked?: boolean }) {
  const cls = cn("block w-full overflow-hidden rounded-md border-l-[3px] px-1.5 py-0.5 text-left text-xs leading-5", !stacked && "truncate", item.done && "line-through opacity-60", className);
  const text = stacked
    ? <><span className="block truncate font-medium">{item.title}</span><span className="block truncate tabular-nums text-muted-foreground">{formatTime(item.time)}{item.end ? ` – ${formatTime(item.end)}` : ""}</span></>
    : <>{item.time ? <span className="tabular-nums text-muted-foreground">{formatTime(item.time)} </span> : null}{item.title}</>;
  const title = `${item.title}${item.time ? `, ${formatTime(item.time)}${item.end ? ` to ${formatTime(item.end)}` : ""}` : ""}`;
  return onClick
    ? <button type="button" onClick={onClick} className={cn(cls, "hover:brightness-95")} style={tint(item.color)} title={title}>{text}</button>
    : <span className={cls} style={tint(item.color)} title={title}>{text}</span>;
}

function DayNumber({ date, today, onClick, label }: { date: string; today: string | null; onClick: () => void; label: string }) {
  return (
    <Button variant="ghost" type="button" onClick={onClick} aria-label={label} className={cn("flex size-7 min-h-9 p-0 sm:min-h-7 items-center justify-center rounded-full text-sm tabular-nums hover:bg-accent", date === today && "bg-primary font-semibold text-primary-foreground hover:bg-primary")}>
      {Number(date.slice(8))}
    </Button>
  );
}

/** Six weeks of day cells; each entry sits in the cell of its date. */
export function MonthGrid({ days, items, today, onOpen, onAdd, onPickDay, month, columns, readOnly = false }: Shared & { month: string; columns: number }) {
  return (
    <div className="panel min-w-0">
      <div role="grid" aria-label="Month" className={cn("grid w-full", columns === 7 ? "grid-cols-7" : "grid-cols-5")}>
        {WEEKDAYS.slice(0, columns).map((w) => (
          <div key={w} role="columnheader" className="border-b bg-muted/40 px-2 py-2 text-center text-xs font-medium text-muted-foreground">{w}</div>
        ))}
        {days.map((d, i) => {
          const list = items.filter((x) => x.date === d);
          const limit = 3;
          return (
            <div key={d} role="gridcell" className={cn("min-w-0 min-h-20 border-b p-0.5 sm:min-h-24 sm:p-1.5 2xl:min-h-32", (i + 1) % columns !== 0 && "border-r", d.slice(0, 7) !== month && "bg-muted/40 text-muted-foreground")}>
              <div className="mb-1 flex justify-end">
                <DayNumber date={d} today={today} onClick={() => (readOnly ? onPickDay(d) : onAdd(d))} label={readOnly ? `Show ${shortDate(d)}` : `Add an event on ${shortDate(d)}`} />
              </div>
              {list.length ? <Button variant="ghost" className="h-auto min-h-7 w-full px-0 py-1 text-xs sm:hidden" onClick={() => onPickDay(d)} aria-label={`Show all ${list.length} entries on ${shortDate(d)}`}>{list.length}</Button> : null}
              <div className="hidden space-y-0.5 sm:block">
                {list.slice(0, limit).map((item) => <Entry key={item.id} item={item} onClick={onOpen(item)} />)}
                {list.length > limit ? (
                  <button type="button" className="px-1.5 text-xs font-medium text-info hover:underline" onClick={() => onPickDay(d)} aria-label={`Show all ${list.length} entries on ${shortDate(d)}`}>
                    +{list.length - limit} more
                  </button>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Week or single-day view: all-day entries on top, timed entries placed down the day at their start time. */
export function TimeGrid({ days, items, today, onOpen, onAdd, onPickDay }: Shared) {
  const now = useNow(60_000);
  const placed = days.map((d) => layoutDay(items.filter((x) => x.date === d)));
  const all = placed.flat();
  const firstHour = Math.min(7, ...all.map((p) => Math.floor(p.start / 60)));
  const lastHour = Math.max(18, ...all.map((p) => Math.ceil(p.end / 60)));
  const hours = Array.from({ length: lastHour - firstHour }, (_, i) => firstHour + i);
  const nowMinutes = now ? sydneyParts(now).seconds / 60 : null;
  const single = days.length === 1;
  const grid = { gridTemplateColumns: `3.25rem repeat(${days.length}, minmax(0, 1fr))` };
  const y = (minutes: number) => (minutes - firstHour * 60) / 60 * HOUR_PX;

  return (
    <>
    <div className="grid gap-3 sm:hidden" aria-label="Calendar agenda">
      {days.map((date) => (
        <section key={date} className="min-w-0 border-b pb-3">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
            <h3 className="font-semibold">{shortDate(date)}</h3>
            <Button variant="ghost" size="sm" onClick={() => onAdd(date)}>Add event</Button>
          </div>
          <ul className="grid gap-2">
            {items.filter((item) => item.date === date).map((item) => (
              <li key={item.id} className="min-w-0 border-l-2 pl-3" style={{ borderLeftColor: item.color }}>
                {onOpen(item) ? <Button variant="ghost" className="h-auto min-h-11 w-full justify-start whitespace-normal px-0 text-left" onClick={onOpen(item)}>{item.title}</Button> : <p className="break-words py-2 text-sm">{item.title}</p>}
                <p className="text-xs text-muted-foreground">{item.time ? `${formatTime(item.time)}${item.end ? ` – ${formatTime(item.end)}` : ""}` : "All day"}</p>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
    <div className="panel hidden min-w-0 overflow-x-auto sm:block">
      <div className={cn(!single && "min-w-[40rem]")}>
        <div className="grid border-b bg-muted/40" style={grid}>
          <div />
          {days.map((d) => (
            <div key={d} className="flex items-center justify-center gap-1.5 border-l px-1 py-1.5">
              <span className="text-xs font-medium text-muted-foreground">{WEEKDAYS[weekdayIndex(d)]}</span>
              <DayNumber date={d} today={today} onClick={() => (single ? onAdd(d) : onPickDay(d))} label={single ? `Add an event on ${shortDate(d)}` : `Open ${shortDate(d)}`} />
            </div>
          ))}
        </div>
        <div className="grid border-b" style={grid}>
          <div className="px-1 py-1.5 text-right text-[0.7rem] text-muted-foreground">All day</div>
          {days.map((d) => (
            <div key={d} className="min-h-8 space-y-0.5 border-l p-1">
              {items.filter((x) => x.date === d && !x.time).map((item) => <Entry key={item.id} item={item} onClick={onOpen(item)} />)}
            </div>
          ))}
        </div>
        <div className="grid" style={grid}>
          <div className="relative" style={{ height: hours.length * HOUR_PX }}>
            {hours.map((h, i) => (
              <span key={h} className="absolute right-1.5 text-[0.7rem] tabular-nums text-muted-foreground" style={{ top: i * HOUR_PX + 2 }}>{formatTime(`${h}:00`).replace(":00", "")}</span>
            ))}
          </div>
          {days.map((d, di) => (
            <div key={d} className="relative border-l" style={{ height: hours.length * HOUR_PX }} aria-label={shortDate(d)} role="group">
              {hours.map((h, i) => <div key={h} className={cn("absolute inset-x-0", i > 0 && "border-t border-dashed")} style={{ top: i * HOUR_PX }} />)}
              {d === today && nowMinutes !== null && nowMinutes >= firstHour * 60 && nowMinutes <= lastHour * 60 ? (
                <div className="absolute inset-x-0 z-10 border-t-2 border-info" style={{ top: y(nowMinutes) }} aria-hidden />
              ) : null}
              {(placed[di] ?? []).map((p) => (
                <div
                  key={p.item.id}
                  className="absolute p-px"
                  style={{ top: y(p.start), height: Math.max(22, y(p.end) - y(p.start)), left: `${p.lane / p.lanes * 100}%`, width: `${100 / p.lanes}%` }}
                >
                  <Entry item={p.item} onClick={onOpen(p.item)} className="h-full" stacked />
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
    </>
  );
}
