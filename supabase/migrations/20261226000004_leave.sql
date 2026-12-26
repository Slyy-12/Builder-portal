-- M2b: leave requests. Staff request and (while pending) edit or withdraw their own.
-- Only decide_leave() can approve or decline, and it is audited.

create table public.leave_requests (
  id         uuid primary key default gen_random_uuid(),
  org_id     uuid not null references public.orgs (id) on delete cascade,
  user_id    uuid not null references auth.users (id) on delete cascade,
  type       text not null check (type in ('annual', 'sick', 'personal', 'unpaid', 'time_off')),
  start_date date not null,
  end_date   date not null,
  reason     text,
  status     text not null default 'pending' check (status in ('pending', 'approved', 'declined')),
  decided_by uuid references auth.users (id),
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  check (end_date >= start_date),
  check ((status = 'pending') = (decided_by is null and decided_at is null))
);
create index leave_requests_org_idx on public.leave_requests (org_id, status, start_date);
create index leave_requests_user_idx on public.leave_requests (user_id, start_date desc);

alter table public.leave_requests enable row level security;

-- Column-level grants are a second lock: even a bug in a policy cannot let staff set status/decided_*.
revoke all on public.leave_requests from anon, authenticated;
grant select on public.leave_requests to authenticated;
grant insert (org_id, user_id, type, start_date, end_date, reason) on public.leave_requests to authenticated;
grant update (type, start_date, end_date, reason) on public.leave_requests to authenticated;
grant delete on public.leave_requests to authenticated;

create policy leave_select on public.leave_requests for select to authenticated
  using (user_id = (select auth.uid()) or private.is_manager(org_id));
create policy leave_insert on public.leave_requests for insert to authenticated
  with check (user_id = (select auth.uid()) and private.is_staff_member(org_id));
create policy leave_update on public.leave_requests for update to authenticated
  using (user_id = (select auth.uid()) and status = 'pending')
  with check (user_id = (select auth.uid()) and status = 'pending');
create policy leave_delete on public.leave_requests for delete to authenticated
  using (user_id = (select auth.uid()) and status = 'pending');

create trigger leave_requests_audit after insert or update or delete on public.leave_requests
  for each row execute function public.audit_row();

-- Managers approve or decline. A supervisor cannot decide their own request; an owner can
-- (directors approve each other, and the audit log records it).
create function public.decide_leave(p_id uuid, p_approve boolean) returns public.leave_requests
language plpgsql security definer set search_path = '' as $$
declare r public.leave_requests;
begin
  select * into r from public.leave_requests where id = p_id;
  if not found or not private.is_manager(r.org_id) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if r.user_id = (select auth.uid()) and not private.has_role(r.org_id, array['owner']::public.app_role[]) then
    raise exception 'You cannot decide your own request' using errcode = '42501';
  end if;
  if r.status <> 'pending' then
    raise exception 'Already decided' using errcode = 'P0001';
  end if;
  update public.leave_requests
     set status = case when p_approve then 'approved' else 'declined' end,
         decided_by = (select auth.uid()), decided_at = now()
   where id = p_id
  returning * into r;
  return r;
end $$;
revoke all on function public.decide_leave(uuid, boolean) from public, anon;
grant execute on function public.decide_leave(uuid, boolean) to authenticated;
