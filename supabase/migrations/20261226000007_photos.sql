-- M3b: photos on site reports and issues. Private bucket, signed URLs only, org/project-scoped.
-- Storage path rule: <org_id>/<project_id>/<filename>   (exactly three segments)

-- UUID text -> uuid, or null if it is not one (so a malicious path cannot raise an error or slip through).
create function private.safe_uuid(p text) returns uuid
language plpgsql immutable set search_path = '' as $$
begin return p::uuid; exception when others then return null; end $$;

-- Is this a well-formed photo path for a project the caller works on?
create function private.photo_path_ok(p_name text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare org uuid; proj uuid; parts text[];
begin
  parts := string_to_array(p_name, '/');
  if array_length(parts, 1) is distinct from 3 or parts[3] = '' then return false; end if;
  org := private.safe_uuid(parts[1]);
  proj := private.safe_uuid(parts[2]);
  if org is null or proj is null then return false; end if;
  return private.is_staff_member(org)
     and exists (select 1 from public.projects p where p.id = proj and p.org_id = org);
end $$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('site-photos', 'site-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = false, file_size_limit = 5242880, allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

alter table public.site_reports add unique (id, org_id, project_id);
alter table public.issues       add unique (id, org_id, project_id);

create table public.photos (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null,
  project_id   uuid not null,
  report_id    uuid,
  issue_id     uuid,
  storage_path text not null unique,
  content_type text not null check (content_type in ('image/jpeg', 'image/png', 'image/webp')),
  size_bytes   int  not null check (size_bytes > 0 and size_bytes <= 5242880),
  uploaded_by  uuid references auth.users (id) on delete set null,
  created_at   timestamptz not null default now(),
  foreign key (report_id, org_id, project_id) references public.site_reports (id, org_id, project_id) on delete cascade,
  foreign key (issue_id, org_id, project_id)  references public.issues (id, org_id, project_id) on delete cascade,
  check ((report_id is not null) <> (issue_id is not null)),
  check (storage_path like org_id::text || '/' || project_id::text || '/%' and storage_path !~ '/.*/.*/')
);
create index photos_report_idx on public.photos (report_id) where report_id is not null;
create index photos_issue_idx on public.photos (issue_id) where issue_id is not null;

alter table public.photos enable row level security;
revoke all on public.photos from anon, authenticated;
grant select, delete on public.photos to authenticated;
grant insert (org_id, project_id, report_id, issue_id, storage_path, content_type, size_bytes, uploaded_by) on public.photos to authenticated;

-- Who may attach a photo: the report's author, the issue's reporter or assignee, or a manager.
create function private.can_attach_photo(p_org uuid, p_report uuid, p_issue uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_manager(p_org)
      or exists (select 1 from public.site_reports r where r.id = p_report and r.org_id = p_org and r.author_id = (select auth.uid()))
      or exists (select 1 from public.issues i where i.id = p_issue and i.org_id = p_org
                 and ((select auth.uid()) in (i.reporter_id, i.assigned_to)))
$$;

create function private.can_delete_photo_row(p_org uuid, p_uploader uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_manager(p_org) or p_uploader = (select auth.uid())
$$;
revoke all on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated;

create policy photos_select on public.photos for select to authenticated
  using (private.is_staff_member(org_id));
create policy photos_insert on public.photos for insert to authenticated
  with check (uploaded_by = (select auth.uid()) and private.is_staff_member(org_id)
              and private.photo_path_ok(storage_path)
              and private.can_attach_photo(org_id, report_id, issue_id));
create policy photos_delete on public.photos for delete to authenticated
  using (private.can_delete_photo_row(org_id, uploaded_by));

-- At most 5 photos per report or issue.
create function public.photos_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.photos p
       where (new.report_id is not null and p.report_id = new.report_id)
          or (new.issue_id is not null and p.issue_id = new.issue_id)) >= 5 then
    raise exception 'Too many photos (maximum 5)' using errcode = '23514';
  end if;
  return new;
end $$;
revoke all on function public.photos_limit() from public, anon, authenticated;
create trigger photos_limit before insert on public.photos for each row execute function public.photos_limit();

-- Storage objects: staff of the org, for projects in that org. No update (files are replaced, not edited).
create policy site_photos_select on storage.objects for select to authenticated
  using (bucket_id = 'site-photos' and private.photo_path_ok(name));
create policy site_photos_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'site-photos' and private.photo_path_ok(name));
-- A file can be removed by a manager, or by whoever uploaded it (recorded in the photos table).
create policy site_photos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'site-photos' and private.photo_path_ok(name) and (
    private.is_manager(private.safe_uuid(split_part(name, '/', 1)))
    or exists (select 1 from public.photos p where p.storage_path = name and p.uploaded_by = (select auth.uid()))
  ));
