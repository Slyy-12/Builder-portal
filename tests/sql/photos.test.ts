import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { Db, ID } from './helpers'

let db: Db
beforeAll(async () => { db = await Db.open() })
afterAll(async () => { await db.close() })
beforeEach(async () => { await db.begin() })
afterEach(async () => { await db.rollback() })

const R = { a: '00000000-0000-4000-f200-000000000001', b: '00000000-0000-4000-f200-000000000002' }
const I = { a: '00000000-0000-4000-f300-000000000001', b: '00000000-0000-4000-f300-000000000002' }
const P = { a1: '00000000-0000-4000-f400-000000000001', b: '00000000-0000-4000-f400-000000000002' }
const path = (org: string, proj: string, file: string) => `${org}/${proj}/${file}`

async function fixtures() {
  await db.asAdmin()
  await db.affected(`insert into public.site_reports (id,org_id,project_id,author_id,report_date,work_done) values
    ('${R.a}','${ID.orgA}','${ID.projA1}','${ID.staffA}','2027-01-05','Slab'), ('${R.b}','${ID.orgB}','${ID.projB1}','${ID.staffB}','2027-01-05','B work')`)
  // issue A: reported by staffA, assigned to staff2A
  await db.affected(`insert into public.issues (id,org_id,project_id,reporter_id,title,assigned_to) values
    ('${I.a}','${ID.orgA}','${ID.projA1}','${ID.staffA}','Crack','${ID.staff2A}'), ('${I.b}','${ID.orgB}','${ID.projB1}','${ID.staffB}','B issue',null)`)
  await db.affected(`insert into storage.objects (bucket_id,name) values
    ('site-photos','${path(ID.orgA, ID.projA1, 'seed-a.jpg')}'), ('site-photos','${path(ID.orgB, ID.projB1, 'seed-b.jpg')}')`)
  await db.affected(`insert into public.photos (id,org_id,project_id,report_id,storage_path,content_type,size_bytes,uploaded_by) values
    ('${P.a1}','${ID.orgA}','${ID.projA1}','${R.a}','${path(ID.orgA, ID.projA1, 'seed-a.jpg')}','image/jpeg',1000,'${ID.staffA}'),
    ('${P.b}','${ID.orgB}','${ID.projB1}','${R.b}','${path(ID.orgB, ID.projB1, 'seed-b.jpg')}','image/jpeg',1000,'${ID.staffB}')`)
}

const photo = (user: string, over: { org?: string; proj?: string; report?: string | null; issue?: string | null; file?: string; type?: string; size?: number; pathOverride?: string } = {}) => {
  const org = over.org ?? ID.orgA
  const proj = over.proj ?? ID.projA1
  const report = over.report === undefined ? R.a : over.report
  const issue = over.issue ?? null
  const p = over.pathOverride ?? path(org, proj, over.file ?? `f-${Math.random().toString(36).slice(2)}.jpg`)
  return `insert into public.photos (org_id,project_id,report_id,issue_id,storage_path,content_type,size_bytes,uploaded_by)
    values ('${org}','${proj}',${report ? `'${report}'` : 'null'},${issue ? `'${issue}'` : 'null'},'${p}','${over.type ?? 'image/jpeg'}',${over.size ?? 2000},'${user}')`
}

describe('bucket', () => {
  it('is private, size-limited and image-only', async () => {
    await db.asAdmin()
    const [b] = await db.rows<{ public: boolean; file_size_limit: number; allowed_mime_types: string[] }>(`select public, file_size_limit, allowed_mime_types from storage.buckets where id='site-photos'`)
    expect(b.public).toBe(false)
    expect(Number(b.file_size_limit)).toBe(5242880)
    expect(b.allowed_mime_types.sort()).toEqual(['image/jpeg', 'image/png', 'image/webp'])
  })
})

describe('photos table', () => {
  it('anon cannot read', async () => {
    await db.asAnon()
    expect(await db.errorCode('select * from public.photos')).toBe('42501')
  })
  it('select allow: staff see their org’s photos; deny: clients, outsiders, other orgs', async () => {
    await fixtures()
    await db.as(ID.staff2A)
    expect((await db.rows<{ id: string }>('select id from public.photos')).map((r) => r.id)).toEqual([P.a1])
    for (const u of [ID.clientA, ID.nobody]) {
      await db.as(u)
      expect(await db.rows('select id from public.photos')).toEqual([])
    }
  })
  it('insert allow: the report’s author; the issue’s reporter and assignee; any manager', async () => {
    await fixtures()
    await db.as(ID.staffA)
    expect(await db.affected(photo(ID.staffA))).toBe(1)
    expect(await db.affected(photo(ID.staffA, { report: null, issue: I.a }))).toBe(1)
    await db.as(ID.staff2A)
    expect(await db.affected(photo(ID.staff2A, { report: null, issue: I.a }))).toBe(1)
    await db.as(ID.supA)
    expect(await db.affected(photo(ID.supA))).toBe(1)
  })
  it('insert deny: someone else’s report, as someone else, clients, other orgs', async () => {
    await fixtures()
    await db.as(ID.staff2A)
    expect(await db.errorCode(photo(ID.staff2A))).toBe('42501') // not the author of report A
    await db.as(ID.staffA)
    expect(await db.errorCode(photo(ID.staff2A))).toBe('42501') // uploaded_by is not me
    await db.as(ID.clientA)
    expect(await db.errorCode(photo(ID.clientA))).toBe('42501')
    await db.as(ID.staffB)
    expect(await db.errorCode(photo(ID.staffB, { org: ID.orgB, proj: ID.projB1 }))).toBeDefined() // report A is not in org B
    expect(await db.errorCode(photo(ID.staffB))).toBe('42501')
  })
  it('insert deny: path must be <org>/<project>/<file> for the same org and project', async () => {
    await fixtures()
    await db.as(ID.staffA)
    expect(await db.errorCode(photo(ID.staffA, { pathOverride: path(ID.orgB, ID.projB1, 'x.jpg') }))).toBeDefined()
    expect(await db.errorCode(photo(ID.staffA, { pathOverride: path(ID.orgA, ID.projA2, 'x.jpg') }))).toBe('23514')
    expect(await db.errorCode(photo(ID.staffA, { pathOverride: `${ID.orgA}/${ID.projA1}/sub/x.jpg` }))).toBe('42501')
    expect(await db.errorCode(photo(ID.staffA, { pathOverride: '../etc/passwd' }))).toBeDefined()
  })
  it('insert deny: attach to exactly one parent; image types only; max 5 MB', async () => {
    await fixtures()
    await db.as(ID.staffA)
    expect(await db.errorCode(photo(ID.staffA, { report: R.a, issue: I.a }))).toBe('23514')
    await db.as(ID.supA)
    expect(await db.errorCode(photo(ID.supA, { report: null, issue: null }))).toBe('23514')
    await db.as(ID.staffA)
    expect(await db.errorCode(photo(ID.staffA, { type: 'application/pdf' }))).toBe('23514')
    expect(await db.errorCode(photo(ID.staffA, { size: 5242881 }))).toBe('23514')
  })
  it('insert deny: a sixth photo on the same report', async () => {
    await fixtures()
    await db.as(ID.staffA)
    for (let n = 0; n < 4; n++) expect(await db.affected(photo(ID.staffA))).toBe(1) // 1 seeded + 4 = 5
    expect(await db.errorCode(photo(ID.staffA))).toBe('23514')
  })
  it('update is not allowed', async () => {
    await fixtures()
    await db.as(ID.supA)
    expect(await db.errorCode(`update public.photos set size_bytes=1 where id='${P.a1}'`)).toBe('42501')
  })
  it('delete allow: the uploader', async () => {
    await fixtures()
    await db.as(ID.staffA)
    expect(await db.affected(`delete from public.photos where id='${P.a1}'`)).toBe(1)
  })
  it('delete allow: manager', async () => {
    await fixtures()
    await db.as(ID.supA)
    expect(await db.affected(`delete from public.photos where id='${P.a1}'`)).toBe(1)
  })
  it('delete deny: other staff, clients, other orgs', async () => {
    await fixtures()
    for (const u of [ID.staff2A, ID.clientA, ID.ownerB]) {
      await db.as(u)
      expect(await db.affected(`delete from public.photos where id='${P.a1}'`)).toBe(0)
    }
  })
  it('photos are removed with their report', async () => {
    await fixtures()
    await db.as(ID.supA)
    await db.affected(`delete from public.site_reports where id='${R.a}'`)
    await db.asAdmin()
    expect(await db.rows(`select id from public.photos where id='${P.a1}'`)).toEqual([])
  })
})

describe('storage.objects (site-photos)', () => {
  const insertObj = (name: string, bucket = 'site-photos') => `insert into storage.objects (bucket_id,name) values ('${bucket}','${name}')`
  it('select allow: staff see their org’s files; deny: clients, outsiders; never another org’s', async () => {
    await fixtures()
    await db.as(ID.staffA)
    expect((await db.rows<{ name: string }>(`select name from storage.objects where bucket_id='site-photos'`)).map((r) => r.name)).toEqual([path(ID.orgA, ID.projA1, 'seed-a.jpg')])
    for (const u of [ID.clientA, ID.nobody]) {
      await db.as(u)
      expect(await db.rows(`select name from storage.objects where bucket_id='site-photos'`)).toEqual([])
    }
    await db.asAnon()
    expect(await db.rows(`select name from storage.objects where bucket_id='site-photos'`)).toEqual([])
  })
  it('insert allow: staff upload into their org’s project folder', async () => {
    await fixtures()
    await db.as(ID.staff2A)
    expect(await db.affected(insertObj(path(ID.orgA, ID.projA2, 'new.jpg')))).toBe(1)
  })
  it('insert deny: clients, other orgs, unknown project, malformed paths, other buckets', async () => {
    await fixtures()
    await db.as(ID.clientA)
    expect(await db.errorCode(insertObj(path(ID.orgA, ID.projA1, 'c.jpg')))).toBe('42501')
    await db.as(ID.staffA)
    expect(await db.errorCode(insertObj(path(ID.orgB, ID.projB1, 'x.jpg')))).toBe('42501')
    expect(await db.errorCode(insertObj(path(ID.orgA, ID.projB1, 'x.jpg')))).toBe('42501') // project of another org
    expect(await db.errorCode(insertObj(path(ID.orgA, '99999999-9999-4999-a999-999999999999', 'x.jpg')))).toBe('42501')
    expect(await db.errorCode(insertObj('not-a-uuid/also-not/x.jpg'))).toBe('42501')
    expect(await db.errorCode(insertObj(`${ID.orgA}/${ID.projA1}/a/b.jpg`))).toBe('42501')
    expect(await db.errorCode(insertObj(`${ID.orgA}/${ID.projA1}/`))).toBe('42501')
    expect(await db.errorCode(insertObj(`${ID.orgA}/x.jpg`))).toBe('42501')
  })
  it('delete allow: the uploader (via the photos record) and managers', async () => {
    await fixtures()
    await db.as(ID.staffA)
    await db.allowStorageDelete()
    expect(await db.affected(`delete from storage.objects where name='${path(ID.orgA, ID.projA1, 'seed-a.jpg')}'`)).toBe(1)
  })
  it('delete allow: manager', async () => {
    await fixtures()
    await db.as(ID.supA)
    await db.allowStorageDelete()
    expect(await db.affected(`delete from storage.objects where name='${path(ID.orgA, ID.projA1, 'seed-a.jpg')}'`)).toBe(1)
  })
  it('delete deny: other staff, clients, other orgs', async () => {
    await fixtures()
    for (const u of [ID.staff2A, ID.clientA, ID.ownerB]) {
      await db.as(u)
      await db.allowStorageDelete()
      expect(await db.affected(`delete from storage.objects where name='${path(ID.orgA, ID.projA1, 'seed-a.jpg')}'`)).toBe(0)
    }
  })
  it('update is not allowed', async () => {
    await fixtures()
    await db.as(ID.supA)
    expect(await db.affected(`update storage.objects set name='${path(ID.orgA, ID.projA1, 'moved.jpg')}' where name='${path(ID.orgA, ID.projA1, 'seed-a.jpg')}'`)).toBe(0)
  })
})
