-- How to do an exercise, in pictures: media keys (start and end position), one style for all
-- (photos from the public-domain free-exercise-db). Empty when there is no picture yet.
alter table public.exercises add column images text[] not null default '{}';
