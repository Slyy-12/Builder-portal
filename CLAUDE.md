# Builder Portal (Rock Salt Constructions): project brief for Claude Code

Read this whole file before doing anything. It's the source of truth for this repo.

## Who and what
- Developer/owner: Karan, NxtGen Services Australia Pty Ltd. All client-facing branding says **NxtGen Services**, never a personal name.
- First client: Rock Salt Constructions Pty Ltd, a residential builder in West Sydney. Contacts: Varun Singh and Kirandip Kaur (directors), Valentine James Knight (supervisor/QA Manager, first real staff user).
- **Commercial status: no deposit received yet.** Build in Karan's own GitHub/Supabase/Vercel accounts. No real client data and no handover or client hosting until a deposit is paid. Demos use seeded fake data only.
- Karan works on this around a full-time job, so work in small, reviewable steps.

## Product: one system, three portals
1. **Visitor**: public site (home, about, portfolio, enquiry form). Reference site to be confirmed (allcastlehomes.com.au was discussed).
2. **Client**: homeowners with a build underway (progress, requests, feedback, complaints).
3. **Staff**: directors, supervisor and staff (time clock, leave, site reports, issues, timelines, documents, tenders, contracts, budgets, trades, HR/compliance vault, supervisor location).

## Phases (quoted to the client at $50/hr; don't change scope without Karan)
| Phase | Scope | Est. hours |
|---|---|---|
| 1 Staff Essentials | sign on/off, leave, site reporting, issue logging, project timelines with on-time/delay status, role-based logins across all 3 portals | 45–55 |
| 2 Documents/Tender/Finance | document vault (plans/structural/stormwater), tenders, contracts, budgeting with live tracking, staff HR/compliance vault | 55–75 |
| 3 Trades & Client Portal | trades directory and quoting, full client portal, supervisor location tracking with consent notice | 45–60 |
| 4 Public Site & Launch | homepage, portfolio, testing, deployment, training | 35–45 |

**Current task: Phase 1 only.** Later phases come later. Don't scaffold their features early, but keep the data model ready for them.

## Stack (decided)
- React + Vite + TypeScript, Tailwind, React Router
- Supabase: Postgres, Auth (email + password, magic link optional), Row-Level Security on **every** table, Storage (private buckets, signed URLs only)
- PWA (vite-plugin-pwa): installable, responsive, mobile-first for site use. No native app unless Varun later wants background location or push notifications.
- Hosting: Vercel (frontend) + Supabase. For now these are Karan's accounts. Before launch, move them to accounts Rock Salt owns.
- Tests: Vitest (unit), Playwright (smoke e2e), SQL tests for RLS (every policy has an allow and a deny test)
- Reuse the auth + RLS pattern from Karan's existing React/Supabase app if he adds it to the session. Otherwise follow standard Supabase RLS practice.

## Architecture rules
- **Multi-tenant from day one**: every business table has `org_id`, and RLS scopes by org. Rock Salt is org #1. (This keeps the product reusable for other builders. Code ownership/licensing still has to be agreed with the client; see Open items.)
- Roles (in `memberships`: user, org, role): `owner` (directors), `supervisor`, `staff`, `client`, plus `trade` reserved for Phase 3. Role checks happen in RLS, not only in the UI.
- Clients see only projects they're linked to (`project_clients`). Staff see their own timesheets/leave. Supervisors and owners see all in their org.
- All times stored in UTC and displayed in Australia/Sydney.
- `audit_log` for create/update/delete on sensitive tables (timesheets, leave, issues; documents and finance in Phase 2).
- No location data in Phase 1. Location arrives in Phase 3, only after the NSW Workplace Surveillance Act 2005 written notice (14 days before tracking starts) is handled; build that notice into the Phase 3 flow.
- Secrets only in env vars. Never commit `.env`. The service-role key is never used in the frontend.

## Phase 1 data model (starting point; refine with migrations)
- `orgs`, `profiles` (user id, name, phone), `memberships` (user, org, role)
- `projects` (org, name, site address, start_date, target_end, status)
- `project_clients` (project, user)
- `stage_templates` (org, name, order, default_duration_days). Placeholder defaults until the client's "stages of construction" file arrives: Site start, Slab, Frame, Lock-up, Fit-off, Practical completion, Handover
- `project_stages` (project, name, order, planned_start, planned_end, actual_start, actual_end, status). Computed status: on_time / at_risk / delayed
- `timesheets` (org, user, project nullable, sign_on_at, sign_off_at, notes). One open shift per user at a time; a supervisor can correct entries, which writes to the audit log.
- `leave_requests` (org, user, type: annual/sick/personal/unpaid/time_off, start, end, reason, status: pending/approved/declined, decided_by, decided_at)
- `site_reports` (project, author, report_date, weather, work_done, issues_summary, photos via storage)
- `issues` (project, reporter, title, description, severity, status: open/in_progress/resolved, assigned_to, photos)
- `audit_log`

## Phase 1 screens
- **Auth**: login, reset password, role-based redirect (staff → Staff home, client → Client home). Invite-only accounts created by owners.
- **Staff**: Today (big Sign on/Sign off button, current shift, today's project), My timesheets, Leave (request + my requests), Site report (new/list), Issues (new/list/detail), Projects list → project timeline (stages, on-time/delay badges).
- **Supervisor/Owner** extras: team timesheets with corrections, leave approvals, all issues board, project + stage management, user invites and roles.
- **Client** (Phase 1 slice): login + read-only timeline of their own project.
- **Visitor** (Phase 1 slice): simple placeholder landing page with login link.
- Branding placeholders (logo, colours) until the client supplies them. Footer: "Built by NxtGen Services".

## Working rules
- Small commits with clear messages. A short plan before each feature, and wait for Karan's OK on anything structural.
- Write RLS tests alongside every new table. Phase 2 (finance + compliance docs) gets the most testing later.
- Seed script with fake org/users/projects for demos. **Never** real people's data before the contract and deposit.
- Keep `docs/HOURS.md` updated with hours per phase (the client is billed hourly against the estimate), and `docs/DECISIONS.md` for anything decided.
- Don't email, contact or deploy anything to the client.
- Accessible, fast on mobile, works on a phone on a building site (big tap targets, readable in sunlight).

## Open items from the client (use placeholders until they arrive)
1. ABN
2. "Stages of construction" file (drives timeline/delay logic)
3. Confirm the Visitor portal reference site
4. Logo, brand colours, fonts
5. Portfolio photos
6. Valentine's HR/compliance documents (Phase 2; real documents only after contract)
7. Domain name
8. Full user list and who sees what
9. Location tracking: continuous (native app) or check-ins (PWA). 14-day written notice required either way.
10. **Code ownership/licence**: agree before the deposit whether Rock Salt owns the code or gets a licence (Karan keeps the reusable core).
11. **Smartphones**: does any Rock Salt staff member lack a smartphone? (Kiosk decision. Phase 1 is per-user logins only, no shared-tablet kiosk; revisit only if someone has no phone.)

## Definition of done for Phase 1
- All Phase 1 screens working on mobile and desktop, as an installable PWA
- RLS allow/deny tests passing for every table; unit + smoke e2e passing
- Seeded demo deployed to a Vercel preview with fake data, ready to show Varun
- `docs/HOURS.md` shows actual hours vs the 45–55 estimate
