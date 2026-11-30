-- METIS FIT - 075: "Were you at the training?" A member answers for a booked group class or a
-- session with a trainer once it has started (the app asks, and a push is sent at the start).
-- Only trainings that happened count towards the calories burned in "My day": marked attended by
-- the trainer, or confirmed here by the member. The trainer's mark wins when both exist.
-- Personal data of the account (like workouts): no club, deleted with the account.

create table public.training_checks (
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('class', 'appointment')),
  -- bookings.id for a class, trainer_appointments.id for a session with a trainer.
  ref_id uuid not null,
  attended boolean not null,
  answered_at timestamptz not null default now(),
  primary key (user_id, kind, ref_id)
);

alter table public.training_checks enable row level security;
revoke all on public.training_checks from anon, authenticated;
create policy training_checks_api on public.training_checks for all to grit_api using (true) with check (true);
