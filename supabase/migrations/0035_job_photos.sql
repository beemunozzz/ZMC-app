-- ZMC Hub, step 35 (Dec 20): job photos, moved out of step 17 (Brandon asked for them; the rest of step 17 still waits on Zach).
-- Kinds: items (photos the customer sent of special items), before, damage (needs a note; crew can't delete), after.
-- JOB PHOTOS. Stored in a private bucket; only Zach and the crew on that job can see them.
--    Files are saved as <job id>/<photo id>.jpg.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('job-photos', 'job-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = 5242880, allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

create or replace function public.uuid_or_null(t text)
returns uuid language plpgsql immutable set search_path = '' as $$
begin
  return t::uuid;
exception when others then
  return null;
end
$$;

create table if not exists public.job_photos (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs (id) on delete cascade,
  crew_id uuid references public.crew_members (id) on delete set null,
  kind text not null default 'items' check (kind in ('items', 'before', 'damage', 'after')),
  note text not null default '',
  path text not null unique,
  created_at timestamptz not null default now()
);
create index if not exists job_photos_job_idx on public.job_photos (job_id, created_at);
alter table public.job_photos enable row level security;
drop policy if exists "See job photos" on public.job_photos;
create policy "See job photos" on public.job_photos
  for select to authenticated using (public.my_role() = 'owner' or public.is_on_job(job_id));
drop policy if exists "Add job photos" on public.job_photos;
create policy "Add job photos" on public.job_photos
  for insert to authenticated with check (
    public.my_role() = 'owner' or (crew_id = public.my_crew_id() and public.is_on_job(job_id))
  );
drop policy if exists "Remove job photos" on public.job_photos;
create policy "Remove job photos" on public.job_photos
  for delete to authenticated using (public.my_role() = 'owner' or (crew_id = public.my_crew_id() and kind <> 'damage'));
grant select, insert, delete on public.job_photos to authenticated;
revoke all on public.job_photos from anon;

drop policy if exists "ZMC see job photo files" on storage.objects;
create policy "ZMC see job photo files" on storage.objects
  for select to authenticated using (
    bucket_id = 'job-photos'
    and (public.my_role() = 'owner' or public.is_on_job(public.uuid_or_null((storage.foldername(name))[1])))
  );
drop policy if exists "ZMC add job photo files" on storage.objects;
create policy "ZMC add job photo files" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'job-photos'
    and (public.my_role() = 'owner' or public.is_on_job(public.uuid_or_null((storage.foldername(name))[1])))
  );
drop policy if exists "ZMC remove job photo files" on storage.objects;
create policy "ZMC remove job photo files" on storage.objects
  for delete to authenticated using (
    bucket_id = 'job-photos' and (
      public.my_role() = 'owner'
      or (owner_id = auth.uid()::text
          and not exists (select 1 from public.job_photos p where p.path = storage.objects.name and p.kind = 'damage'))
    )
  );

