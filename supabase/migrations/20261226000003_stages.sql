-- M2a: construction stages, per-org templates, and the on-time / at-risk / delayed status.

-- Safety net: new tables are never readable by the public anon role by default.
alter default privileges for role postgres in schema public revoke all on tables from anon;
alter default privileges for role postgres in schema public revoke all on sequences from anon;

create table public.stage_templates (
  id                    uuid primary key default gen_random_uuid(),
  org_id                uuid not null references public.orgs (id) on delete cascade,
  name                  text not null check (length(trim(name)) > 0),
  position              int  not null,
  default_duration_days int  not null check (default_duration_days > 0),
  created_at            timestamptz not null default now(),
  unique (org_id, position) deferrable initially deferred
);

create table public.project_stages (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null,
  project_id    uuid not null,
  name          text not null check (length(trim(name)) > 0),
  position      int  not null,
  planned_start date not null,
  planned_end   date not null,
  actual_start  date,
  actual_end    date,
  created_at    timestamptz not null default now(),
  foreign key (project_id, org_id) references public.projects (id, org_id) on delete cascade,
  unique (project_id, position) deferrable initially deferred,
  check (planned_end >= planned_start),
  check (actual_end is null or actual_start is not null),
  check (actual_end is null or actual_end >= actual_start)
);
create index project_stages_project_idx on public.project_stages (project_id, position);

alter table public.stage_templates enable row level security;
alter table public.project_stages  enable row level security;

-- Status rules (dates are Sydney calendar days):
--   finished  -> on_time if finished by the planned end, otherwise delayed
--   unfinished, past planned end -> delayed
--   not started but planned start has passed, or planned end is within 2 days -> at_risk
--   otherwise on_time
create function public.stage_status(
  p_planned_start date, p_planned_end date, p_actual_start date, p_actual_end date,
  p_today date default (now() at time zone 'Australia/Sydney')::date
) returns text language sql stable set search_path = '' as $$
  select case
    when p_actual_end is not null then case when p_actual_end <= p_planned_end then 'on_time' else 'delayed' end
    when p_today > p_planned_end then 'delayed'
    when p_actual_start is null and p_today > p_planned_start then 'at_risk'
    when p_planned_end - p_today <= 2 then 'at_risk'
    else 'on_time'
  end
$$;

-- security_invoker: the view obeys the caller's RLS on project_stages.
create view public.project_stages_status with (security_invoker = true) as
  select s.*, public.stage_status(s.planned_start, s.planned_end, s.actual_start, s.actual_end) as status
  from public.project_stages s;

revoke all on public.stage_templates, public.project_stages, public.project_stages_status from anon, authenticated;
grant select, insert, update, delete on public.stage_templates, public.project_stages to authenticated;
grant select on public.project_stages_status to authenticated;
revoke all on function public.stage_status(date, date, date, date, date) from public, anon;
grant execute on function public.stage_status(date, date, date, date, date) to authenticated;

-- stage_templates: staff read their org's; managers manage.
create policy stage_templates_select on public.stage_templates for select to authenticated
  using (private.is_staff_member(org_id));
create policy stage_templates_insert on public.stage_templates for insert to authenticated
  with check (private.is_manager(org_id));
create policy stage_templates_update on public.stage_templates for update to authenticated
  using (private.is_manager(org_id)) with check (private.is_manager(org_id));
create policy stage_templates_delete on public.stage_templates for delete to authenticated
  using (private.is_manager(org_id));

-- project_stages: staff see the org's; a client sees only their own project's; managers manage.
create policy project_stages_select on public.project_stages for select to authenticated
  using (private.is_staff_member(org_id) or private.is_project_client(project_id));
create policy project_stages_insert on public.project_stages for insert to authenticated
  with check (private.is_manager(org_id));
create policy project_stages_update on public.project_stages for update to authenticated
  using (private.is_manager(org_id)) with check (private.is_manager(org_id));
create policy project_stages_delete on public.project_stages for delete to authenticated
  using (private.is_manager(org_id));

-- Placeholder stages until the client's "stages of construction" file arrives.
create function public.seed_stage_templates() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.stage_templates (org_id, name, position, default_duration_days)
  select new.id, v.name, v.pos, v.days from (values
    ('Site start', 1, 7), ('Slab', 2, 14), ('Frame', 3, 21), ('Lock-up', 4, 28),
    ('Fit-off', 5, 35), ('Practical completion', 6, 14), ('Handover', 7, 7)
  ) as v(name, pos, days);
  return new;
end $$;
revoke all on function public.seed_stage_templates() from public, anon, authenticated;
create trigger orgs_seed_stage_templates after insert on public.orgs
  for each row execute function public.seed_stage_templates();

-- Existing orgs get the same defaults.
insert into public.stage_templates (org_id, name, position, default_duration_days)
select o.id, v.name, v.pos, v.days from public.orgs o cross join (values
  ('Site start', 1, 7), ('Slab', 2, 14), ('Frame', 3, 21), ('Lock-up', 4, 28),
  ('Fit-off', 5, 35), ('Practical completion', 6, 14), ('Handover', 7, 7)
) as v(name, pos, days)
where not exists (select 1 from public.stage_templates t where t.org_id = o.id);

-- Build a project's stages from its org's templates, back to back from the project start date.
create function public.apply_stage_templates(p_project uuid) returns int
language plpgsql security definer set search_path = '' as $$
declare proj public.projects; d date; n int := 0; t record;
begin
  select * into proj from public.projects where id = p_project;
  if not found or not private.is_manager(proj.org_id) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if exists (select 1 from public.project_stages where project_id = p_project) then
    raise exception 'Project already has stages' using errcode = '23505';
  end if;
  d := coalesce(proj.start_date, (now() at time zone 'Australia/Sydney')::date);
  for t in select * from public.stage_templates where org_id = proj.org_id order by position loop
    insert into public.project_stages (org_id, project_id, name, position, planned_start, planned_end)
    values (proj.org_id, p_project, t.name, t.position, d, d + t.default_duration_days - 1);
    d := d + t.default_duration_days;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.apply_stage_templates(uuid) from public, anon;
grant execute on function public.apply_stage_templates(uuid) to authenticated;
