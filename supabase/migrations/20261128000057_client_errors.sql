-- Crashes seen by people in the member app or the admin, reported by the page itself so the
-- platform owner can see and fix them. No personal data: message, stack, screen path, browser.
-- Kept 30 days (nightly job removes older rows).
create table public.client_errors (
  id bigint generated always as identity primary key,
  app text not null check (app in ('member', 'admin')),
  message text not null check (length(message) <= 500),
  stack text check (length(stack) <= 4000),
  path text check (length(path) <= 300),
  user_agent text check (length(user_agent) <= 300),
  release text check (length(release) <= 40),
  created_at timestamptz not null default now()
);
create index client_errors_created_idx on public.client_errors (created_at desc);
alter table public.client_errors enable row level security;
revoke all on public.client_errors from anon, authenticated;
create policy client_errors_api on public.client_errors for all to grit_api using (true) with check (true);
