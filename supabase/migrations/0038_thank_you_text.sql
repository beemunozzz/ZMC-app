-- ZMC Hub, step 39 (Dec 20): the thank-you text after the job (with Zach's Google review link).
-- Anyone on the job (or Zach) can send it; the app remembers that it was sent so nobody sends it twice.
alter table public.jobs add column if not exists thanked_at timestamptz;

create or replace function public.mark_job_thanked(p_job uuid)
returns text language plpgsql security definer set search_path = '' as $$
begin
  if public.my_role() is distinct from 'owner' and not public.is_on_job(p_job) then return 'not_allowed'; end if;
  update public.jobs set thanked_at = now() where id = p_job;
  return 'ok';
end
$$;
revoke execute on function public.mark_job_thanked(uuid) from public, anon;
grant execute on function public.mark_job_thanked(uuid) to authenticated;
