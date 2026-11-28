-- Web push (the app added to a phone's home screen, or open in a browser). Each subscription is
-- also a row in push_tokens (token 'web:<hash>'), so everything that checks "has a device" works.
create table public.web_push_subscriptions (
  token text primary key references public.push_tokens (token) on delete cascade,
  endpoint text not null unique check (endpoint ~ '^https://' and length(endpoint) <= 1000),
  p256dh text not null check (length(p256dh) <= 200),
  auth text not null check (length(auth) <= 100),
  created_at timestamptz not null default now()
);
alter table public.web_push_subscriptions enable row level security;
revoke all on public.web_push_subscriptions from anon, authenticated;
create policy web_push_subscriptions_api on public.web_push_subscriptions for all to grit_api
  using (true) with check (true);

-- Server-made secrets (e.g. the web push key pair), readable only by the API's own connection.
create table public.app_secrets (
  key text primary key,
  value text not null,
  created_at timestamptz not null default now()
);
alter table public.app_secrets enable row level security;
revoke all on public.app_secrets from anon, authenticated, grit_api;
