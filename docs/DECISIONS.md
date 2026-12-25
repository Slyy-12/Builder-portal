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
