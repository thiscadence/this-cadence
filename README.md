# This Cadence

This Cadence is an independent, open-source student dashboard and school organiser for Sydney Boys High School (SBHS). Students sign in with their existing SBHS Student Portal account and see their day at a glance: timetable, calendar, notices, awards, attendance and their own homework.

Live site: <https://thiscadence.pages.dev/>

This Cadence is not an official SBHS product and is not affiliated with, or endorsed by, the school.

## Features

- **My day** – today's timetable with room changes and substitute teachers, plus the day's Clipboard events and assessments
- **Calendar** – school diary events, Clipboard sessions, personal events and homework deadlines in month, week and day views
- **Homework** – a personal task list by subject, due date and priority
- **Assessments** – class assessments and examinations from SBHS
- **Notices** – searchable daily notices with read tracking and year filtering
- **Award Scheme** – awards and nominations from SBHS, progress in each category and an award planner
- **Clipboard** – sessions calendar and attendance
- **Attendance** – absences and scan-ins from SBHS
- **School Links** – shortcuts to the Student Portal, Canvas, Gmail and Clipboard, your own links, and Canvas course links shared between classmates
- **Profile** and **Settings** – SBHS connection, appearance and accessibility, privacy controls, and backup of personal data
- **Connection check** (`/api-status`) – tests each SBHS endpoint with your own sign-in, without reporting any values

## Privacy

- School data is requested by the student's own browser, directly from SBHS. It is never stored, logged or cached on a server.
- The only server code that contacts SBHS is a stateless pass-through for the OAuth token exchange (`src/lib/sbhs/token.functions.ts`), which also verifies the ID token.
- Data a student creates (homework, personal events, links, settings) stays in that browser's local storage.
- The one shared store holds Canvas course links confirmed by classmates: a class code, a Canvas course number and a scrambled student marker used only to count each student once. It holds no names, student numbers or SBHS data, and a student can remove everything they shared from Settings.
- This Cadence never asks for an SBHS password; sign-in happens on the official SBHS page.
- There is no demo mode: without a sign-in, no school data is shown.

## Technology stack

- [TanStack Start](https://tanstack.com/start) (React 19, TanStack Router, TanStack Query) with server-side rendering
- TypeScript (strict), Vite, Tailwind CSS v4, Radix UI primitives
- Zod for validating stored and imported data
- A hosted Postgres database, reached through `@supabase/supabase-js`, for the shared Canvas links only (schema in `drizzle/migrations`)
- Vitest and Testing Library for tests, Oxlint for linting, Prettier for formatting
- Cloudflare Pages (Pages Functions) for hosting

## Getting started

Requires [Bun](https://bun.sh).

```sh
git clone <repository-url>
cd thiscadence
bun install
bun run dev
```

The login page works straight away, but SBHS only returns students to the registered address (`https://thiscadence.pages.dev/auth/callback`), so a full sign-in cannot be completed from a local or preview address.

### Scripts

| Command | Purpose |
| --- | --- |
| `bun run dev` | Start the development server |
| `bun run build` | Create a production build |
| `bun run preview` | Serve the production build locally |
| `bun run test` | Run the test suite |
| `bun run lint` | Lint the code with Oxlint |
| `bun run format` | Format the code with Prettier |

## Configuration

No configuration is needed to build or run the app.

- The SBHS Client ID, return address, API addresses and scopes are public values, hardcoded in `src/lib/sbhs/config.ts`.
- The address and publishable key of the shared Canvas links store are public values in `.env`, which is committed on purpose. It contains no secrets.
- `SBHS_APP_SECRET` is optional and only needed if the SBHS app registration has a secret. It is read on the server only; add it as an encrypted secret in the hosting settings and never commit it. For local Wrangler runs, put it in `.dev.vars`, which Git ignores.

## Deployment

This Cadence deploys to [Cloudflare Pages](https://pages.cloudflare.com) with Pages Functions, directly from this repository; a static-only deployment cannot sign students in. On Cloudflare's build system the build detects Pages and writes `dist/` with a `_worker.js` server bundle.

| Pages setting | Value |
| --- | --- |
| Build command | `bun run build` |
| Build output directory | `dist` |
| Compatibility flag (Production and Preview) | `nodejs_compat` — required, the server bundle does not start without it |
| Environment variable (optional) | `NITRO_PRESET` = `cloudflare-pages`, to force the Pages target |

The Pages build generates its own Wrangler configuration, so Cloudflare ignores plain-text variables entered in the dashboard; none are needed. Only encrypted secrets (such as the optional `SBHS_APP_SECRET`) are added under **Settings → Variables and Secrets**. Keep the repository free of a root `wrangler.*` file.

To try the Pages build locally:

```sh
NITRO_PRESET=cloudflare-pages bun run build
npx wrangler pages dev dist --compatibility-flags=nodejs_compat
```

## Project structure

```text
src/
  routes/        Pages (file-based routing) and the OAuth callback
  components/    App shell, session gate, timetable and shared UI
  lib/sbhs/      SBHS OAuth, API client and response adapters
  lib/           School-data queries, local stores, time and calendar logic
  test/          Unit and routing tests, with fictional fixtures
drizzle/         Database migrations for the shared Canvas links
```

Architecture rules for contributors are recorded in [`AGENTS.md`](AGENTS.md).

## Contributing

Issues and pull requests are welcome. Please run `bun run test` and `bun run lint` before opening a pull request, and never include real student data in code, tests, screenshots or issues.

## Licence

This Cadence is released under the [MIT License](LICENSE).
