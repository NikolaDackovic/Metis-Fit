-- Personal habit reminders, chosen by the member: water during the day (only while today's goal
-- is not reached) and a "time to wind down" 30 minutes before the bedtime they set.
alter table public.notification_preferences
  add column water_reminder boolean not null default false,
  add column bedtime time;
