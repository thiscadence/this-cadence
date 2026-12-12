# src/components rules

- Long SBHS lists page through `usePager` in `core-section.tsx` (`PAGE_SIZE` per page, used by `RecordTable` and `AwardList`); calendar grids live in `src/components/calendar-views.tsx` with overlap placement from `layoutDay` in `src/lib/calendar.ts`, and `SessionsCalendar` reuses them read-only. Why: one paging behaviour; tested placement.
- The owner's sectioned endpoint list is `ENDPOINT_SECTIONS` in `src/lib/sbhs/endpoint-list.ts`, kept verbatim and mapped by address to `CORE_ENDPOINTS`; `/api-status` renders it and reports field kinds via `fieldShapes` (never values). Why: repeats and wording must survive, with one request definition per address.
- Clipboard attendance percentages and calendar colours come only from `src/lib/clipboard-attendance.ts` (attended ÷ all marked sessions, grouped by activity). Why: one tested rule for both views.

- Record tables stack labelled rows on phones; calendars use compact month cells or a phone agenda, and navigation uses the existing sheet below laptop width. Why: keep all fields and actions readable without shrinking desktop layouts.
