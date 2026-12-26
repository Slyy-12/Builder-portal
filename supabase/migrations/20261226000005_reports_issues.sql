-- M3a: site reports and issues (text only; photos arrive in M3b).
-- Staff share site information across the org. Clients see none of it in Phase 1.

create function public.set_updated_at() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end $$;
revoke all on function public.set_updated_at() from public, anon, authenticated;

create function private.is_staff_of_org(p_org uuid, p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.memberships m
    where m.org_id = p_org and m.user_id = p_user and m.role in ('owner', 'supervisor', 'staff')
  )
$$;
revoke all on function private.is_staff_of_org(uuid, uuid) from public, anon;
grant execute on function private.is_staff_of_org(uuid, uuid) to authenticated;

-- Names only (no phone numbers) for colleagues, so reports and issues can show who wrote them.
create view public.team_directory as
  select m.org_id, m.user_id, m.role, p.full_name
  from public.memberships m join public.profiles p on p.id = m.user_id
  where m.role in ('owner', 'supervisor', 'staff') and private.is_staff_member(m.org_id);
revoke all on public.team_directory from anon, authenticated;
grant select on public.team_directory to authenticated;

create table public.site_reports (
  id             uuid primary key default gen_random_uuid(),
  org_id         uuid not null,
  project_id     uuid not null,
  author_id      uuid references auth.users (id) on delete set null,
  report_date    date not null,
  weather        text check (weather is null or length(weather) <= 60),
  work_done      text not null check (length(trim(work_done)) > 0),
  issues_summary text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  foreign key (project_id, org_id) references public.projects (id, org_id) on delete cascade
);
create index site_reports_project_idx on public.site_reports (project_id, report_date desc);
create index site_reports_org_idx on public.site_reports (org_id, report_date desc);
create trigger site_reports_updated before update on public.site_reports
  for each row execute function public.set_updated_at();

create table public.issues (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null,
  project_id  uuid not null,
  reporter_id uuid references auth.users (id) on delete set null,
  title       text not null check (length(trim(title)) > 0),
  description text,
  severity    text not null default 'medium' check (severity in ('low', 'medium', 'high', 'critical')),
  status      text not null default 'open' check (status in ('open', 'in_progress', 'resolved')),
  assigned_to uuid references auth.users (id) on delete set null,
  resolved_at timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  foreign key (project_id, org_id) references public.projects (id, org_id) on delete cascade,
  check ((status = 'resolved') = (resolved_at is not null))
);
create index issues_org_status_idx on public.issues (org_id, status, created_at desc);
create index issues_project_idx on public.issues (project_id);
create trigger issues_updated before update on public.issues
  for each row execute function public.set_updated_at();
create trigger issues_audit after insert or update or delete on public.issues
  for each row execute function public.audit_row();

alter table public.site_reports enable row level security;
alter table public.issues enable row level security;

revoke all on public.site_reports, public.issues from anon, authenticated;
grant select, delete on public.site_reports, public.issues to authenticated;
grant insert (org_id, project_id, author_id, report_date, weather, work_done, issues_summary) on public.site_reports to authenticated;
grant update (report_date, weather, work_done, issues_summary) on public.site_reports to authenticated;
-- status, assigned_to and resolved_at change only through the functions below.
grant insert (org_id, project_id, reporter_id, title, description, severity) on public.issues to authenticated;
grant update (title, description, severity) on public.issues to authenticated;

create policy site_reports_select on public.site_reports for select to authenticated
  using (private.is_staff_member(org_id));
create policy site_reports_insert on public.site_reports for insert to authenticated
  with check (author_id = (select auth.uid()) and private.is_staff_member(org_id));
create policy site_reports_update on public.site_reports for update to authenticated
  using ((author_id = (select auth.uid()) and private.is_staff_member(org_id)) or private.is_manager(org_id))
  with check ((author_id = (select auth.uid()) and private.is_staff_member(org_id)) or private.is_manager(org_id));
create policy site_reports_delete on public.site_reports for delete to authenticated
  using (private.is_manager(org_id));

create policy issues_select on public.issues for select to authenticated
  using (private.is_staff_member(org_id));
create policy issues_insert on public.issues for insert to authenticated
  with check (reporter_id = (select auth.uid()) and private.is_staff_member(org_id));
-- The reporter can fix typos while it is still open; managers can edit any time.
create policy issues_update on public.issues for update to authenticated
  using ((reporter_id = (select auth.uid()) and status = 'open' and private.is_staff_member(org_id)) or private.is_manager(org_id))
  with check ((reporter_id = (select auth.uid()) and private.is_staff_member(org_id)) or private.is_manager(org_id));
create policy issues_delete on public.issues for delete to authenticated
  using (private.is_manager(org_id));

-- Move an issue along. Managers, or the person it is assigned to.
create function public.set_issue_status(p_id uuid, p_status text) returns public.issues
language plpgsql security definer set search_path = '' as $$
declare i public.issues;
begin
  select * into i from public.issues where id = p_id;
  if not found or not private.is_staff_member(i.org_id)
     or not (private.is_manager(i.org_id) or i.assigned_to = (select auth.uid())) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if p_status not in ('open', 'in_progress', 'resolved') then
    raise exception 'Unknown status' using errcode = '22023';
  end if;
  update public.issues
     set status = p_status, resolved_at = case when p_status = 'resolved' then now() end
   where id = p_id
  returning * into i;
  return i;
end $$;

-- Assign (or unassign with null). Managers only; the assignee must be on the staff.
create function public.assign_issue(p_id uuid, p_user uuid) returns public.issues
language plpgsql security definer set search_path = '' as $$
declare i public.issues;
begin
  select * into i from public.issues where id = p_id;
  if not found or not private.is_manager(i.org_id) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if p_user is not null and not private.is_staff_of_org(i.org_id, p_user) then
    raise exception 'Assignee must be on the staff' using errcode = '23503';
  end if;
  update public.issues set assigned_to = p_user where id = p_id returning * into i;
  return i;
end $$;

revoke all on function public.set_issue_status(uuid, text), public.assign_issue(uuid, uuid) from public, anon;
grant execute on function public.set_issue_status(uuid, text), public.assign_issue(uuid, uuid) to authenticated;
