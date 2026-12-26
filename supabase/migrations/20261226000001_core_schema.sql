-- M1: core multi-tenant schema. Every table has RLS; policies are in the next migration.

create type public.app_role as enum ('owner', 'supervisor', 'staff', 'client', 'trade');

create table public.orgs (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (length(trim(name)) > 0),
  created_at timestamptz not null default now()
);

create table public.profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  full_name  text not null default '',
  phone      text,
  created_at timestamptz not null default now()
);

create table public.memberships (
  id         uuid primary key default gen_random_uuid(),
  org_id     uuid not null references public.orgs (id) on delete cascade,
  user_id    uuid not null references auth.users (id) on delete cascade,
  role       public.app_role not null,
  created_at timestamptz not null default now(),
  unique (org_id, user_id)
);
create index memberships_user_idx on public.memberships (user_id);

create table public.projects (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references public.orgs (id) on delete cascade,
  name         text not null check (length(trim(name)) > 0),
  site_address text,
  start_date   date,
  target_end   date,
  status       text not null default 'planning'
               check (status in ('planning', 'active', 'on_hold', 'complete')),
  created_at   timestamptz not null default now(),
  unique (id, org_id),
  check (target_end is null or start_date is null or target_end >= start_date)
);
create index projects_org_idx on public.projects (org_id);

create table public.project_clients (
  project_id uuid not null,
  org_id     uuid not null,
  user_id    uuid not null references auth.users (id) on delete cascade,
  primary key (project_id, user_id),
  foreign key (project_id, org_id) references public.projects (id, org_id) on delete cascade
);
create index project_clients_user_idx on public.project_clients (user_id);

-- Times are timestamptz (stored as UTC); the app displays them in Australia/Sydney.
-- Sign-on requires a site: a project, or "Office / other" (project_id null).
create table public.timesheets (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.orgs (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  project_id  uuid,
  location_kind text not null check (location_kind in ('project', 'office_other')),
  sign_on_at  timestamptz not null default now(),
  sign_off_at timestamptz,
  notes       text,
  created_at  timestamptz not null default now(),
  foreign key (project_id, org_id) references public.projects (id, org_id),
  check ((location_kind = 'project') = (project_id is not null)),
  check (sign_off_at is null or sign_off_at > sign_on_at)
);
create index timesheets_org_user_idx on public.timesheets (org_id, user_id, sign_on_at desc);
-- One open shift per user, ever.
create unique index timesheets_one_open_shift on public.timesheets (user_id) where sign_off_at is null;

create table public.audit_log (
  id         bigint generated always as identity primary key,
  org_id     uuid,
  table_name text not null,
  record_id  uuid,
  action     text not null check (action in ('INSERT', 'UPDATE', 'DELETE')),
  actor_id   uuid,
  changed_at timestamptz not null default now(),
  old_data   jsonb,
  new_data   jsonb
);
create index audit_log_org_idx on public.audit_log (org_id, changed_at desc);

alter table public.orgs            enable row level security;
alter table public.profiles        enable row level security;
alter table public.memberships     enable row level security;
alter table public.projects        enable row level security;
alter table public.project_clients enable row level security;
alter table public.timesheets      enable row level security;
alter table public.audit_log       enable row level security;
-- Force RLS so even table owners (other than superusers/BYPASSRLS roles) obey policies.
alter table public.audit_log       force row level security;

-- A profile row appears for every new auth user.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''))
  on conflict (id) do nothing;
  return new;
end $$;
revoke all on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Audit trail for sensitive tables. Writes bypass RLS (security definer); nobody can edit the log.
create function public.audit_row() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  r := case when tg_op = 'DELETE' then old else new end;
  insert into public.audit_log (org_id, table_name, record_id, action, actor_id, old_data, new_data)
  values (r.org_id, tg_table_name, r.id, tg_op, auth.uid(),
          case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end,
          case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end);
  return r;
end $$;
revoke all on function public.audit_row() from public, anon, authenticated;

create trigger timesheets_audit after insert or update or delete on public.timesheets
  for each row execute function public.audit_row();
