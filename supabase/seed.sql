-- Demo data. FAKE people and projects only. Never put real client data here.
-- Local/CI password is fixed and public; the hosted dev project gets a random one (see docs/TESTING.md).
create extension if not exists pgcrypto with schema extensions;

do $$
declare
  org uuid := '10000000-0000-4000-a000-000000000001';
  pw text := extensions.crypt('demo-password-123', extensions.gen_salt('bf'));
  u record;
begin
  insert into public.orgs (id, name) values (org, 'Rock Salt Constructions (DEMO)') on conflict do nothing;

  for u in select * from (values
    ('10000000-0000-4000-b000-000000000001'::uuid, 'owner@demo.test',      'Demo Owner',      'owner'),
    ('10000000-0000-4000-b000-000000000002'::uuid, 'supervisor@demo.test', 'Demo Supervisor', 'supervisor'),
    ('10000000-0000-4000-b000-000000000003'::uuid, 'staff@demo.test',      'Demo Staff',      'staff'),
    ('10000000-0000-4000-b000-000000000004'::uuid, 'client@demo.test',     'Demo Client',     'client')
  ) as t(id, email, name, role) loop
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change, email_change_token_new)
    values ('00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated', u.email, pw, now(),
      '{"provider":"email","providers":["email"]}', jsonb_build_object('full_name', u.name), now(), now(), '', '', '', '')
    on conflict (id) do nothing;

    insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
    values (u.id, u.id, u.id::text, 'email',
      jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true), now(), now(), now())
    on conflict do nothing;

    insert into public.memberships (org_id, user_id, role) values (org, u.id, u.role::public.app_role) on conflict do nothing;
    update public.profiles set full_name = u.name where id = u.id;
  end loop;

  insert into public.projects (id, org_id, name, site_address, start_date, target_end, status) values
    ('10000000-0000-4000-c000-000000000001', org, 'Demo: Example Street house', '1 Example St, Sampletown NSW', current_date - 60, current_date + 120, 'active'),
    ('10000000-0000-4000-c000-000000000002', org, 'Demo: Placeholder Road duplex', '2 Placeholder Rd, Sampletown NSW', current_date - 10, current_date + 200, 'active')
  on conflict do nothing;

  insert into public.project_clients (project_id, org_id, user_id)
  values ('10000000-0000-4000-c000-000000000001', org, '10000000-0000-4000-b000-000000000004') on conflict do nothing;
end $$;

-- Demo stages: a mix of on-time, at-risk and delayed so the timeline has something to show.
insert into public.project_stages (org_id, project_id, name, position, planned_start, planned_end, actual_start, actual_end)
select '10000000-0000-4000-a000-000000000001', v.project_id::uuid, v.name, v.pos,
       current_date + v.ps, current_date + v.pe,
       case when v.as_ is null then null else current_date + v.as_ end,
       case when v.ae is null then null else current_date + v.ae end
from (values
  ('10000000-0000-4000-c000-000000000001', 'Site start',           1, -60, -54, -60,  -55),
  ('10000000-0000-4000-c000-000000000001', 'Slab',                 2, -53, -40, -52,  -36),
  ('10000000-0000-4000-c000-000000000001', 'Frame',                3, -39, -19, -35, null),
  ('10000000-0000-4000-c000-000000000001', 'Lock-up',              4, -18,   9, null, null),
  ('10000000-0000-4000-c000-000000000001', 'Fit-off',              5,  10,  44, null, null),
  ('10000000-0000-4000-c000-000000000001', 'Practical completion', 6,  45,  58, null, null),
  ('10000000-0000-4000-c000-000000000001', 'Handover',             7,  59,  65, null, null),
  ('10000000-0000-4000-c000-000000000002', 'Site start',           1, -10,  -4, -10,  -5),
  ('10000000-0000-4000-c000-000000000002', 'Slab',                 2,  -3,  10,  -3, null),
  ('10000000-0000-4000-c000-000000000002', 'Frame',                3,  11,  31, null, null)
) as v(project_id, name, pos, ps, pe, as_, ae)
where not exists (select 1 from public.project_stages x where x.project_id = v.project_id::uuid);

-- Demo leave: one pending request for the supervisor to action, one already approved.
insert into public.leave_requests (id, org_id, user_id, type, start_date, end_date, reason)
values ('10000000-0000-4000-d000-000000000001', '10000000-0000-4000-a000-000000000001', '10000000-0000-4000-b000-000000000003',
        'annual', current_date + 21, current_date + 25, 'Family trip (demo)')
on conflict do nothing;
insert into public.leave_requests (id, org_id, user_id, type, start_date, end_date, reason, status, decided_by, decided_at)
values ('10000000-0000-4000-d000-000000000002', '10000000-0000-4000-a000-000000000001', '10000000-0000-4000-b000-000000000003',
        'sick', current_date - 14, current_date - 14, null, 'approved', '10000000-0000-4000-b000-000000000002', now() - interval '13 days')
on conflict do nothing;

-- Demo site reports and issues (FAKE).
insert into public.site_reports (id, org_id, project_id, author_id, report_date, weather, work_done, issues_summary)
values
 ('10000000-0000-4000-e000-000000000001', '10000000-0000-4000-a000-000000000001', '10000000-0000-4000-c000-000000000001',
  '10000000-0000-4000-b000-000000000003', current_date - 1, 'Fine', 'Stripped formwork on the north wall. Set out steel for the garage slab.', null),
 ('10000000-0000-4000-e000-000000000002', '10000000-0000-4000-a000-000000000001', '10000000-0000-4000-c000-000000000001',
  '10000000-0000-4000-b000-000000000002', current_date - 3, 'Rain', 'Site closed to concrete pour. Inspected framing delivery.', 'Pour postponed two days because of rain.')
on conflict do nothing;

insert into public.issues (id, org_id, project_id, reporter_id, title, description, severity)
values
 ('10000000-0000-4000-f000-000000000001', '10000000-0000-4000-a000-000000000001', '10000000-0000-4000-c000-000000000001',
  '10000000-0000-4000-b000-000000000003', 'Cracked block on north wall', 'About 40cm crack near the window opening.', 'high'),
 ('10000000-0000-4000-f000-000000000002', '10000000-0000-4000-a000-000000000001', '10000000-0000-4000-c000-000000000002',
  '10000000-0000-4000-b000-000000000003', 'Site gate will not latch', null, 'low'),
 ('10000000-0000-4000-f000-000000000003', '10000000-0000-4000-a000-000000000001', '10000000-0000-4000-c000-000000000001',
  '10000000-0000-4000-b000-000000000002', 'Wrong brick delivered', 'Ordered face brick, received common.', 'medium')
on conflict do nothing;

update public.issues set assigned_to = '10000000-0000-4000-b000-000000000002', status = 'in_progress'
 where id = '10000000-0000-4000-f000-000000000003' and status = 'open';
update public.issues set status = 'resolved', resolved_at = now() - interval '2 days', assigned_to = '10000000-0000-4000-b000-000000000003'
 where id = '10000000-0000-4000-f000-000000000002' and status = 'open';
