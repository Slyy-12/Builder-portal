# Decisions

## 2026-12-26
1. **Time clock: per-user logins only for Phase 1. No kiosk.** Staff sign on/off from their own phone (PWA). A shared
   site tablet is revisited only if some staff lack a smartphone (Open item 11 in CLAUDE.md).
2. **Site is required at sign-on**, with an "Office / other" option (so `timesheets.project` stays nullable
   in the data model; the UI requires an explicit choice).
3. **No pay rates or payroll in Phase 1.** Timesheets are hours-only. An hours-only timesheet CSV export is included;
   cells starting with `=`, `+`, `-` or `@` are neutralised (prefixed with a single quote) against spreadsheet formula
   injection. *Possible Phase 2 paid add-on:* pay rates (own owner-only table, since RLS cannot hide a column) and
   payroll export. Quote separately.
4. Old Express/SQLite prototype (`~/singh-builder`) stopped on the Pi (container `singh-builder`, restart policy
   removed, port 3000 closed). Container and volume `singh-builder_singh-builder-data` kept, not deleted.
5. Build environment: Karan's own accounts. Supabase project `builder-portal-dev` (ap-southeast-2), private GitHub
   repo `builder-portal`, Vercel preview deployments only, CI in GitHub Actions (no Chromium/Docker on the Pi).

## M1 design decisions (26 Dec 2026)
- **Staff sign on/off go through `sign_on()` / `sign_off()` database functions**, not direct table writes.
  The server clock sets the times (a phone's clock can't be edited), and staff have no insert/update
  right on `timesheets`. Supervisors/owners can insert and correct rows directly; every change is audited.
- **"Office / other"** is a first-class location: `location_kind = 'office_other'` with no project.
  A check constraint enforces that a project shift names a project and an office shift doesn't.
- **Tenancy is enforced by composite foreign keys** (`(project_id, org_id)`), so a row can never
  point at another org's project, even for a manager.
- **RLS helper functions live in a private schema** (not exposed over the API) and are
  `security definer` so policies can read `memberships` without recursion.
- **Audit log** is written by trigger only; no role has insert/update/delete on it. Currently on
  `timesheets`; leave and issues get triggers when those tables arrive.
- **Public sign-ups are disabled** (local config and the hosted dev project); minimum password 10.
  Accounts are created by owners (invite flow arrives with owner tooling).
- **PWA icons and colours are placeholders** until the client supplies branding.
- **npm audit**: 4 moderate findings, all in `vite-plugin-pwa` → `workbox-build` → `glob`/`minimatch`.
  These run at build time only and are not shipped to users. Revisit when a fixed release lands.
- **Node** installed with nvm in the home directory (no sudo). `rm` is denied in this environment,
  so unused template files were moved out of the repo rather than deleted.

## M2a: stages and timeline (26 Dec 2026)
- **Status is computed once, in the database** (`stage_status()`, exposed through the
  `project_stages_status` view with `security_invoker`, so RLS applies). The app only displays it.
  Rules (Sydney calendar days): finished by the planned end = on time, later = delayed; unfinished
  past the planned end = delayed; not started after the planned start, or planned end within 2 days
  = at risk; otherwise on time. A project shows its worst stage. **Confirm these thresholds with
  Varun once the client's "stages of construction" file arrives.**
- Stage templates are per org (placeholder defaults seeded by trigger). "Add default stages" lays
  them out back to back from the project start date; managers then adjust dates.
- Managers record actuals with Start today / Finish today. Clients get a read-only timeline of
  their own project only.
- New tables are never readable by `anon` (default privileges revoked, explicit grants only).

## M2b: timesheets, CSV export and leave (26 Dec 2026)
- **My timesheets** shows the last 14 days by Sydney day with daily and period totals.
- **Team timesheets** (supervisor/owner): date range, per-person totals, and "Correct" for any shift.
  Corrections convert Sydney wall-clock time to UTC and are written to the audit log with who made them.
  (The one hour that repeats when daylight saving ends is ambiguous; the later one is used.)
  Managers can correct existing shifts; adding a missed shift from the UI is not built yet.
- **Hours-only CSV** (Date, Person, Site, Sign on, Sign off, Hours): no pay rates or payroll, per
  decision 3. Text cells starting with `=`, `+`, `-`, `@`, tab or CR are prefixed with `'` so they
  cannot run as formulas. Numbers are written as numbers. Notes are not exported.
  **Pay rates / payroll export is a possible Phase 2 paid add-on.**
- **Leave:** staff request, edit and withdraw their own while pending. Status and decider fields are
  not writable by anyone directly (column-level grants plus policies); only `decide_leave()` changes
  them, and every change is audited. Rules: a supervisor cannot decide their own request; an owner
  can (directors approve each other; the audit log records it). A decided request is locked.
  Overlap checks, leave balances/accruals and calendar views are not built (Phase 1 scope is
  request + approve).
- CI: `supabase start` is retried once, since the `database` job failed on its first run twice
  (M1 and M2a) and passed on rerun with no change.

## M3a: site reports and issues, text only (26 Dec 2026)
- **Visibility:** all staff see all reports and issues in their org (site information is shared).
  Clients see neither in Phase 1. Revisit if Varun wants clients to see selected updates (Phase 3).
- **Reports:** staff write their own and can edit them; managers can edit or delete any. There is no
  edit screen yet (new + list only, as the spec says). Reports are not audited (spec audits timesheets,
  leave, issues, and later documents/finance).
- **Issues:** severity low/medium/high/critical. The reporter can fix title/description/severity
  while the issue is open; managers any time. **Status and assignee change only through
  `set_issue_status()` / `assign_issue()`**: managers, or the assignee for status. All changes are audited.
- **Names:** `team_directory` view gives staff colleagues' names only (no phone numbers). Profiles
  stay private. The view runs with its owner's rights, and filters to the caller's own org in SQL.
- **Security bug found by the tests and fixed (migration 6):** `set_issue_status` compared
  `assigned_to = auth.uid()`; with no assignee that is NULL, `NOT (false OR NULL)` is NULL, and the
  check did not raise, so any staff member could change an unassigned issue. Now wrapped in
  `coalesce(..., false)`. Never applied to a shared/live system (dev project only). Lesson: in
  permission checks, never let a NULL decide; the deny tests exist to catch this.
- **Photos** are M3b (private Storage bucket, signed URLs, org/project-scoped policies).

## M3b: photos (26 Dec 2026)
- **Private bucket `site-photos`** (no public URLs). The browser only ever uses signed URLs that
  expire in 1 hour. Bucket limits: 5 MB, JPEG/PNG/WebP only. Tested live: a public URL, a client,
  another org's path, a text file and a 5 MB+ file are all refused.
- **Paths are `<org_id>/<project_id>/<uuid>.jpg`**, exactly three segments. The Storage policies
  parse the path safely (a malformed path is simply denied) and check the caller is staff in that org
  and the project belongs to it. Staff of the org read/upload; clients get nothing in Phase 1.
- **`photos` table** records every file (path, uploader, type, size) against exactly one report or
  issue, with composite foreign keys so a photo cannot point across orgs/projects. Max 5 per item
  (trigger). Who can attach: the report's author, the issue's reporter or assignee, or a manager.
  Who can delete: the uploader or a manager. No updates.
- **Delete order matters:** the file is removed first (its policy looks up the photo record to see who
  uploaded it), then the record. If recording a new photo fails, the uploaded file is removed again.
- **Photos are shrunk in the browser** to 1600px JPEG, which also **strips EXIF data including GPS
  location**. This is deliberate: Phase 1 has no location data (see CLAUDE.md).
- **Known gaps:** deleting a whole report or issue removes its photo *records* but leaves the files
  in the bucket (a clean-up job is needed before real use). A deleted photo's signed link can keep
  working from cache until it expires (max 1 hour). No demo photos are seeded (needs real files).
  Free plan storage is 1 GB. **Real site photos can show people and neighbours' property: fake photos
  only until the contract and deposit are in place.**
- CI now starts the storage container (the Storage policies are tested in CI as well as locally).
