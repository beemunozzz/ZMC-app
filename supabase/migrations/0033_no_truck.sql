-- ZMC Hub, step 33 (Dec 20): a third truck choice, "No truck" (e.g. moving things around the same property).
-- Priced like labor only. 'ours' = ZMC provides the truck, 'theirs' = the customer provides it.
alter table public.jobs drop constraint if exists jobs_truck_check;
alter table public.jobs add constraint jobs_truck_check check (truck in ('ours', 'theirs', 'none'));
alter table public.quotes drop constraint if exists quotes_truck_check;
alter table public.quotes add constraint quotes_truck_check check (truck in ('ours', 'theirs', 'none'));
alter table public.invoices drop constraint if exists invoices_truck_check;
alter table public.invoices add constraint invoices_truck_check check (truck in ('ours', 'theirs', 'none'));
