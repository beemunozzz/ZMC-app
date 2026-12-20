-- ZMC Hub, step 36 (Dec 20): "Pre-job" photos (a walkthrough or estimate visit before move day).
-- "Before" stays for photos the crew takes on move day when they arrive.
alter table public.job_photos drop constraint if exists job_photos_kind_check;
alter table public.job_photos add constraint job_photos_kind_check check (kind in ('items', 'prejob', 'before', 'damage', 'after'));
