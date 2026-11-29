-- More about the person in their profile (they fill and change it themselves): gender, date of
-- birth and training experience. Gender also decides which changing room's lockers a member sees;
-- a room without a gender is shared (unisex). Training experience tunes the suggested workout.
alter table public.profiles
  add column gender text check (gender in ('male', 'female', 'other')),
  add column birth_date date check (birth_date >= date '1900-01-01'),
  add column training_level text check (training_level in ('beginner', 'intermediate', 'advanced'));

alter table public.changing_rooms
  add column gender text check (gender in ('male', 'female'));
update public.changing_rooms set gender = 'male' where key = 'men' and gender is null;
update public.changing_rooms set gender = 'female' where key = 'women' and gender is null;

-- The person edits these themselves (API runs their profile changes as `authenticated`).
grant update (gender, birth_date, training_level) on public.profiles to authenticated;
