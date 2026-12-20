-- ZMC Hub, step 32 (Dec 20): stops in between. A job can pick up or drop off at more addresses
-- between the first pickup and the final drop-off (e.g. a storage unit, then a relative's house, then the new house).
-- Each stop: {"kind": "pickup" | "dropoff", "address": "...", "house": {...}}, in order.
alter table public.jobs add column if not exists stops jsonb not null default '[]'::jsonb;
alter table public.quotes add column if not exists stops jsonb not null default '[]'::jsonb;

-- When the customer signs the estimate online, the job gets the stops too.
create or replace function public.accept_quote(p_token text, p_signature text, p_name text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  q public.quotes%rowtype;
  today date := (now() at time zone 'America/Los_Angeles')::date;
  new_job uuid;
begin
  select * into q from public.quotes where share_token = p_token and length(p_token) >= 40 for update;
  if not found or q.customer_view is null then return 'not_found'; end if;
  if q.accepted_at is not null or q.job_id is not null then return 'already'; end if;
  if q.status = 'declined' then return 'closed'; end if;
  if q.valid_until is not null and today > q.valid_until then return 'expired'; end if;
  if q.move_date is null or q.move_date < today then return 'date'; end if;
  if coalesce(trim(p_name), '') = '' then return 'name'; end if;
  if p_signature is null or p_signature not like 'data:image/png;base64,%' or length(p_signature) < 1500 or length(p_signature) > 600000 then
    return 'signature';
  end if;

  insert into public.jobs (
    job_date, start_time, est_hours, pickup_address, pickup_house, dropoff_address, dropoff_house, stops,
    customer_name, customer_phone, job_type, truck, status, movers_needed, heavy_items, notes, nte, quote_id,
    miles_out, miles_between, miles_back, drive_min, drive_back_min, flat_price, truck_rate, rate_override
  ) values (
    q.move_date, q.start_time, greatest(coalesce(q.est_hours, 3), 3), q.pickup_address, q.pickup_house, q.dropoff_address, q.dropoff_house, q.stops,
    q.customer_name, q.customer_phone, q.job_type, q.truck, 'booked', q.movers, q.heavy_items,
    concat_ws(E'\n', case when q.size <> '' then 'Size: ' || q.size end, nullif(q.notes, ''), 'Booked by the customer online (signed estimate).'),
    coalesce(q.nte, (q.customer_view->>'nte')::numeric), q.id,
    q.miles_out, q.miles_between, q.miles_back, q.drive_out_min, q.drive_back_min,
    case when q.pricing = 'flat' then q.flat_price end, q.truck_rate, q.rate_override
  ) returning id into new_job;

  update public.quotes set
    customer_signature = p_signature,
    customer_signed_name = left(trim(p_name), 120),
    accepted_at = now(),
    status = 'booked',
    job_id = new_job
  where id = q.id;
  return 'booked';
end
$$;
