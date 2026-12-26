# Testing

| Layer | Command | Where it runs |
|---|---|---|
| Typecheck + lint | `npm run typecheck`, `npx oxlint` | anywhere |
| Unit / component (Vitest + Testing Library) | `npm test` | anywhere |
| Database: RLS allow/deny tests | `npm run test:sql` | needs `TEST_DATABASE_URL` |
| Smoke e2e (Playwright) | `npm run build && npm run test:e2e` | **CI only**: this Pi has no Chromium |

## SQL tests
Every policy has an allow test and a deny test (`tests/sql/`). Each test builds a small fake world
(two orgs, owner/supervisor/staff/client users) inside a transaction and **rolls back**, so nothing
persists. They act as a user by setting `role authenticated` and the JWT claim, exactly as
PostgREST does.

- **CI** runs them against a throwaway local Postgres (`supabase start`).
- **Locally on the Pi** there is no Docker, so they run against the dev project over the IPv4 pooler:
  `TEST_DATABASE_URL=postgresql://postgres.<ref>:<db password>@aws-0-ap-southeast-2.pooler.supabase.com:5432/postgres TEST_DATABASE_SSL=true npm run test:sql`
- Adding a table or policy means adding its allow **and** deny tests in the same commit.

## Demo data
`supabase/seed.sql` creates a fake org with `owner@`, `supervisor@`, `staff@` and `client@demo.test`.
Locally and in CI the password is the fixed, public `demo-password-123`. The hosted dev project was
seeded with a random password kept in `.env.demo` (gitignored).

## Tests must tolerate the demo seed
CI's database already holds `supabase/seed.sql` data (the seed applies on `supabase start`), and so does
the hosted dev project. Test fixtures use their own fixed ids and orgs, so any query run as the admin
role must be scoped to those (by org, user or record id), never "all rows in the table". This caused a
real CI failure on M2b (a test assumed every leave request was pending; the seed has an approved one).

## Storage policies
`storage.objects` policies are tested in SQL like the tables. Supabase blocks plain `DELETE` on
`storage.objects`; tests turn on `storage.allow_delete_query` for the session (`db.allowStorageDelete()`),
and the delete policies still apply. The HTTP path (upload, signed URL, public URL refused, size/type
limits) was checked by hand against the dev project; it is not in CI.
