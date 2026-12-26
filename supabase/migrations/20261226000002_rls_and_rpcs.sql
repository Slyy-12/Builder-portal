-- M1: access control. Helpers live in a non-exposed schema; policies use them so
-- they can read memberships without recursive RLS.

create schema private;
grant usage on schema private to authenticated;

create function private.has_role(p_org uuid, p_roles public.app_role[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.memberships m
    where m.org_id = p_org and m.user_id = (select auth.uid()) and m.role = any (p_roles)
  )
$$;

create function private.is_member(p_org uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.memberships m
    where m.org_id = p_org and m.user_id = (select auth.uid())
  )
$$;

-- owner, supervisor
create function private.is_manager(p_org uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.has_role(p_org, array['owner', 'supervisor']::public.app_role[])
$$;

-- owner, supervisor, staff (everyone who works for the builder; excludes clients and trades)
create function private.is_staff_member(p_org uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.has_role(p_org, array['owner', 'supervisor', 'staff']::public.app_role[])
$$;

-- Is p_user a member of an org that the caller manages?
create function private.manages_user(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.memberships m
    where m.user_id = p_user and private.is_manager(m.org_id)
  )
$$;

create function private.is_in_org(p_org uuid, p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.memberships m where m.org_id = p_org and m.user_id = p_user)
$$;

create function private.is_client_of_org(p_org uuid, p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.memberships m
    where m.org_id = p_org and m.user_id = p_user and m.role = 'client'
  )
$$;

create function private.is_project_client(p_project uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.project_clients pc
    where pc.project_id = p_project and pc.user_id = (select auth.uid())
  )
$$;

revoke all on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated;

-- Table privileges: nothing for anon; only what the policies below need for signed-in users.
revoke all on all tables in schema public from anon, authenticated;
grant select on public.orgs to authenticated;
grant update (name) on public.orgs to authenticated;
grant select on public.profiles to authenticated;
grant update (full_name, phone) on public.profiles to authenticated;
grant select, insert, update, delete on public.memberships, public.projects,
  public.project_clients, public.timesheets to authenticated;
grant select on public.audit_log to authenticated;

-- orgs
create policy orgs_select on public.orgs for select to authenticated
  using (private.is_member(id));
create policy orgs_update on public.orgs for update to authenticated
  using (private.has_role(id, array['owner']::public.app_role[]))
  with check (private.has_role(id, array['owner']::public.app_role[]));

-- profiles
create policy profiles_select on public.profiles for select to authenticated
  using (id = (select auth.uid()) or private.manages_user(id));
create policy profiles_update on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- memberships: see your own; managers see the org; only owners change roles.
create policy memberships_select on public.memberships for select to authenticated
  using (user_id = (select auth.uid()) or private.is_manager(org_id));
create policy memberships_insert on public.memberships for insert to authenticated
  with check (private.has_role(org_id, array['owner']::public.app_role[]));
create policy memberships_update on public.memberships for update to authenticated
  using (private.has_role(org_id, array['owner']::public.app_role[]))
  with check (private.has_role(org_id, array['owner']::public.app_role[]));
create policy memberships_delete on public.memberships for delete to authenticated
  using (private.has_role(org_id, array['owner']::public.app_role[]));

-- projects: staff see all in their org; clients only their linked projects.
create policy projects_select on public.projects for select to authenticated
  using (private.is_staff_member(org_id) or private.is_project_client(id));
create policy projects_insert on public.projects for insert to authenticated
  with check (private.is_manager(org_id));
create policy projects_update on public.projects for update to authenticated
  using (private.is_manager(org_id)) with check (private.is_manager(org_id));
create policy projects_delete on public.projects for delete to authenticated
  using (private.has_role(org_id, array['owner']::public.app_role[]));

-- project_clients: only real client members of the same org can be linked.
create policy project_clients_select on public.project_clients for select to authenticated
  using (user_id = (select auth.uid()) or private.is_manager(org_id));
create policy project_clients_insert on public.project_clients for insert to authenticated
  with check (private.is_manager(org_id) and private.is_client_of_org(org_id, user_id));
create policy project_clients_update on public.project_clients for update to authenticated
  using (private.is_manager(org_id))
  with check (private.is_manager(org_id) and private.is_client_of_org(org_id, user_id));
create policy project_clients_delete on public.project_clients for delete to authenticated
  using (private.is_manager(org_id));

-- timesheets: you see your own, managers see the org. Staff create/close shifts only through
-- sign_on()/sign_off() (server clock). Managers can insert/correct (audited); owners can delete.
create policy timesheets_select on public.timesheets for select to authenticated
  using (user_id = (select auth.uid()) or private.is_manager(org_id));
create policy timesheets_insert on public.timesheets for insert to authenticated
  with check (private.is_manager(org_id) and private.is_in_org(org_id, user_id));
create policy timesheets_update on public.timesheets for update to authenticated
  using (private.is_manager(org_id))
  with check (private.is_manager(org_id) and private.is_in_org(org_id, user_id));
create policy timesheets_delete on public.timesheets for delete to authenticated
  using (private.has_role(org_id, array['owner']::public.app_role[]));

-- audit_log: managers read their org's log. No insert/update/delete policy exists: only triggers write.
create policy audit_log_select on public.audit_log for select to authenticated
  using (private.is_manager(org_id));

-- Sign on: a site is required. Pass a project, or null for "Office / other".
create function public.sign_on(p_org uuid, p_project uuid default null, p_notes text default null)
returns public.timesheets
language plpgsql security definer set search_path = '' as $$
declare t public.timesheets;
begin
  if (select auth.uid()) is null or not private.is_staff_member(p_org) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if p_project is not null and not exists (
    select 1 from public.projects p where p.id = p_project and p.org_id = p_org
  ) then
    raise exception 'Unknown project' using errcode = '23503';
  end if;
  begin
    insert into public.timesheets (org_id, user_id, project_id, location_kind, notes)
    values (p_org, (select auth.uid()), p_project,
            case when p_project is null then 'office_other' else 'project' end,
            nullif(trim(p_notes), ''))
    returning * into t;
  exception when unique_violation then
    raise exception 'Already signed on' using errcode = '23505';
  end;
  return t;
end $$;

create function public.sign_off(p_notes text default null)
returns public.timesheets
language plpgsql security definer set search_path = '' as $$
declare t public.timesheets;
begin
  if (select auth.uid()) is null then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  update public.timesheets
     set sign_off_at = greatest(now(), sign_on_at + interval '1 second'),
         notes = coalesce(nullif(trim(p_notes), ''), notes)
   where user_id = (select auth.uid()) and sign_off_at is null
  returning * into t;
  if not found then
    raise exception 'Not signed on' using errcode = 'P0002';
  end if;
  return t;
end $$;

revoke all on function public.sign_on(uuid, uuid, text), public.sign_off(text) from public, anon;
grant execute on function public.sign_on(uuid, uuid, text), public.sign_off(text) to authenticated;
