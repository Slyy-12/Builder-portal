import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { Db, ID } from './helpers'

let db: Db
beforeAll(async () => { db = await Db.open() })
afterAll(async () => { await db.close() })
beforeEach(async () => { await db.begin() })
afterEach(async () => { await db.rollback() })

const R = { a: '00000000-0000-4000-f000-000000000001', b: '00000000-0000-4000-f000-000000000002', staff2: '00000000-0000-4000-f000-000000000003' }
const I = { a: '00000000-0000-4000-f100-000000000001', b: '00000000-0000-4000-f100-000000000002', mine2: '00000000-0000-4000-f100-000000000003' }

async function fixtures() {
  await db.asAdmin()
  await db.affected(`insert into public.site_reports (id,org_id,project_id,author_id,report_date,work_done) values
    ('${R.a}','${ID.orgA}','${ID.projA1}','${ID.staffA}','2027-01-05','Poured slab'),
    ('${R.staff2}','${ID.orgA}','${ID.projA1}','${ID.staff2A}','2027-01-05','Formwork'),
    ('${R.b}','${ID.orgB}','${ID.projB1}','${ID.staffB}','2027-01-05','Org B work')`)
  await db.affected(`insert into public.issues (id,org_id,project_id,reporter_id,title) values
    ('${I.a}','${ID.orgA}','${ID.projA1}','${ID.staffA}','Cracked block'),
    ('${I.mine2}','${ID.orgA}','${ID.projA2}','${ID.staff2A}','Missing gate'),
    ('${I.b}','${ID.orgB}','${ID.projB1}','${ID.staffB}','Org B issue')`)
}
const newReport = (author: string, org = ID.orgA, project = ID.projA1) =>
  `insert into public.site_reports (org_id,project_id,author_id,report_date,work_done) values ('${org}','${project}','${author}','2027-01-06','Did work')`
const newIssue = (reporter: string, org = ID.orgA, project = ID.projA1, extra = '') =>
  `insert into public.issues (org_id,project_id,reporter_id,title${extra ? ',' + extra.split('|')[0] : ''}) values ('${org}','${project}','${reporter}','Leak'${extra ? ',' + extra.split('|')[1] : ''})`

describe('anon', () => {
  it.each(['site_reports', 'issues', 'team_directory'])('cannot read %s', async (t) => {
    await db.asAnon()
    expect(await db.errorCode(`select * from public.${t}`)).toBe('42501')
  })
})

describe('team_directory', () => {
  it('allow: staff see colleagues’ names in their org only (and no phone column)', async () => {
    await db.as(ID.staffA)
    const rows = await db.rows<Record<string, unknown>>('select * from public.team_directory')
    const ids = rows.map((r) => r.user_id)
    expect(ids).toContain(ID.staff2A)
    expect(ids).toContain(ID.ownerA)
    expect(ids).not.toContain(ID.staffB)
    expect(ids).not.toContain(ID.clientA)
    expect(Object.keys(rows[0]).sort()).toEqual(['full_name', 'org_id', 'role', 'user_id'])
  })
  it('deny: clients and outsiders see nobody', async () => {
    for (const u of [ID.clientA, ID.nobody]) {
      await db.as(u)
      expect(await db.rows('select * from public.team_directory')).toEqual([])
    }
  })
})

describe('site_reports', () => {
  it('select allow: staff see all reports in their org', async () => {
    await fixtures()
    await db.as(ID.staffA)
    expect((await db.rows<{ id: string }>('select id from public.site_reports')).map((r) => r.id).sort()).toEqual([R.a, R.staff2].sort())
  })
  it('select deny: clients, outsiders and other orgs', async () => {
    await fixtures()
    for (const u of [ID.clientA, ID.nobody]) {
      await db.as(u)
      expect(await db.rows('select id from public.site_reports')).toEqual([])
    }
    await db.as(ID.staffB)
    expect((await db.rows<{ id: string }>('select id from public.site_reports')).map((r) => r.id)).toEqual([R.b])
  })
  it('insert allow: staff write their own report', async () => {
    await db.as(ID.staffA)
    expect(await db.affected(newReport(ID.staffA))).toBe(1)
  })
  it('insert deny: as someone else, as a client, into another org or onto another org’s project', async () => {
    await db.as(ID.staffA)
    expect(await db.errorCode(newReport(ID.staff2A))).toBe('42501')
    expect(await db.errorCode(newReport(ID.staffA, ID.orgB, ID.projB1))).toBe('42501')
    expect(await db.errorCode(newReport(ID.staffA, ID.orgA, ID.projB1))).toBeDefined()
    await db.as(ID.clientA)
    expect(await db.errorCode(newReport(ID.clientA))).toBe('42501')
  })
  it('update allow: author edits their own; a manager edits anyone’s', async () => {
    await fixtures()
    await db.as(ID.staffA)
    expect(await db.affected(`update public.site_reports set work_done='Poured slab, 40m2' where id='${R.a}'`)).toBe(1)
    await db.as(ID.supA)
    expect(await db.affected(`update public.site_reports set weather='Rain' where id='${R.a}'`)).toBe(1)
  })
  it('update deny: other staff, clients, other orgs; cannot change author or project', async () => {
    await fixtures()
    for (const u of [ID.staff2A, ID.clientA, ID.ownerB]) {
      await db.as(u)
      expect(await db.affected(`update public.site_reports set work_done='x' where id='${R.a}'`)).toBe(0)
    }
    await db.as(ID.staffA)
    expect(await db.errorCode(`update public.site_reports set author_id='${ID.staff2A}' where id='${R.a}'`)).toBe('42501')
    expect(await db.errorCode(`update public.site_reports set project_id='${ID.projA2}' where id='${R.a}'`)).toBe('42501')
  })
  it('delete allow: manager; deny: the author, other staff, other orgs', async () => {
    await fixtures()
    for (const u of [ID.staffA, ID.staff2A, ID.ownerB]) {
      await db.as(u)
      expect(await db.affected(`delete from public.site_reports where id='${R.a}'`)).toBe(0)
    }
    await db.as(ID.supA)
    expect(await db.affected(`delete from public.site_reports where id='${R.a}'`)).toBe(1)
  })
  it('a report must say what work was done', async () => {
    await db.asAdmin()
    expect(await db.errorCode(`insert into public.site_reports (org_id,project_id,author_id,report_date,work_done) values ('${ID.orgA}','${ID.projA1}','${ID.staffA}','2027-01-06','  ')`)).toBe('23514')
  })
})

describe('issues', () => {
  it('select allow / deny', async () => {
    await fixtures()
    await db.as(ID.staffA)
    expect((await db.rows('select id from public.issues')).length).toBe(2)
    for (const u of [ID.clientA, ID.nobody]) {
      await db.as(u)
      expect(await db.rows('select id from public.issues')).toEqual([])
    }
    await db.as(ID.staffB)
    expect((await db.rows<{ id: string }>('select id from public.issues')).map((r) => r.id)).toEqual([I.b])
  })
  it('insert allow: staff report an issue; it starts open, unassigned, medium', async () => {
    await db.as(ID.staffA)
    expect(await db.affected(newIssue(ID.staffA))).toBe(1)
    await db.asAdmin()
    const [row] = await db.rows<{ status: string; severity: string; assigned_to: string | null }>(`select status, severity, assigned_to from public.issues where org_id='${ID.orgA}' and title='Leak'`)
    expect(row).toEqual({ status: 'open', severity: 'medium', assigned_to: null })
  })
  it('insert deny: as someone else, as a client, other org, or pre-setting status/assignee', async () => {
    await db.as(ID.staffA)
    expect(await db.errorCode(newIssue(ID.staff2A))).toBe('42501')
    expect(await db.errorCode(newIssue(ID.staffA, ID.orgB, ID.projB1))).toBe('42501')
    expect(await db.errorCode(newIssue(ID.staffA, ID.orgA, ID.projA1, "status|'resolved'"))).toBe('42501')
    expect(await db.errorCode(newIssue(ID.staffA, ID.orgA, ID.projA1, `assigned_to|'${ID.staffA}'`))).toBe('42501')
    await db.as(ID.clientA)
    expect(await db.errorCode(newIssue(ID.clientA))).toBe('42501')
  })
  it('update allow: the reporter edits while open; a manager any time', async () => {
    await fixtures()
    await db.as(ID.staffA)
    expect(await db.affected(`update public.issues set title='Cracked block (north wall)', severity='high' where id='${I.a}'`)).toBe(1)
    await db.as(ID.supA)
    expect(await db.affected(`update public.issues set description='Needs engineer' where id='${I.a}'`)).toBe(1)
  })
  it('update deny: other staff, clients, other orgs; status/assignee never writable directly', async () => {
    await fixtures()
    for (const u of [ID.staff2A, ID.clientA, ID.ownerB]) {
      await db.as(u)
      expect(await db.affected(`update public.issues set title='x' where id='${I.a}'`)).toBe(0)
    }
    for (const u of [ID.staffA, ID.supA, ID.ownerA]) {
      await db.as(u)
      expect(await db.errorCode(`update public.issues set status='resolved' where id='${I.a}'`)).toBe('42501')
      expect(await db.errorCode(`update public.issues set assigned_to='${u}' where id='${I.a}'`)).toBe('42501')
    }
  })
  it('update deny: the reporter cannot edit once it is in progress', async () => {
    await fixtures()
    await db.as(ID.supA)
    await db.rows(`select * from public.set_issue_status('${I.a}','in_progress')`)
    await db.as(ID.staffA)
    expect(await db.affected(`update public.issues set title='sneaky' where id='${I.a}'`)).toBe(0)
  })
  it('delete allow: manager; deny: reporter, other staff, other orgs', async () => {
    await fixtures()
    for (const u of [ID.staffA, ID.staff2A, ID.ownerB]) {
      await db.as(u)
      expect(await db.affected(`delete from public.issues where id='${I.a}'`)).toBe(0)
    }
    await db.as(ID.supA)
    expect(await db.affected(`delete from public.issues where id='${I.a}'`)).toBe(1)
  })
})

describe('assign_issue / set_issue_status', () => {
  it('allow: a manager assigns and unassigns', async () => {
    await fixtures()
    await db.as(ID.supA)
    expect((await db.rows<{ assigned_to: string }>(`select * from public.assign_issue('${I.a}','${ID.staff2A}')`))[0].assigned_to).toBe(ID.staff2A)
    expect((await db.rows<{ assigned_to: string | null }>(`select * from public.assign_issue('${I.a}', null)`))[0].assigned_to).toBeNull()
  })
  it('deny: staff cannot assign; assignee must be staff of the same org; unknown ids', async () => {
    await fixtures()
    await db.as(ID.staffA)
    expect(await db.errorCode(`select * from public.assign_issue('${I.a}','${ID.staffA}')`)).toBe('42501')
    await db.as(ID.supA)
    expect(await db.errorCode(`select * from public.assign_issue('${I.a}','${ID.clientA}')`)).toBe('23503')
    expect(await db.errorCode(`select * from public.assign_issue('${I.a}','${ID.staffB}')`)).toBe('23503')
    expect(await db.errorCode(`select * from public.assign_issue('${I.b}','${ID.staff2A}')`)).toBe('42501')
    expect(await db.errorCode(`select * from public.assign_issue('99999999-9999-4999-a999-999999999999','${ID.staff2A}')`)).toBe('42501')
  })
  it('status allow: a manager, or the assignee, can move it; resolving stamps the time', async () => {
    await fixtures()
    await db.as(ID.supA)
    await db.rows(`select * from public.assign_issue('${I.a}','${ID.staff2A}')`)
    await db.as(ID.staff2A)
    const [r] = await db.rows<{ status: string; resolved_at: string | null }>(`select * from public.set_issue_status('${I.a}','resolved')`)
    expect(r.status).toBe('resolved')
    expect(r.resolved_at).not.toBeNull()
    await db.as(ID.supA)
    const [o] = await db.rows<{ status: string; resolved_at: string | null }>(`select * from public.set_issue_status('${I.a}','open')`)
    expect(o).toMatchObject({ status: 'open', resolved_at: null })
  })
  it('status deny: reporter who is not assigned, other staff, clients, other orgs, bad values', async () => {
    await fixtures()
    for (const u of [ID.staffA, ID.staff2A, ID.clientA, ID.ownerB]) {
      await db.as(u)
      expect(await db.errorCode(`select * from public.set_issue_status('${I.a}','resolved')`)).toBe('42501')
    }
    await db.as(ID.supA)
    expect(await db.errorCode(`select * from public.set_issue_status('${I.a}','banana')`)).toBe('22023')
  })
  it('anon cannot call either', async () => {
    await db.asAnon()
    expect(await db.errorCode(`select * from public.set_issue_status('${I.a}','open')`)).toBe('42501')
    expect(await db.errorCode(`select * from public.assign_issue('${I.a}', null)`)).toBe('42501')
  })
  it('issue changes are audited with who made them', async () => {
    await fixtures()
    await db.as(ID.supA)
    await db.rows(`select * from public.assign_issue('${I.a}','${ID.staff2A}')`)
    await db.rows(`select * from public.set_issue_status('${I.a}','in_progress')`)
    await db.asAdmin()
    const rows = await db.rows<{ action: string; actor_id: string | null }>(`select action, actor_id from public.audit_log where table_name='issues' and record_id='${I.a}' order by id`)
    expect(rows.map((r) => r.action)).toEqual(['INSERT', 'UPDATE', 'UPDATE'])
    expect(rows[1].actor_id).toBe(ID.supA)
    await db.as(ID.staffA)
    expect(await db.rows(`select id from public.audit_log where table_name='issues'`)).toEqual([])
    await db.as(ID.supA)
    expect((await db.rows(`select id from public.audit_log where table_name='issues'`)).length).toBeGreaterThan(0)
  })
})
