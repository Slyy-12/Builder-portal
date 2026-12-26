import pg from 'pg'

// Fixed ids so tests can name who is acting. Everything is created inside a transaction
// that is rolled back, so no test data ever persists.
export const ID = {
  orgA: '00000000-0000-4000-a000-000000000001',
  orgB: '00000000-0000-4000-a000-000000000002',
  ownerA: '00000000-0000-4000-b000-000000000001',
  supA: '00000000-0000-4000-b000-000000000002',
  staffA: '00000000-0000-4000-b000-000000000003',
  staff2A: '00000000-0000-4000-b000-000000000004',
  clientA: '00000000-0000-4000-b000-000000000005',
  client2A: '00000000-0000-4000-b000-000000000006',
  ownerB: '00000000-0000-4000-b000-000000000007',
  staffB: '00000000-0000-4000-b000-000000000008',
  nobody: '00000000-0000-4000-b000-000000000009', // signed-in user with no membership
  projA1: '00000000-0000-4000-c000-000000000001',
  projA2: '00000000-0000-4000-c000-000000000002',
  projB1: '00000000-0000-4000-c000-000000000003',
  tsStaffA: '00000000-0000-4000-d000-000000000001', // closed shift
  tsStaff2A: '00000000-0000-4000-d000-000000000002', // closed shift
  tsStaffB: '00000000-0000-4000-d000-000000000003', // closed shift
} as const

const WORLD = `
insert into auth.users (id, instance_id, aud, role, email) values
 ('${ID.ownerA}','00000000-0000-0000-0000-000000000000','authenticated','authenticated','owner.a@example.test'),
 ('${ID.supA}','00000000-0000-0000-0000-000000000000','authenticated','authenticated','sup.a@example.test'),
 ('${ID.staffA}','00000000-0000-0000-0000-000000000000','authenticated','authenticated','staff.a@example.test'),
 ('${ID.staff2A}','00000000-0000-0000-0000-000000000000','authenticated','authenticated','staff2.a@example.test'),
 ('${ID.clientA}','00000000-0000-0000-0000-000000000000','authenticated','authenticated','client.a@example.test'),
 ('${ID.client2A}','00000000-0000-0000-0000-000000000000','authenticated','authenticated','client2.a@example.test'),
 ('${ID.ownerB}','00000000-0000-0000-0000-000000000000','authenticated','authenticated','owner.b@example.test'),
 ('${ID.staffB}','00000000-0000-0000-0000-000000000000','authenticated','authenticated','staff.b@example.test'),
 ('${ID.nobody}','00000000-0000-0000-0000-000000000000','authenticated','authenticated','nobody@example.test');
insert into public.orgs (id, name) values ('${ID.orgA}','Org A (test)'), ('${ID.orgB}','Org B (test)');
insert into public.memberships (org_id, user_id, role) values
 ('${ID.orgA}','${ID.ownerA}','owner'), ('${ID.orgA}','${ID.supA}','supervisor'),
 ('${ID.orgA}','${ID.staffA}','staff'), ('${ID.orgA}','${ID.staff2A}','staff'),
 ('${ID.orgA}','${ID.clientA}','client'), ('${ID.orgA}','${ID.client2A}','client'),
 ('${ID.orgB}','${ID.ownerB}','owner'), ('${ID.orgB}','${ID.staffB}','staff');
insert into public.projects (id, org_id, name, status) values
 ('${ID.projA1}','${ID.orgA}','Project A1','active'),
 ('${ID.projA2}','${ID.orgA}','Project A2','active'),
 ('${ID.projB1}','${ID.orgB}','Project B1','active');
insert into public.project_clients (project_id, org_id, user_id) values ('${ID.projA1}','${ID.orgA}','${ID.clientA}');
insert into public.timesheets (id, org_id, user_id, project_id, location_kind, sign_on_at, sign_off_at) values
 ('${ID.tsStaffA}','${ID.orgA}','${ID.staffA}','${ID.projA1}','project', now() - interval '9 hours', now() - interval '1 hour'),
 ('${ID.tsStaff2A}','${ID.orgA}','${ID.staff2A}',null,'office_other', now() - interval '9 hours', now() - interval '1 hour'),
 ('${ID.tsStaffB}','${ID.orgB}','${ID.staffB}','${ID.projB1}','project', now() - interval '9 hours', now() - interval '1 hour');
`

export function databaseUrl(): string {
  const url = process.env.TEST_DATABASE_URL
  if (!url) throw new Error('TEST_DATABASE_URL is not set (see docs/TESTING.md)')
  return url
}

export class Db {
  constructor(private client: pg.Client) {}

  static async open(): Promise<Db> {
    const client = new pg.Client({ connectionString: databaseUrl(), ssl: process.env.TEST_DATABASE_SSL === 'true' ? { rejectUnauthorized: false } : undefined })
    await client.connect()
    return new Db(client)
  }

  close() {
    return this.client.end()
  }

  async begin() {
    await this.client.query('begin')
    await this.client.query(WORLD)
  }

  async rollback() {
    await this.client.query('rollback')
  }

  /** Run as a signed-in user (RLS applies). */
  async as(userId: string) {
    await this.client.query('reset role')
    await this.client.query('set local role authenticated')
    await this.client.query(`select set_config('request.jwt.claims', $1, true)`, [
      JSON.stringify({ sub: userId, role: 'authenticated' }),
    ])
  }

  /** Run as the public anon role (no sign-in). */
  async asAnon() {
    await this.client.query('reset role')
    await this.client.query('set local role anon')
    await this.client.query(`select set_config('request.jwt.claims', '{"role":"anon"}', true)`)
  }

  /** Supabase blocks plain SQL deletes on storage.objects unless this is set; policies still apply. */
  async allowStorageDelete() {
    await this.client.query(`select set_config('storage.allow_delete_query', 'true', true)`)
  }

  /** Back to the privileged role, for fixtures and checking results. */
  async asAdmin() {
    await this.client.query('reset role')
    await this.client.query(`select set_config('request.jwt.claims', '', true)`)
  }

  async rows<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
    return (await this.client.query(sql, params)).rows as T[]
  }

  /** Rows touched by an insert/update/delete (0 means RLS hid every row). */
  async affected(sql: string, params: unknown[] = []): Promise<number> {
    return (await this.client.query(sql, params)).rowCount ?? 0
  }

  /** Expect the statement to fail; returns the Postgres error code. The transaction survives. */
  async errorCode(sql: string, params: unknown[] = []): Promise<string | undefined> {
    await this.client.query('savepoint t')
    try {
      await this.client.query(sql, params)
      await this.client.query('release savepoint t')
      return undefined
    } catch (e) {
      await this.client.query('rollback to savepoint t')
      return (e as { code?: string }).code
    }
  }
}
