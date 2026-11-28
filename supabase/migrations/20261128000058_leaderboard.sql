-- Monthly ranking of gym visits. Only members who turn it on are shown to others (first name and
-- last initial); everyone still sees their own count and place.
alter table public.members add column leaderboard_visible boolean not null default false;
