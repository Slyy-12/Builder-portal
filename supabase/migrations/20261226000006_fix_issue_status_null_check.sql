-- Fix: with no assignee, `assigned_to = auth.uid()` is NULL, and `NOT (false OR NULL)` is NULL,
-- which does not raise. Any staff member could then change an unassigned issue's status.
-- coalesce() makes the check strict.
create or replace function public.set_issue_status(p_id uuid, p_status text) returns public.issues
language plpgsql security definer set search_path = '' as $$
declare i public.issues;
begin
  select * into i from public.issues where id = p_id;
  if not found
     or not private.is_staff_member(i.org_id)
     or not (private.is_manager(i.org_id) or coalesce(i.assigned_to = (select auth.uid()), false)) then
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
