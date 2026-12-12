<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Linting

The `lint` script runs Oxlint with the rules in `oxlint.config.ts`.
Run it after changing code and fix each finding in the code: do not disable a
rule, add an ignore or add a cast. Fix type errors first.

Common findings:

- Unhandled promise: `await` it, return it or give it a `.catch()`. Use `void`
  only when a failure needs no handling.
- `as` cast: check the value instead.
- `sort()` or `reverse()`: use `toSorted()` or `toReversed()`.
- Impure render: read the clock, random values and refs in an effect or a
  handler.
- Component defined inside a component: move it to module level.
- File over 600 lines: move a component, hook or helper into its own file.

## This Cadence architecture rules

- SBHS API responses are fetched in the browser and never stored, logged or cached on a server. Why: SBHS API terms forbid central storage of student data.
- `src/lib/sbhs/token.functions.ts` is the only server code touching SBHS; it is a stateless pass-through for the token exchange, uses the hardcoded Client ID (never one from the caller), only ever sends the registered redirect URI, verifies the ID token and reads deployment values (including the optional `SBHS_APP_SECRET`) through `deploymentEnv()` in `src/lib/sbhs/env.server.ts`, never `process.env` directly. Why: the secret must never reach browser code, and the pass-through must not serve other apps.
- The SBHS Client ID, redirect URI, API base URL and scopes are hardcoded in `src/lib/sbhs/config.ts` (public values); `resolveSbhsConfig` ignores the environment. Why: the user fixed these values and requires no deployment variables for them.
- `SessionGate` (`src/components/session-gate.tsx`) is the only place that decides between login page, import screen and app; screens render only when connected, and after `importSchoolData` finished. Why: the dashboard must never show before its data has loaded.
- Every SBHS endpoint has one definition in the `queries` object in `src/lib/school-data.ts`, used by both hooks and the import; diary events are cached per month. Why: shared cache keys keep request counts low.
- When SBHS rejects a refreshed token or the refresh itself, call `endSession()` (not `disconnect()`), and read connection state through `useConnection()`; only `/api-status` passes `endSessionOnRevoked: false`. Why: the UI must tell an ended or revoked session apart from never having connected.
- Screens read school data only through hooks in `src/lib/school-data.ts`, which call `src/lib/sbhs/adapters.ts`; components never see raw SBHS responses. Why: keeps undocumented fields out of the UI.
- Adapters read only fields SBHS returns and throw on unrecognised shapes; fictional fixtures live under `src/test/fixtures` and must never be imported by application modules. Why: sample data must never pass as school data.
- Only DB data: shared Canvas link store, via its RPCs. Why: owner-approved; all else on device.
- User-created data lives in localStorage stores in `src/lib/store.ts` (with zod cleaning on read and import); no database. Why: the product keeps student data on the device.
- Time-of-day logic uses Australia/Sydney via `src/lib/time.ts`, and time-dependent UI renders only after mount (`useNow`/`useToday`). Why: avoids SSR hydration mismatches and wrong-timezone lessons.
- Production has no demo mode or storage scope; all school hooks fetch real SBHS data and user-created stores read localStorage only. Why: a signed-out or failed connection must never show fictional records.
- Token refresh runs under the `cadence.sbhs.refresh` Web Lock and re-reads saved tokens from localStorage first. Why: SBHS refresh tokens rotate, so two tabs refreshing with the same one would end the session.
- Canvas course links are matched to a class only by the student: `src/lib/canvas.ts` validates the pasted address and `saveCourseLink` in `src/lib/store.ts` is the only writer; class names render through `ClassLink`. Why: course IDs differ per class and must never be guessed or shared between classes.
- Award scheme sums (nominations, levels) live in `src/lib/awards.ts` and use the school's published rules; screens never recompute them. Why: My day and Awards must agree, and progress must not be invented.
- Lists the student types in use `ManualList` (dialog form for add and edit). Why: one tested add/edit/remove path for Awards, Clipboard and Links.
- Keep the repository free of a root `wrangler.*` file; the Pages build generates its own Wrangler file (output `dist`, `nodejs_compat`), and its public variables are added only for Pages builds through `nitro.cloudflare.wrangler.vars` in `vite.config.ts`, because the generated file disables dashboard text variables. Why: a root Wrangler file would also be merged into the other hosting build.

- ID tokens are verified on the server in `token.functions.ts` via `src/lib/sbhs/oidc.ts` (RS256, issuer, audience, expiry, nonce) using values from SBHS's published openid-configuration. Why: identity must be proven before resolving a studentId.
- `studentId` is resolved only by `resolveStudentId` in `src/lib/sbhs/student-id.ts`, from an explicit student-id claim or field (ID token, then `sentral/user-accounts/{preferred_username}`); never from sub, username or other IDs, and never hardcoded. Why: the Core API schema for identity is unconfirmed.
- The 40 Core API endpoints are defined once in `CORE_ENDPOINTS` (`src/lib/sbhs/core.ts`) and read through hooks in `src/lib/core-data.ts`; screens show them with `CorePanel`/`StudentCorePanel`. Results stay untyped JSON until real responses confirm fields. Why: no invented field names.
- `/api-status` checks endpoints independently, IDs only from validated collections, no values reported. Why: no personal data.
- Pages builds set nitro `preset: "cloudflare-pages"`. Why: else Workers output.
- Official Clipboard/Award records come only from SBHS, never manual entry. Why: user wants them synced.
- Non-JSON SBHS replies throw `SbhsError` with a safe `detail`; a 200 PHP crash page is a 502. Why: SBHS sends those.

