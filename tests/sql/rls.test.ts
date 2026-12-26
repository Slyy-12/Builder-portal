import { afterAll, beforeAll, beforeEach, afterEach, describe, expect, it } from 'vitest'
import { Db, ID } from './helpers'

let db: Db
beforeAll(async () => { db = await Db.open() })
afterAll(async () => { await db.close() })
beforeEach(async () => { await db.begin() })
afterEach(async () => { await db.rollback() })

const ids = (rows: { id: string }[]) => rows.map((r) => r.id).sort()

describe('anon (not signed in)', () => {
  it.each(['orgs', 'profiles', 'memberships', 'projects', 'project_clients', 'timesheets', 'audit_log'])(
    'cannot read %s',
    async (table) => {
      await db.asAnon()
      expect(await db.errorCode(`select * from public.${table}`)).toBe('42501')
    },
  )
  it('cannot call sign_on or sign_off', async () => {
    await db.asAnon()
    expect(await db.errorCode(`select public.sign_on('${ID.orgA}')`)).toBe('42501')
    expect(await db.errorCode(`select public.sign_off()`)).toBe('42501')
  })
})

describe('orgs', () => {
  it('select allow: a member sees their own org', async () => {
    await db.as(ID.staffA)
    expect(ids(await db.rows('select id from public.orgs'))).toEqual([ID.orgA])
  })
  it('select deny: no membership means no orgs; other orgs stay hidden', async () => {
    await db.as(ID.nobody)
    expect(await db.rows('select id from public.orgs')).toEqual([])
  })
  it('update allow: owner renames their org', async () => {
    await db.as(ID.ownerA)
    expect(await db.affected(`update public.orgs set name='Renamed' where id='${ID.orgA}'`)).toBe(1)
  })
  it('update deny: supervisor cannot; owner cannot touch another org', async () => {
    await db.as(ID.supA)
    expect(await db.affected(`update public.orgs set name='x' where id='${ID.orgA}'`)).toBe(0)
    await db.as(ID.ownerA)
    expect(await db.affected(`update public.orgs set name='x' where id='${ID.orgB}'`)).toBe(0)
  })
  it('insert and delete are not granted to signed-in users', async () => {
    await db.as(ID.ownerA)
    expect(await db.errorCode(`insert into public.orgs (name) values ('new')`)).toBe('42501')
    expect(await db.errorCode(`delete from public.orgs where id='${ID.orgA}'`)).toBe('42501')
  })
})

describe('profiles', () => {
  it('select allow: own profile; managers see people in their org', async () => {
    await db.as(ID.staffA)
    expect(ids(await db.rows('select id from public.profiles'))).toEqual([ID.staffA])
    await db.as(ID.supA)
    const seen = ids(await db.rows('select id from public.profiles'))
    expect(seen).toContain(ID.staffA)
    expect(seen).toContain(ID.clientA)
  })
  it('select deny: staff cannot see colleagues; managers cannot see other orgs', async () => {
    await db.as(ID.staffA)
    expect(ids(await db.rows(`select id from public.profiles where id='${ID.staff2A}'`))).toEqual([])
    await db.as(ID.supA)
    expect(ids(await db.rows(`select id from public.profiles where id in ('${ID.staffB}','${ID.ownerB}')`))).toEqual([])
  })
  it('update allow: own name and phone', async () => {
    await db.as(ID.staffA)
    expect(await db.affected(`update public.profiles set full_name='Sam', phone='0400' where id='${ID.staffA}'`)).toBe(1)
  })
  it('update deny: someone else’s profile, even a manager’s; the id column', async () => {
    await db.as(ID.supA)
    expect(await db.affected(`update public.profiles set full_name='x' where id='${ID.staffA}'`)).toBe(0)
    await db.as(ID.staffA)
    expect(await db.errorCode(`update public.profiles set id='${ID.nobody}' where id='${ID.staffA}'`)).toBe('42501')
  })
  it('a profile row is created for each new user', async () => {
    await db.asAdmin()
    expect((await db.rows(`select id from public.profiles where id='${ID.staffA}'`)).length).toBe(1)
  })
})

describe('memberships', () => {
  it('select allow: own row; supervisor sees the whole org', async () => {
    await db.as(ID.staffA)
    expect(ids(await db.rows('select id from public.memberships')).length).toBe(1)
    await db.as(ID.supA)
    expect((await db.rows('select id from public.memberships')).length).toBe(6)
  })
  it('select deny: other orgs are invisible', async () => {
    await db.as(ID.supA)
    expect(await db.rows(`select id from public.memberships where org_id='${ID.orgB}'`)).toEqual([])
  })
  it('insert allow: owner adds a member', async () => {
    await db.as(ID.ownerA)
    expect(await db.affected(`insert into public.memberships (org_id,user_id,role) values ('${ID.orgA}','${ID.nobody}','staff')`)).toBe(1)
  })
  it('insert deny: supervisor, staff, and owners of other orgs cannot add members or self-promote', async () => {
    await db.as(ID.supA)
    expect(await db.errorCode(`insert into public.memberships (org_id,user_id,role) values ('${ID.orgA}','${ID.nobody}','staff')`)).toBe('42501')
    await db.as(ID.nobody)
    expect(await db.errorCode(`insert into public.memberships (org_id,user_id,role) values ('${ID.orgA}','${ID.nobody}','owner')`)).toBe('42501')
    await db.as(ID.ownerB)
    expect(await db.errorCode(`insert into public.memberships (org_id,user_id,role) values ('${ID.orgA}','${ID.nobody}','staff')`)).toBe('42501')
  })
  it('update allow: owner changes a role', async () => {
    await db.as(ID.ownerA)
    expect(await db.affected(`update public.memberships set role='supervisor' where user_id='${ID.staffA}'`)).toBe(1)
  })
  it('update deny: staff cannot promote themselves; supervisor cannot change roles', async () => {
    await db.as(ID.staffA)
    expect(await db.affected(`update public.memberships set role='owner' where user_id='${ID.staffA}'`)).toBe(0)
    await db.as(ID.supA)
    expect(await db.affected(`update public.memberships set role='owner' where user_id='${ID.staffA}'`)).toBe(0)
  })
  it('delete allow: owner removes a member', async () => {
    await db.as(ID.ownerA)
    expect(await db.affected(`delete from public.memberships where user_id='${ID.staff2A}'`)).toBe(1)
  })
  it('delete deny: staff, supervisor and other-org owner', async () => {
    for (const u of [ID.staffA, ID.supA, ID.ownerB]) {
      await db.as(u)
      expect(await db.affected(`delete from public.memberships where user_id='${ID.staff2A}'`)).toBe(0)
    }
  })
})

describe('projects', () => {
  it('select allow: staff see every project in their org', async () => {
    await db.as(ID.staffA)
    expect(ids(await db.rows('select id from public.projects'))).toEqual([ID.projA1, ID.projA2].sort())
  })
  it('select allow: a client sees only their linked project', async () => {
    await db.as(ID.clientA)
    expect(ids(await db.rows('select id from public.projects'))).toEqual([ID.projA1])
  })
  it('select deny: unlinked client, no-membership user and other-org staff see nothing of org A', async () => {
    for (const u of [ID.client2A, ID.nobody]) {
      await db.as(u)
      expect(await db.rows('select id from public.projects')).toEqual([])
    }
    await db.as(ID.staffB)
    expect(ids(await db.rows('select id from public.projects'))).toEqual([ID.projB1])
  })
  it('insert allow: supervisor and owner', async () => {
    for (const u of [ID.supA, ID.ownerA]) {
      await db.as(u)
      expect(await db.affected(`insert into public.projects (org_id,name) values ('${ID.orgA}','New')`)).toBe(1)
    }
  })
  it('insert deny: staff, client, and cross-org', async () => {
    for (const u of [ID.staffA, ID.clientA]) {
      await db.as(u)
      expect(await db.errorCode(`insert into public.projects (org_id,name) values ('${ID.orgA}','New')`)).toBe('42501')
    }
    await db.as(ID.supA)
    expect(await db.errorCode(`insert into public.projects (org_id,name) values ('${ID.orgB}','New')`)).toBe('42501')
  })
  it('update allow: supervisor', async () => {
    await db.as(ID.supA)
    expect(await db.affected(`update public.projects set status='on_hold' where id='${ID.projA1}'`)).toBe(1)
  })
  it('update deny: staff, client, other-org supervisor-level users; cannot move a project to another org', async () => {
    for (const u of [ID.staffA, ID.clientA, ID.ownerB]) {
      await db.as(u)
      expect(await db.affected(`update public.projects set status='on_hold' where id='${ID.projA1}'`)).toBe(0)
    }
    await db.as(ID.supA)
    expect(await db.errorCode(`update public.projects set org_id='${ID.orgB}' where id='${ID.projA2}'`)).toBe('42501')
  })
  it('delete allow: owner only', async () => {
    await db.as(ID.ownerA)
    expect(await db.affected(`delete from public.projects where id='${ID.projA2}'`)).toBe(1)
  })
  it('delete deny: supervisor, staff, other-org owner', async () => {
    for (const u of [ID.supA, ID.staffA, ID.ownerB]) {
      await db.as(u)
      expect(await db.affected(`delete from public.projects where id='${ID.projA2}'`)).toBe(0)
    }
  })
})

describe('project_clients', () => {
  it('select allow: a client sees their own link; managers see the org', async () => {
    await db.as(ID.clientA)
    expect((await db.rows('select * from public.project_clients')).length).toBe(1)
    await db.as(ID.supA)
    expect((await db.rows('select * from public.project_clients')).length).toBe(1)
  })
  it('select deny: other clients, staff and other orgs see none', async () => {
    for (const u of [ID.client2A, ID.staffA, ID.ownerB]) {
      await db.as(u)
      expect(await db.rows('select * from public.project_clients')).toEqual([])
    }
  })
  it('insert allow: manager links a client member', async () => {
    await db.as(ID.supA)
    expect(await db.affected(`insert into public.project_clients (project_id,org_id,user_id) values ('${ID.projA2}','${ID.orgA}','${ID.client2A}')`)).toBe(1)
  })
  it('insert deny: staff; linking a non-client; linking across orgs', async () => {
    await db.as(ID.staffA)
    expect(await db.errorCode(`insert into public.project_clients (project_id,org_id,user_id) values ('${ID.projA2}','${ID.orgA}','${ID.client2A}')`)).toBe('42501')
    await db.as(ID.supA)
    expect(await db.errorCode(`insert into public.project_clients (project_id,org_id,user_id) values ('${ID.projA2}','${ID.orgA}','${ID.staffA}')`)).toBe('42501')
    expect(await db.errorCode(`insert into public.project_clients (project_id,org_id,user_id) values ('${ID.projB1}','${ID.orgA}','${ID.client2A}')`)).toBeDefined()
  })
  it('update allow: manager re-points a link to another project', async () => {
    await db.as(ID.supA)
    expect(await db.affected(`update public.project_clients set project_id='${ID.projA2}' where user_id='${ID.clientA}'`)).toBe(1)
  })
  it('update deny: client and staff cannot move a link', async () => {
    for (const u of [ID.clientA, ID.staffA]) {
      await db.as(u)
      expect(await db.affected(`update public.project_clients set project_id='${ID.projA2}' where user_id='${ID.clientA}'`)).toBe(0)
    }
  })
  it('delete allow: manager unlinks', async () => {
    await db.as(ID.supA)
    expect(await db.affected(`delete from public.project_clients where user_id='${ID.clientA}'`)).toBe(1)
  })
  it('delete deny: the client themself, staff, other org', async () => {
    for (const u of [ID.clientA, ID.staffA, ID.ownerB]) {
      await db.as(u)
      expect(await db.affected(`delete from public.project_clients where user_id='${ID.clientA}'`)).toBe(0)
    }
  })
})
