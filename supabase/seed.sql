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
