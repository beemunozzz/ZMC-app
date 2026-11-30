-- ZMC Hub, step 30: house details from RentCast (Brandon, Nov 30). Every lookup is saved, so the same address
-- is never paid for twice, and the app stops at a monthly limit (free plan: 50 a month, then $0.20 each).
create table if not exists public.house_cache (
  address_key text primary key,            -- the address, lowercased, extra spaces removed
  address text not null,
  house jsonb,                             -- {type, stories, beds, baths, sqft, garage, built}; null = RentCast had no match
  fetched_at timestamptz not null default now()
);
alter table public.house_cache enable row level security;
create policy "Owner uses house lookups" on public.house_cache
  for all to authenticated using (public.my_role() = 'owner') with check (public.my_role() = 'owner');
grant select, insert, update on public.house_cache to authenticated;
revoke all on public.house_cache from anon;

alter table public.settings add column if not exists rentcast_monthly_limit int not null default 45 check (rentcast_monthly_limit between 0 and 1000);
