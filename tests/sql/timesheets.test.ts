import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { Db, ID } from './helpers'

let db: Db
beforeAll(async () => { db = await Db.open() })
afterAll(async () => { await db.close() })
beforeEach(async () => { await db.begin() })
afterEach(async () => { await db.rollback() })

const ids = (rows: { id: string }[]) => rows.map((r) => r.id).sort()

describe('timesheets policies', () => {
  it('select allow: staff see their own; managers see the whole org', async () => {
    await db.as(ID.staffA)
    expect(ids(await db.rows('select id from public.timesheets'))).toEqual([ID.tsStaffA])
    await db.as(ID.supA)
    expect(ids(await db.rows('select id from public.timesheets'))).toEqual([ID.tsStaffA, ID.tsStaff2A].sort())
  })
  it('select deny: staff cannot see colleagues, clients and other orgs see none', async () => {
    await db.as(ID.staffA)
    expect(await db.rows(`select id from public.timesheets where user_id='${ID.staff2A}'`)).toEqual([])
    await db.as(ID.clientA)
    expect(await db.rows('select id from public.timesheets')).toEqual([])
    await db.as(ID.ownerB)
    expect(ids(await db.rows('select id from public.timesheets'))).toEqual([ID.tsStaffB])
  })
  it('insert allow: a manager can add a missed shift for someone in their org', async () => {
    await db.as(ID.supA)
    expect(await db.affected(`insert into public.timesheets (org_id,user_id,location_kind,sign_on_at,sign_off_at) values ('${ID.orgA}','${ID.staffA}','office_other', now() - interval '30 hours', now() - interval '29 hours')`)).toBe(1)
  })
  it('insert deny: staff cannot write timesheets directly (they must use sign_on)', async () => {
    await db.as(ID.staffA)
    expect(await db.errorCode(`insert into public.timesheets (org_id,user_id,location_kind) values ('${ID.orgA}','${ID.staffA}','office_other')`)).toBe('42501')
  })
  it('insert deny: managers cannot add shifts for another org or for someone outside the org', async () => {
    await db.as(ID.supA)
    expect(await db.errorCode(`insert into public.timesheets (org_id,user_id,location_kind) values ('${ID.orgB}','${ID.staffB}','office_other')`)).toBe('42501')
    expect(await db.errorCode(`insert into public.timesheets (org_id,user_id,location_kind) values ('${ID.orgA}','${ID.staffB}','office_other')`)).toBe('42501')
  })
  it('update allow: supervisor corrects a shift', async () => {
    await db.as(ID.supA)
    expect(await db.affected(`update public.timesheets set notes='fixed' where id='${ID.tsStaffA}'`)).toBe(1)
  })
  it('update deny: staff cannot edit their own shift; other orgs cannot touch it', async () => {
    await db.as(ID.staffA)
    expect(await db.affected(`update public.timesheets set notes='mine' where id='${ID.tsStaffA}'`)).toBe(0)
    await db.as(ID.ownerB)
    expect(await db.affected(`update public.timesheets set notes='x' where id='${ID.tsStaffA}'`)).toBe(0)
  })
  it('delete allow: owner', async () => {
    await db.as(ID.ownerA)
    expect(await db.affected(`delete from public.timesheets where id='${ID.tsStaffA}'`)).toBe(1)
  })
  it('delete deny: supervisor, staff, other org', async () => {
    for (const u of [ID.supA, ID.staffA, ID.ownerB]) {
      await db.as(u)
      expect(await db.affected(`delete from public.timesheets where id='${ID.tsStaffA}'`)).toBe(0)
    }
  })
  it('a project shift must name a project, and "Office / other" must not', async () => {
    await db.asAdmin()
    expect(await db.errorCode(`insert into public.timesheets (org_id,user_id,location_kind) values ('${ID.orgA}','${ID.staffA}','project')`)).toBe('23514')
    expect(await db.errorCode(`insert into public.timesheets (org_id,user_id,project_id,location_kind) values ('${ID.orgA}','${ID.staffA}','${ID.projA1}','office_other')`)).toBe('23514')
  })
  it('a project must belong to the same org as the shift', async () => {
    await db.asAdmin()
    expect(await db.errorCode(`insert into public.timesheets (org_id,user_id,project_id,location_kind) values ('${ID.orgA}','${ID.staffA}','${ID.projB1}','project')`)).toBe('23503')
  })
  it('sign-off must be after sign-on', async () => {
    await db.asAdmin()
    expect(await db.errorCode(`update public.timesheets set sign_off_at = sign_on_at - interval '1 minute' where id='${ID.tsStaffA}'`)).toBe('23514')
  })
})

describe('sign_on / sign_off', () => {
  it('allow: staff sign on to a project, then off', async () => {
    await db.as(ID.staffA)
    const [on] = await db.rows<{ project_id: string; location_kind: string; sign_off_at: string | null }>(`select * from public.sign_on('${ID.orgA}','${ID.projA1}','arrived')`)
    expect(on.project_id).toBe(ID.projA1)
    expect(on.location_kind).toBe('project')
    expect(on.sign_off_at).toBeNull()
    const [off] = await db.rows<{ sign_off_at: string | null; notes: string }>(`select * from public.sign_off('done')`)
    expect(off.sign_off_at).not.toBeNull()
    expect(off.notes).toBe('done')
  })
  it('allow: "Office / other" needs no project', async () => {
    await db.as(ID.supA)
    const [on] = await db.rows<{ project_id: string | null; location_kind: string }>(`select * from public.sign_on('${ID.orgA}')`)
    expect(on.project_id).toBeNull()
    expect(on.location_kind).toBe('office_other')
  })
  it('the server sets the sign-on time (not the caller)', async () => {
    await db.as(ID.staffA)
    const [on] = await db.rows<{ drift: number }>(`select extract(epoch from (now() - (public.sign_on('${ID.orgA}')).sign_on_at)) as drift`)
    expect(Math.abs(on.drift)).toBeLessThan(5)
  })
  it('deny: only one open shift per person', async () => {
    await db.as(ID.staffA)
    await db.rows(`select * from public.sign_on('${ID.orgA}')`)
    expect(await db.errorCode(`select * from public.sign_on('${ID.orgA}','${ID.projA1}')`)).toBe('23505')
    await db.asAdmin()
    expect(await db.errorCode(`insert into public.timesheets (org_id,user_id,location_kind) values ('${ID.orgA}','${ID.staffA}','office_other')`)).toBe('23505')
  })
  it('deny: clients and people outside the org cannot sign on', async () => {
    for (const u of [ID.clientA, ID.nobody, ID.staffB]) {
      await db.as(u)
      expect(await db.errorCode(`select * from public.sign_on('${ID.orgA}')`)).toBe('42501')
    }
  })
  it('deny: cannot sign on to another org’s project', async () => {
    await db.as(ID.staffA)
    expect(await db.errorCode(`select * from public.sign_on('${ID.orgA}','${ID.projB1}')`)).toBe('23503')
  })
  it('deny: sign_off with no open shift; cannot close someone else’s shift', async () => {
    await db.as(ID.staffA)
    expect(await db.errorCode(`select * from public.sign_off()`)).toBe('P0002')
    await db.as(ID.staff2A)
    await db.rows(`select * from public.sign_on('${ID.orgA}')`)
    await db.as(ID.staffA)
    expect(await db.errorCode(`select * from public.sign_off()`)).toBe('P0002')
    await db.asAdmin()
    expect((await db.rows(`select id from public.timesheets where user_id='${ID.staff2A}' and sign_off_at is null`)).length).toBe(1)
  })
})

describe('audit_log', () => {
  it('records sign-on, sign-off and manager corrections with who did it', async () => {
    await db.as(ID.staffA)
    await db.rows(`select * from public.sign_on('${ID.orgA}')`)
    await db.rows(`select * from public.sign_off()`)
    await db.as(ID.supA)
    await db.affected(`update public.timesheets set notes='corrected' where id='${ID.tsStaffA}'`)
    await db.asAdmin()
    const rows = await db.rows<{ action: string; actor_id: string; table_name: string }>(
      `select action, actor_id, table_name from public.audit_log where org_id='${ID.orgA}' order by id`,
    )
    expect(rows.every((r) => r.table_name === 'timesheets')).toBe(true)
    const correction = rows[rows.length - 1]
    expect(correction.action).toBe('UPDATE')
    expect(correction.actor_id).toBe(ID.supA)
  })
  it('select allow: managers read their org’s log', async () => {
    await db.as(ID.staffA)
    await db.rows(`select * from public.sign_on('${ID.orgA}')`)
    await db.as(ID.supA)
    expect((await db.rows('select id from public.audit_log')).length).toBeGreaterThan(0)
  })
  it('select deny: staff, clients and other orgs see nothing', async () => {
    await db.as(ID.staffA)
    await db.rows(`select * from public.sign_on('${ID.orgA}')`)
    for (const u of [ID.staffA, ID.clientA, ID.ownerB]) {
      await db.as(u)
      expect(await db.rows(`select id from public.audit_log where org_id='${ID.orgA}'`)).toEqual([])
    }
  })
  it('nobody can write or change the log directly', async () => {
    for (const u of [ID.ownerA, ID.supA, ID.staffA]) {
      await db.as(u)
      expect(await db.errorCode(`insert into public.audit_log (org_id,table_name,action) values ('${ID.orgA}','timesheets','INSERT')`)).toBe('42501')
      expect(await db.errorCode(`update public.audit_log set table_name='x'`)).toBe('42501')
      expect(await db.errorCode(`delete from public.audit_log`)).toBe('42501')
    }
  })
})
