import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { Db, ID } from './helpers'

let db: Db
beforeAll(async () => { db = await Db.open() })
afterAll(async () => { await db.close() })
beforeEach(async () => { await db.begin() })
afterEach(async () => { await db.rollback() })

const ins = (project: string, org: string, pos: number, extra = '') =>
  `insert into public.project_stages (org_id,project_id,name,position,planned_start,planned_end${extra ? ',' + extra.split('|')[0] : ''})
   values ('${org}','${project}','Stage ${pos}',${pos},current_date,current_date+5${extra ? ',' + extra.split('|')[1] : ''})`

/** Give project A1 two stages (as admin) so read tests have something to see. */
async function withStages() {
  await db.asAdmin()
  await db.affected(ins(ID.projA1, ID.orgA, 1))
  await db.affected(ins(ID.projA1, ID.orgA, 2))
  await db.affected(ins(ID.projA2, ID.orgA, 1))
  await db.affected(ins(ID.projB1, ID.orgB, 1))
}

describe('anon', () => {
  it.each(['stage_templates', 'project_stages', 'project_stages_status'])('cannot read %s', async (t) => {
    await db.asAnon()
    expect(await db.errorCode(`select * from public.${t}`)).toBe('42501')
  })
  it('cannot call apply_stage_templates', async () => {
    await db.asAnon()
    expect(await db.errorCode(`select public.apply_stage_templates('${ID.projA1}')`)).toBe('42501')
  })
})

describe('stage_templates', () => {
  it('every new org gets the 7 placeholder stages', async () => {
    await db.asAdmin()
    const rows = await db.rows<{ name: string }>(`select name from public.stage_templates where org_id='${ID.orgA}' order by position`)
    expect(rows.map((r) => r.name)).toEqual(['Site start', 'Slab', 'Frame', 'Lock-up', 'Fit-off', 'Practical completion', 'Handover'])
  })
  it('select allow: staff read their org’s templates', async () => {
    await db.as(ID.staffA)
    expect((await db.rows('select id from public.stage_templates')).length).toBe(7)
  })
  it('select deny: clients, outsiders see none; other orgs see only their own', async () => {
    for (const u of [ID.clientA, ID.nobody]) {
      await db.as(u)
      expect(await db.rows('select id from public.stage_templates')).toEqual([])
    }
    await db.as(ID.staffB)
    expect(await db.rows(`select id from public.stage_templates where org_id='${ID.orgA}'`)).toEqual([])
  })
  it('insert allow: supervisor', async () => {
    await db.as(ID.supA)
    expect(await db.affected(`insert into public.stage_templates (org_id,name,position,default_duration_days) values ('${ID.orgA}','Landscaping',8,10)`)).toBe(1)
  })
  it('insert deny: staff, client, other org', async () => {
    for (const u of [ID.staffA, ID.clientA, ID.ownerB]) {
      await db.as(u)
      expect(await db.errorCode(`insert into public.stage_templates (org_id,name,position,default_duration_days) values ('${ID.orgA}','X',9,1)`)).toBe('42501')
    }
  })
  it('update allow: supervisor', async () => {
    await db.as(ID.supA)
    expect(await db.affected(`update public.stage_templates set default_duration_days=3 where org_id='${ID.orgA}' and position=1`)).toBe(1)
  })
  it('update deny: staff, other org', async () => {
    for (const u of [ID.staffA, ID.ownerB]) {
      await db.as(u)
      expect(await db.affected(`update public.stage_templates set default_duration_days=3 where org_id='${ID.orgA}'`)).toBe(0)
    }
  })
  it('delete allow: supervisor; deny: staff', async () => {
    await db.as(ID.staffA)
    expect(await db.affected(`delete from public.stage_templates where org_id='${ID.orgA}' and position=7`)).toBe(0)
    await db.as(ID.supA)
    expect(await db.affected(`delete from public.stage_templates where org_id='${ID.orgA}' and position=7`)).toBe(1)
  })
})

describe('project_stages', () => {
  it('select allow: staff see every stage in their org', async () => {
    await withStages()
    await db.as(ID.staffA)
    expect((await db.rows('select id from public.project_stages')).length).toBe(3)
  })
  it('select allow: a client sees only stages of their linked project', async () => {
    await withStages()
    await db.as(ID.clientA)
    const rows = await db.rows<{ project_id: string }>('select project_id from public.project_stages')
    expect(rows.length).toBe(2)
    expect(rows.every((r) => r.project_id === ID.projA1)).toBe(true)
  })
  it('select deny: unlinked client, outsider; other orgs see only their own', async () => {
    await withStages()
    for (const u of [ID.client2A, ID.nobody]) {
      await db.as(u)
      expect(await db.rows('select id from public.project_stages')).toEqual([])
    }
    await db.as(ID.staffB)
    expect((await db.rows('select project_id from public.project_stages')).map((r: { project_id: string }) => r.project_id)).toEqual([ID.projB1])
  })
  it('insert allow: supervisor', async () => {
    await db.as(ID.supA)
    expect(await db.affected(ins(ID.projA1, ID.orgA, 1))).toBe(1)
  })
  it('insert deny: staff, client, other org; and not onto another org’s project', async () => {
    for (const u of [ID.staffA, ID.clientA, ID.ownerB]) {
      await db.as(u)
      expect(await db.errorCode(ins(ID.projA1, ID.orgA, 1))).toBe('42501')
    }
    await db.as(ID.supA)
    expect(await db.errorCode(ins(ID.projB1, ID.orgA, 1))).toBeDefined()
  })
  it('update allow: supervisor records actuals', async () => {
    await withStages()
    await db.as(ID.supA)
    expect(await db.affected(`update public.project_stages set actual_start=current_date where project_id='${ID.projA1}' and position=1`)).toBe(1)
  })
  it('update deny: staff, client, other org', async () => {
    await withStages()
    for (const u of [ID.staffA, ID.clientA, ID.ownerB]) {
      await db.as(u)
      expect(await db.affected(`update public.project_stages set actual_start=current_date where project_id='${ID.projA1}'`)).toBe(0)
    }
  })
  it('delete allow: supervisor; deny: staff, client, other org', async () => {
    await withStages()
    for (const u of [ID.staffA, ID.clientA, ID.ownerB]) {
      await db.as(u)
      expect(await db.affected(`delete from public.project_stages where project_id='${ID.projA1}'`)).toBe(0)
    }
    await db.as(ID.supA)
    expect(await db.affected(`delete from public.project_stages where project_id='${ID.projA1}'`)).toBe(2)
  })
  it('data rules: end >= start, finishing needs a start, unique position per project', async () => {
    await db.asAdmin()
    expect(await db.errorCode(`insert into public.project_stages (org_id,project_id,name,position,planned_start,planned_end) values ('${ID.orgA}','${ID.projA1}','x',1,current_date,current_date-1)`)).toBe('23514')
    expect(await db.errorCode(`insert into public.project_stages (org_id,project_id,name,position,planned_start,planned_end,actual_end) values ('${ID.orgA}','${ID.projA1}','x',1,current_date,current_date+1,current_date)`)).toBe('23514')
    await db.affected(ins(ID.projA1, ID.orgA, 1))
    await db.affected(ins(ID.projA1, ID.orgA, 1))
    expect(await db.errorCode('set constraints all immediate')).toBe('23505')
  })
})

describe('stage_status rules', () => {
  const s = async (a: string, b: string, c: string | null, d: string | null, today: string) =>
    (await db.rows<{ s: string }>(`select public.stage_status($1::date,$2::date,$3::date,$4::date,$5::date) s`, [a, b, c, d, today]))[0].s
  it('finished on or before the planned end is on_time; after is delayed', async () => {
    expect(await s('2027-01-01', '2027-01-10', '2027-01-01', '2027-01-10', '2027-03-01')).toBe('on_time')
    expect(await s('2027-01-01', '2027-01-10', '2027-01-01', '2027-01-11', '2027-03-01')).toBe('delayed')
  })
  it('unfinished past its planned end is delayed', async () => {
    expect(await s('2027-01-01', '2027-01-10', '2027-01-01', null, '2027-01-11')).toBe('delayed')
  })
  it('not started after its planned start is at_risk', async () => {
    expect(await s('2027-01-05', '2027-01-30', null, null, '2027-01-06')).toBe('at_risk')
  })
  it('planned end within 2 days and not finished is at_risk; 3 days out is on_time', async () => {
    expect(await s('2027-01-01', '2027-01-10', '2027-01-01', null, '2027-01-08')).toBe('at_risk')
    expect(await s('2027-01-01', '2027-01-10', '2027-01-01', null, '2027-01-07')).toBe('on_time')
  })
  it('future stage not yet started is on_time', async () => {
    expect(await s('2027-02-01', '2027-02-10', null, null, '2027-01-01')).toBe('on_time')
  })
  it('the view carries the computed status and obeys RLS', async () => {
    await withStages()
    await db.as(ID.clientA)
    const rows = await db.rows<{ status: string; project_id: string }>('select status, project_id from public.project_stages_status')
    expect(rows.length).toBe(2)
    expect(rows.every((r) => ['on_time', 'at_risk', 'delayed'].includes(r.status) && r.project_id === ID.projA1)).toBe(true)
    await db.as(ID.client2A)
    expect(await db.rows('select status from public.project_stages_status')).toEqual([])
  })
})

describe('apply_stage_templates', () => {
  it('allow: a manager builds back-to-back stages from the org templates', async () => {
    await db.asAdmin()
    await db.affected(`update public.projects set start_date='2027-02-01' where id='${ID.projA1}'`)
    await db.as(ID.supA)
    expect((await db.rows<{ n: number }>(`select public.apply_stage_templates('${ID.projA1}') n`))[0].n).toBe(7)
    const rows = await db.rows<{ name: string; planned_start: string; planned_end: string }>(
      `select name, planned_start::text, planned_end::text from public.project_stages where project_id='${ID.projA1}' order by position`)
    expect(rows[0]).toMatchObject({ name: 'Site start', planned_start: '2027-02-01', planned_end: '2027-02-07' })
    expect(rows[1]).toMatchObject({ name: 'Slab', planned_start: '2027-02-08', planned_end: '2027-02-21' })
    expect(rows.length).toBe(7)
  })
  it('deny: staff, clients, other orgs, and unknown projects', async () => {
    for (const u of [ID.staffA, ID.clientA, ID.ownerB]) {
      await db.as(u)
      expect(await db.errorCode(`select public.apply_stage_templates('${ID.projA1}')`)).toBe('42501')
    }
    await db.as(ID.supA)
    expect(await db.errorCode(`select public.apply_stage_templates('${ID.projB1}')`)).toBe('42501')
    expect(await db.errorCode(`select public.apply_stage_templates('99999999-9999-4999-a999-999999999999')`)).toBe('42501')
  })
  it('deny: cannot apply twice', async () => {
    await db.as(ID.supA)
    await db.rows(`select public.apply_stage_templates('${ID.projA1}')`)
    expect(await db.errorCode(`select public.apply_stage_templates('${ID.projA1}')`)).toBe('23505')
  })
})
