import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { Db, ID } from './helpers'

let db: Db
beforeAll(async () => { db = await Db.open() })
afterAll(async () => { await db.close() })
beforeEach(async () => { await db.begin() })
afterEach(async () => { await db.rollback() })

const L = {
  staff: '00000000-0000-4000-e000-000000000001',
  staff2: '00000000-0000-4000-e000-000000000002',
  sup: '00000000-0000-4000-e000-000000000003',
  owner: '00000000-0000-4000-e000-000000000004',
  orgB: '00000000-0000-4000-e000-000000000005',
}

async function fixtures() {
  await db.asAdmin()
  await db.affected(`insert into public.leave_requests (id,org_id,user_id,type,start_date,end_date) values
    ('${L.staff}','${ID.orgA}','${ID.staffA}','annual','2027-03-01','2027-03-05'),
    ('${L.staff2}','${ID.orgA}','${ID.staff2A}','sick','2027-03-02','2027-03-02'),
    ('${L.sup}','${ID.orgA}','${ID.supA}','annual','2027-04-01','2027-04-02'),
    ('${L.owner}','${ID.orgA}','${ID.ownerA}','annual','2027-05-01','2027-05-02'),
    ('${L.orgB}','${ID.orgB}','${ID.staffB}','annual','2027-03-01','2027-03-05')`)
}
const newReq = (user: string, org = ID.orgA, extra = '') =>
  `insert into public.leave_requests (org_id,user_id,type,start_date,end_date${extra ? ',' + extra.split('|')[0] : ''}) values ('${org}','${user}','annual','2027-06-01','2027-06-03'${extra ? ',' + extra.split('|')[1] : ''})`

describe('leave_requests policies', () => {
  it('anon cannot read', async () => {
    await db.asAnon()
    expect(await db.errorCode('select * from public.leave_requests')).toBe('42501')
  })
  it('select allow: staff see their own; managers see the org', async () => {
    await fixtures()
    await db.as(ID.staffA)
    expect((await db.rows<{ id: string }>('select id from public.leave_requests')).map((r) => r.id)).toEqual([L.staff])
    await db.as(ID.supA)
    expect((await db.rows('select id from public.leave_requests')).length).toBe(4)
  })
  it('select deny: colleagues, clients and other orgs', async () => {
    await fixtures()
    await db.as(ID.staffA)
    expect(await db.rows(`select id from public.leave_requests where id='${L.staff2}'`)).toEqual([])
    await db.as(ID.clientA)
    expect(await db.rows('select id from public.leave_requests')).toEqual([])
    await db.as(ID.ownerB)
    expect((await db.rows<{ id: string }>('select id from public.leave_requests')).map((r) => r.id)).toEqual([L.orgB])
  })
  it('insert allow: staff and supervisors request for themselves, always pending', async () => {
    for (const u of [ID.staffA, ID.supA]) {
      await db.as(u)
      expect(await db.affected(newReq(u))).toBe(1)
    }
    await db.asAdmin()
    expect((await db.rows<{ status: string }>(`select status from public.leave_requests where org_id='${ID.orgA}'`)).every((r) => r.status === 'pending')).toBe(true)
  })
  it('insert deny: for someone else, as a client, into another org', async () => {
    await db.as(ID.staffA)
    expect(await db.errorCode(newReq(ID.staff2A))).toBe('42501')
    await db.as(ID.clientA)
    expect(await db.errorCode(newReq(ID.clientA))).toBe('42501')
    await db.as(ID.staffA)
    expect(await db.errorCode(newReq(ID.staffA, ID.orgB))).toBe('42501')
  })
  it('insert deny: cannot pre-approve (status and decided_* are not writable)', async () => {
    await db.as(ID.staffA)
    expect(await db.errorCode(newReq(ID.staffA, ID.orgA, "status|'approved'"))).toBe('42501')
    expect(await db.errorCode(newReq(ID.staffA, ID.orgA, `decided_by|'${ID.ownerA}'`))).toBe('42501')
  })
  it('update allow: edit your own pending request', async () => {
    await fixtures()
    await db.as(ID.staffA)
    expect(await db.affected(`update public.leave_requests set reason='dentist' where id='${L.staff}'`)).toBe(1)
  })
  it('update deny: someone else’s request, even as a manager; setting your own status', async () => {
    await fixtures()
    await db.as(ID.supA)
    expect(await db.affected(`update public.leave_requests set reason='x' where id='${L.staff}'`)).toBe(0)
    await db.as(ID.staffA)
    expect(await db.errorCode(`update public.leave_requests set status='approved' where id='${L.staff}'`)).toBe('42501')
    expect(await db.errorCode(`update public.leave_requests set decided_by='${ID.staffA}' where id='${L.staff}'`)).toBe('42501')
  })
  it('update deny: once decided it is locked', async () => {
    await fixtures()
    await db.as(ID.supA)
    await db.rows(`select * from public.decide_leave('${L.staff}', true)`)
    await db.as(ID.staffA)
    expect(await db.affected(`update public.leave_requests set reason='changed my mind' where id='${L.staff}'`)).toBe(0)
  })
  it('delete allow: withdraw your own pending request', async () => {
    await fixtures()
    await db.as(ID.staffA)
    expect(await db.affected(`delete from public.leave_requests where id='${L.staff}'`)).toBe(1)
  })
  it('delete deny: others’ requests, managers, decided requests', async () => {
    await fixtures()
    await db.as(ID.staffA)
    expect(await db.affected(`delete from public.leave_requests where id='${L.staff2}'`)).toBe(0)
    await db.as(ID.ownerA)
    expect(await db.affected(`delete from public.leave_requests where id='${L.staff}'`)).toBe(0)
    await db.rows(`select * from public.decide_leave('${L.staff}', false)`)
    await db.as(ID.staffA)
    expect(await db.affected(`delete from public.leave_requests where id='${L.staff}'`)).toBe(0)
  })
  it('data rules: end date not before start; pending means no decider', async () => {
    await db.asAdmin()
    expect(await db.errorCode(`insert into public.leave_requests (org_id,user_id,type,start_date,end_date) values ('${ID.orgA}','${ID.staffA}','annual','2027-06-03','2027-06-01')`)).toBe('23514')
    expect(await db.errorCode(`insert into public.leave_requests (org_id,user_id,type,start_date,end_date,status) values ('${ID.orgA}','${ID.staffA}','annual','2027-06-01','2027-06-03','approved')`)).toBe('23514')
  })
})

describe('decide_leave', () => {
  it('allow: supervisor approves and declines; decider and time are recorded', async () => {
    await fixtures()
    await db.as(ID.supA)
    const [a] = await db.rows<{ status: string; decided_by: string; decided_at: string }>(`select * from public.decide_leave('${L.staff}', true)`)
    expect(a.status).toBe('approved')
    expect(a.decided_by).toBe(ID.supA)
    expect(a.decided_at).not.toBeNull()
    const [d] = await db.rows<{ status: string }>(`select * from public.decide_leave('${L.staff2}', false)`)
    expect(d.status).toBe('declined')
  })
  it('allow: an owner can decide their own request', async () => {
    await fixtures()
    await db.as(ID.ownerA)
    expect((await db.rows<{ status: string }>(`select * from public.decide_leave('${L.owner}', true)`))[0].status).toBe('approved')
  })
  it('deny: staff and clients cannot decide', async () => {
    await fixtures()
    for (const u of [ID.staffA, ID.staff2A, ID.clientA]) {
      await db.as(u)
      expect(await db.errorCode(`select * from public.decide_leave('${L.staff}', true)`)).toBe('42501')
    }
  })
  it('deny: a supervisor cannot decide their own request', async () => {
    await fixtures()
    await db.as(ID.supA)
    expect(await db.errorCode(`select * from public.decide_leave('${L.sup}', true)`)).toBe('42501')
  })
  it('deny: other orgs, unknown ids, and deciding twice', async () => {
    await fixtures()
    await db.as(ID.ownerB)
    expect(await db.errorCode(`select * from public.decide_leave('${L.staff}', true)`)).toBe('42501')
    await db.as(ID.supA)
    expect(await db.errorCode(`select * from public.decide_leave('${L.orgB}', true)`)).toBe('42501')
    expect(await db.errorCode(`select * from public.decide_leave('99999999-9999-4999-a999-999999999999', true)`)).toBe('42501')
    await db.rows(`select * from public.decide_leave('${L.staff}', true)`)
    expect(await db.errorCode(`select * from public.decide_leave('${L.staff}', false)`)).toBe('P0001')
  })
  it('anon cannot call it', async () => {
    await db.asAnon()
    expect(await db.errorCode(`select * from public.decide_leave('${L.staff}', true)`)).toBe('42501')
  })
})

describe('leave audit', () => {
  it('records the request, the decision and who made it; managers can read it, staff cannot', async () => {
    await fixtures()
    await db.as(ID.staffA)
    await db.affected(newReq(ID.staffA))
    await db.as(ID.supA)
    await db.rows(`select * from public.decide_leave('${L.staff}', true)`)
    await db.asAdmin()
    const rows = await db.rows<{ action: string; actor_id: string }>(
      `select action, actor_id from public.audit_log where table_name='leave_requests' and record_id='${L.staff}' order by id`)
    expect(rows.map((r) => r.action)).toEqual(['INSERT', 'UPDATE'])
    expect(rows[1].actor_id).toBe(ID.supA)
    await db.as(ID.staffA)
    expect(await db.rows(`select id from public.audit_log where table_name='leave_requests'`)).toEqual([])
    await db.as(ID.supA)
    expect((await db.rows(`select id from public.audit_log where table_name='leave_requests'`)).length).toBeGreaterThan(0)
  })
})
