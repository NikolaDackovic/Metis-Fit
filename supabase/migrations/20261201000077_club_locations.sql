-- METIS FIT - 077: where each gym is, for the map of all gyms in the app. The API finds the
-- coordinates from the gym's address once (OpenStreetMap geocoding; only the gym's public address
-- is sent) and keeps them here. Changing the address in the admin clears them, so they are found
-- again for the new address.

alter table public.clubs
  add column lat double precision check (lat is null or lat between -90 and 90),
  add column lng double precision check (lng is null or lng between -180 and 180),
  add column geocoded_at timestamptz;

-- The public address of every gym (settings are isolated per gym, like the logo in 056).
create or replace function public.club_addresses()
returns table (club_id uuid, address text)
language sql stable security definer set search_path = '' as $$
  select s.club_id, s.value #>> '{}' from public.settings s where s.key = 'club.address';
$$;
revoke execute on function public.club_addresses() from public, anon, authenticated;
grant execute on function public.club_addresses() to grit_api;

create or replace function public.club_address_changed()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.key = 'club.address' and (tg_op = 'INSERT' or new.value is distinct from old.value) then
    update public.clubs set lat = null, lng = null, geocoded_at = null where id = new.club_id;
  end if;
  return new;
end;
$$;
create trigger settings_club_address after insert or update on public.settings
  for each row execute function public.club_address_changed();
