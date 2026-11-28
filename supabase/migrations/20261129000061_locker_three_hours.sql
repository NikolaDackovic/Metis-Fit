-- A visit and its locker end by themselves after 3 hours (was 5); each gym can change it in the
-- admin (Club > Occupancy). Gyms that kept the old default move to the new one.
update public.settings set value = '3'::jsonb
 where key = 'visits.auto_close_hours' and value = '5'::jsonb;
