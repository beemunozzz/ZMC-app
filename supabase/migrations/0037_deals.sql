-- ZMC Hub, step 38 (Dec 20): deals. Special rates for returning customers, free movers and discounts.
-- One "deal" per quote / job / invoice (a saved copy, so later price changes don't touch it), and a customer's
-- saved special rates on their customer page (customer_notes.deal), filled in when Zach quotes that phone number.
-- Format: { rate, extra_rate, allin_rate, label, free_movers, discount_kind ('$' or '%'), discount_value,
--           discount_reason, flat_gift, flat_discount }. Empty {} = no deal.
alter table public.quotes add column if not exists deal jsonb not null default '{}'::jsonb;
alter table public.jobs add column if not exists deal jsonb not null default '{}'::jsonb;
alter table public.invoices add column if not exists deal jsonb not null default '{}'::jsonb;
alter table public.customer_notes add column if not exists deal jsonb not null default '{}'::jsonb;

-- When the customer signs the estimate online, the job gets the deal too.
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
    job_date, start_time, est_hours, pickup_address, pickup_house, dropoff_address, dropoff_house, stops, truck_size, deal,
    customer_name, customer_phone, job_type, truck, status, movers_needed, heavy_items, notes, nte, quote_id,
    miles_out, miles_between, miles_back, drive_min, drive_back_min, flat_price, truck_rate, rate_override
  ) values (
    q.move_date, q.start_time, greatest(coalesce(q.est_hours, 3), 3), q.pickup_address, q.pickup_house, q.dropoff_address, q.dropoff_house, q.stops, q.truck_size, q.deal,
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

-- Invoices keep their own rates (adjusted at the end of the job if needed). rates_saved = false on older
-- invoices, which still read the rates from their job.
alter table public.invoices add column if not exists rates_saved boolean not null default false;
alter table public.invoices add column if not exists rate_override numeric;
alter table public.invoices add column if not exists truck_rate numeric;
alter table public.invoices add column if not exists flat_price numeric;

-- Only the owner can change an invoice's rates, deal or flat price after it's saved (same lock as the hours).
create or replace function public.invoice_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (new.hours_verified_at, new.verified_hours, new.verified_movers, new.signature, new.signed_name, new.signed_at, new.job_id, new.created_by)
     is distinct from
     (old.hours_verified_at, old.verified_hours, old.verified_movers, old.signature, old.signed_name, old.signed_at, old.job_id, old.created_by) then
    raise exception 'ZMC: what the customer verified and signed can''t be changed';
  end if;

  if (new.hours, new.movers, new.truck, new.miles_out, new.miles_between, new.miles_back, new.labor, new.trip, new.truck_charge, new.total, new.nte, new.deal, new.rate_override, new.truck_rate, new.flat_price, new.rates_saved)
     is distinct from
     (old.hours, old.movers, old.truck, old.miles_out, old.miles_between, old.miles_back, old.labor, old.trip, old.truck_charge, old.total, old.nte, old.deal, old.rate_override, old.truck_rate, old.flat_price, old.rates_saved) then
    if public.my_role() is distinct from 'owner' then
      raise exception 'ZMC: only the owner can change the hours on an invoice';
    end if;
    new.owner_edited_at := now();
  end if;
  return new;
end
$$;
revoke execute on function public.invoice_guard() from public, anon, authenticated;

