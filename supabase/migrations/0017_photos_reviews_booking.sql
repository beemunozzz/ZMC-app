-- ZMC Hub, step 17: job photos and damage records, Google review requests, and the website booking form.

-- 1. JOB PHOTOS: moved to step 35 (0035_job_photos.sql), applied Dec 20, 2026.

-- 2. GOOGLE REVIEWS. Zach's review link, and when we last asked each customer.
alter table public.settings add column if not exists review_url text not null default '';
alter table public.invoices add column if not exists review_asked_at timestamptz;

-- 3. WEBSITE BOOKING FORM. Anyone can send a request (no login); it lands as a "New" quote.
alter table public.quotes add column if not exists email text not null default '';
alter table public.quotes add column if not exists source text not null default '';

create or replace function public.submit_booking(p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  new_id uuid;
  t text;
  d date;
begin
  -- Basic spam guard: at most 30 website requests an hour.
  if (select count(*) from public.quotes where source = 'website' and created_at > now() - interval '1 hour') >= 30 then
    raise exception 'Too many requests right now. Please call or text us.';
  end if;
  if coalesce(trim(p->>'name'), '') = '' or coalesce(trim(p->>'phone'), '') = '' then
    raise exception 'Name and phone are required.';
  end if;
  t := p->>'move_date';
  if t ~ '^\d{4}-\d{2}-\d{2}$' then
    d := t::date;
    if d < (now() at time zone 'America/Los_Angeles')::date or d > (now() at time zone 'America/Los_Angeles')::date + 400 then d := null; end if;
  end if;
  insert into public.quotes (
    status, source, customer_name, customer_phone, email, heard_from, move_date, job_type,
    pickup_address, pickup_house, dropoff_address, dropoff_house, size, heavy_items, notes, truck, movers
  ) values (
    'new', 'website',
    left(trim(p->>'name'), 120), left(trim(p->>'phone'), 40), left(trim(coalesce(p->>'email', '')), 200),
    left(coalesce(p->>'heard_from', ''), 60), d,
    case when p->>'job_type' in ('Full move','Partial move','Garage only','Same property','Storage unit','Pod load/unload','Office move','Labor only')
         then p->>'job_type' else 'Full move' end,
    left(coalesce(p->>'pickup_address', ''), 300),
    jsonb_build_object('type', left(coalesce(p->>'home_type', ''), 30), 'stories', left(coalesce(p->>'stories', ''), 3), 'beds', left(coalesce(p->>'beds', ''), 3)),
    left(coalesce(p->>'dropoff_address', ''), 300), '{}'::jsonb,
    left(coalesce(p->>'size', ''), 120), left(coalesce(p->>'heavy_items', ''), 500), left(coalesce(p->>'notes', ''), 3000),
    case when p->>'truck' = 'theirs' then 'theirs' else 'ours' end, 2
  ) returning id into new_id;
  return new_id;
end
$$;
revoke execute on function public.submit_booking(jsonb) from public;
grant execute on function public.submit_booking(jsonb) to anon, authenticated;

-- Phones to tell Zach about a new website request. Needs the server's secret key (same one as the
-- nightly reminder), so random visitors can't read them.
create or replace function public.owner_push_targets(p_key text)
returns table (endpoint text, p256dh text, auth text) language sql stable security definer set search_path = '' as $$
  select s.endpoint, s.p256dh, s.auth
  from public.push_subscriptions s
  join public.crew_members c on c.id = s.crew_id and c.active and c.role = 'owner'
  where p_key is not null and length(p_key) >= 32
    and encode(sha256(convert_to(p_key, 'UTF8')), 'hex') = (select key_hash from public.cron_key where id = 1)
$$;
revoke execute on function public.owner_push_targets(text) from public;
grant execute on function public.owner_push_targets(text) to anon, authenticated;
