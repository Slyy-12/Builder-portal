# Prototype notes: ~/singh-builder (read-only review)

Reviewed 26 Dec 2026. Source: all of routes/, db/, server.js, views/clock.ejs, package.json, Dockerfile,
docker-compose.yml, README. ~/singh-builder was NOT modified. I did not open its `.env`.
"Singh Builder" was a placeholder; the client is Rock Salt Constructions Pty Ltd. CLAUDE.md wins wherever
it differs from the prototype. Nothing from the prototype is copied as code.

## 1. What the prototype is
Node/Express + EJS + SQLite (better-sqlite3), cookie-session admin login, ~1,000 lines. Runs in Docker on the
Pi (see section 5). Seeded with demo staff, builds and an admin on first run.

| Feature | Prototype | In Phase 1 spec? |
|---|---|---|
| Sign on/off kiosk `/clock` (no login; pick name, pick build, 4-digit PIN) | yes | Replaced by per-user logins + "Today" screen |
| Admin dashboard: who's on site now, build counts, active staff, hours this week | yes | Partly: supervisor/owner views |
| Builds: name, address, suburb, client_name (text), status, start/target end, notes | yes | = `projects` (+ stages, which the prototype lacks) |
| Staff CRUD: name, phone, job title, PIN, hourly rate, active, assigned builds | yes | Accounts are invite-only via Supabase Auth; no PIN, no rates |
| Staff-to-build assignment (`staff_builds`) | yes | Not in the Phase 1 model |
| Timesheets: date/staff/build filter, hours, est. pay, CSV export | yes | Team timesheets with corrections yes; pay/export not specified |
| Leave, site reports, issues, timelines/stages, client portal, roles, audit log, photos | NO | All Phase 1 |

## 2. Worth carrying over (ideas, screens, wording; not code)
- **Dashboard "On site now"**: who, which site, since when. Good for the supervisor home.
- **Today screen = one big action**, status line under it ("On site: <project> since 7:12 am" / "Not signed on").
- **Site picker at sign-on**, "Which build/site?", active projects only (hide Complete). Note the spec makes
  `timesheets.project` nullable, the prototype requires a site. Decide with Karan; I would default to required
  with an "Other / office" choice, because hours per site is the point.
- **Friendly refusals**: "<Name> is already signed on", "<Name> is not currently signed on." (the one-open-shift rule
  the spec also wants).
- **Timesheet filters** (range, person, project) defaulting to the current week, with a total-hours line.
- **Project detail page**: summary, notes, recent time entries; staff list of who is on it.
- **Status vocabulary**: Planning / In Progress / On Hold / Complete maps to `projects.status`; stages carry the
  on_time / at_risk / delayed badge (new).
- **Big tap targets**, simple cards per person (staff-grid), live clock face on the kiosk.
- **Seed data shape** (fake only): 3 staff, 3 projects in Kellyville / Box Hill / Marsden Park, with client names.
  Reuse the idea, not the names, and make everything obviously fake.
- Cheap but useful: a prototype README section already lists its own gaps (rate limiting, per-person office
  accounts, HTTPS, backups, GPS/photo attendance for WHS). The spec answers most of these.

## 3. What does not fit the new stack/spec
- Express + EJS + SQLite + cookie-session: replaced by React/Vite/TS + Supabase (Postgres, Auth, RLS, Storage).
- Single `users` table with 'admin'/'office' roles that are **never checked** (every logged-in user can do everything,
  including delete). Spec: owner / supervisor / staff / client in `memberships`, enforced in RLS.
- No `org_id` anywhere (single tenant). Spec: multi-tenant from day one.
- Local-time strings (`YYYY-MM-DD HH:mm:ss`, no zone) for sign on/off. Spec: UTC `timestamptz`, shown in Australia/Sydney.
  DST edge cases would corrupt hours in the prototype.
- One open shift per person is enforced only in app code (race-prone). Postgres: partial unique index
  on (user) where sign_off_at is null.
- Hard deletes cascade: deleting a staff member deletes all their time entries; deleting a build nulls entries.
  Spec: audit_log on sensitive tables, soft deactivation, no silent loss of payroll records.
- No audit trail, no supervisor "correction" flow.
- `client_name` free text vs `project_clients` links to real client accounts.
- Pay estimates / hourly rates / payroll CSV: not in the Phase 1 scope (quoted hours exclude it). Ask Karan before
  adding; if added, rates need their own owner-only table (RLS cannot hide a single column).
- Docker/Render-style hosting: spec is Vercel + Supabase.
- Branding: "Singh Builder" appears in titles, nav and the kiosk header. New footer: "Built by NxtGen Services".

## 4. Kiosk clock vs per-user logins (assessment only; nothing built)

**How the prototype kiosk works:** an unauthenticated page lists every active staff member with role and whether
they are on site and where; tap a name, pick a site, type a PIN; server compares to a plaintext PIN.

**Pros for a shared site tablet**
- Fast with gloves/in sun: two taps and 4 digits; no passwords, no email, no forgotten-password support load.
- Works for staff without a smartphone or data, or who won't install a PWA.
- One place to look: "who is on site" is visible to the whole crew; arrival/departure happens at a fixed point
  (a mild attendance signal, unlike a phone clock-in from home).
- Nothing personal is stored on the device.

**Cons / security risks**
1. **PIN is a weak, shared-device secret**: 4 digits = 10,000 combinations, and the prototype has no lockout or rate
   limit. Anyone on the network can script it per person. Not unique per person, so collisions are allowed.
2. **Public name list**: unauthenticated page discloses all staff names, job titles and live location (site) of each
   person. That is personal information, and a real safety/stalking concern for a supervisor or a sole worker.
3. **Buddy punching / ghost shifts**: shoulder-surfing a PIN lets someone sign a friend on or off from anywhere;
   there is no device, photo or location evidence (and spec forbids location in Phase 1).
4. **No per-user identity in the system**: under RLS the database can only know "the kiosk"; per-row ownership
   (staff see their own timesheets) and a meaningful audit_log are lost. Weakens the audit and any dispute over hours.
5. **Plaintext PIN storage** (section 5) and PIN shown/edited by admins.
6. **No CSRF protection** on the POST routes; a kiosk page left open on a tablet is also a general-purpose browser.
7. **Leaves a standing, anonymous write path** to the timesheets table. To keep it, the Supabase service key or an
   open RLS policy would be needed server-side; both go against "RLS on everything, service key never in the frontend".
8. Shared tablets get lost, stolen, left logged-in, and need MDM-like care.

**Spec fit:** CLAUDE.md asks for role-based logins across all portals, invite-only accounts, staff see only their own
timesheets, and a supervisor-correction audit trail. A no-login kiosk contradicts that model.

**Recommendation**
1. **Phase 1: per-user Supabase logins only**, on each person's own phone as an installable PWA. Make "Today" a
   single huge Sign on / Sign off button, long-lived session (stay signed in) so day-to-day it is one tap.
   Make login easy on site: email + password with password-manager/autofill, optional magic link. Consider passkeys later.
2. **Do not build the open kiosk.** Keep it off the Phase 1 list.
3. **If the directors still want a shared site tablet** (ask Valentine/Varun how many staff lack a smartphone), treat it
   as a separate, small, later decision with these guard rails:
   - The tablet is signed in as a **device account** with role `kiosk` (can only call one RPC/Edge Function).
   - Staff identify by **own PIN, 6+ digits, unique, hashed (argon2/bcrypt) server-side**, rate-limited and locked
     out after 5 failures with supervisor unlock; PIN never in the browser, never readable by admins.
   - The Edge Function (service role stays server-side) writes the timesheet for **that user**, records
     `source='kiosk'` + device id in the audit_log; the name list is not shown until the person types their PIN
     or a short unique staff code.
   - Supervisor receives a daily exceptions report (shift > 12h, sign-off from an unusual device, off-hours).
   - Needs a client decision; also WHS attendance records and the Workplace Surveillance Act if a camera/photo is added.
4. Phase 1 time-clock acceptance: one open shift per user (DB constraint), supervisor corrections audited.

## 5. Sensitive data in the prototype and how it is stored
| Data | Where | How stored | Concern |
|---|---|---|---|
| Staff PINs | `staff.pin` (SQLite) | **Plaintext TEXT** | Visible to anyone with DB/file access and to every logged-in admin page (staff edit form); seed PINs 1111/2222/3333 are published in the README |
| Hourly rates | `staff.hourly_rate` (REAL) | **Plaintext** | Shown on staff pages and exported in the timesheet CSV (with est. pay) for any logged-in user; no role separation (the 'office' role is never enforced) |
| Admin password | `users.password_hash` | bcrypt, cost 10 (hash only) | Good; BUT the seed falls back to **`admin123`** when `ADMIN_PASSWORD` is unset, and the README publishes `admin@singhbuilder.com / admin123`. I did not open `.env`, so I can't say whether the running container uses a generated password; it needs checking |
| Session secret | `server.js` | Falls back to the **hard-coded string** `builder-admin-dev-secret-change-me` if `SESSION_SECRET` is unset | Anyone who knows it can forge an admin session cookie. Cookie flags (secure, sameSite) are not set; no CSRF tokens |
| Staff phone, names, job titles | `staff` | Plaintext | Public on the unauthenticated kiosk page (names, roles, current site) |
| Time entries | `time_entries` | Plaintext, local-time strings | No audit trail; hard-deleted when staff are deleted |
| Database file | Docker volume `/data/data.sqlite3` | Unencrypted file | No backup configured |
| `.env` | `~/singh-builder/.env` | Plaintext file, gitignored and dockerignored | Contains whatever admin password/secret was set |
| Other | CSV export | `"`-quoting only | Cells starting with `=`, `+`, `-`, `@` are not neutralised (spreadsheet formula injection) |

**Operational flag:** the prototype container (`singh-builder`) has been **running for ~6 weeks, published on
0.0.0.0:3000** on this Pi (the same Pi as the outreach system). It is demo data, but if admin123 or the default
session secret is live, anyone who can reach port 3000 on the LAN/tailnet could log in. Suggest checking the login
yourself (a one-line check) or stopping the container (`docker stop singh-builder`). I have not touched it.

**Rules for the new build** (all already in CLAUDE.md or implied): no PINs unless hashed server-side; pay rates in a
separate owner-only table; no secrets in code or defaults; seeded fake data only; no real people's data before the
contract and deposit.

## 6. Open questions for Karan (do not block setup)
1. Time clock: confirm per-user logins only for Phase 1 (recommended), and kiosk deferred?
2. Is "site required at sign-on" right, given the spec makes it nullable?
3. Pay rates / payroll export: out of scope for Phase 1, or wanted?
4. Does anyone on Rock Salt's staff lack a smartphone (this decides whether a kiosk is ever needed)?
5. Stop the old prototype container on the Pi?
