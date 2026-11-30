-- ZMC Hub, step 31 (Nov 30): one copy of each person's home address and emergency contact.
-- Before, Zach's Employee page saved them in crew_pay and the crew's My info saved them in crew_profile,
-- so the two drifted apart. From now on both screens use crew_profile. This fills its blanks from
-- what Zach typed; anything the crew member filled in themselves is kept. crew_pay's old copies are left as they were.
insert into public.crew_profile (crew_id, address, emergency_name, emergency_phone)
select pa.crew_id, coalesce(pa.address, ''), coalesce(pa.emergency_name, ''), coalesce(pa.emergency_phone, '')
from public.crew_pay pa
where (coalesce(pa.address, '') <> '' or coalesce(pa.emergency_name, '') <> '' or coalesce(pa.emergency_phone, '') <> '')
on conflict (crew_id) do update set
  address = case when public.crew_profile.address = '' then excluded.address else public.crew_profile.address end,
  emergency_name = case when public.crew_profile.emergency_name = '' then excluded.emergency_name else public.crew_profile.emergency_name end,
  emergency_phone = case when public.crew_profile.emergency_phone = '' then excluded.emergency_phone else public.crew_profile.emergency_phone end;
