-- METIS FIT - 080: the platform owner's side of each gym: subscription and billing.
-- Kept apart from public.clubs on purpose: clubs is readable by the apps (active gyms), these
-- tables are not (no grants to anon/authenticated; only the API reads them, for the platform
-- owner). A gym is "paid" while paid_until is today or later, "trial" while trial_until is, else
-- "expired". Nothing is blocked automatically yet; the platform owner sees it and decides.

create table public.platform_club_accounts (
  club_id uuid primary key references public.clubs (id) on delete cascade,
  plan text not null default 'Trial' check (length(trim(plan)) between 1 and 40),
  -- Monthly price in minor units (para), for the MRR.
  monthly_price integer not null default 0 check (monthly_price >= 0),
  currency text not null default 'RSD' check (currency ~ '^[A-Z]{3}$'),
  trial_until date,
  paid_until date,
  -- Billing data (for invoices), all optional.
  legal_name text check (legal_name is null or length(legal_name) <= 160),
  pib text check (pib is null or pib ~ '^[0-9]{9}$'),
  mb text check (mb is null or mb ~ '^[0-9]{8}$'),
  billing_address text check (billing_address is null or length(billing_address) <= 200),
  contact_name text check (contact_name is null or length(contact_name) <= 120),
  contact_phone text check (contact_phone is null or length(contact_phone) <= 30),
  contact_email text check (contact_email is null or length(contact_email) <= 160),
  note text check (note is null or length(note) <= 2000),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null
);
create trigger platform_club_accounts_updated_at before update on public.platform_club_accounts
  for each row execute function public.set_updated_at();

create table public.platform_payments (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs (id) on delete cascade,
  amount integer not null check (amount > 0),
  currency text not null default 'RSD' check (currency ~ '^[A-Z]{3}$'),
  paid_on date not null,
  months integer not null default 1 check (months between 0 and 36),
  -- The period this payment extended (paid_until before and after).
  period_from date,
  period_to date,
  note text check (note is null or length(note) <= 500),
  recorded_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  voided_at timestamptz,
  void_reason text check (void_reason is null or length(void_reason) <= 300)
);
create index platform_payments_club_idx on public.platform_payments (club_id, paid_on desc);
create index platform_payments_paid_on_idx on public.platform_payments (paid_on);

alter table public.platform_club_accounts enable row level security;
alter table public.platform_payments enable row level security;
revoke all on public.platform_club_accounts, public.platform_payments from anon, authenticated;
create policy platform_club_accounts_api on public.platform_club_accounts for all to grit_api using (true) with check (true);
create policy platform_payments_api on public.platform_payments for all to grit_api using (true) with check (true);

-- Every gym gets an account row: existing gyms start with a 30-day trial from today
-- (the default gym is the platform's own and has no end date).
insert into public.platform_club_accounts (club_id, plan, trial_until)
select c.id, case when c.is_default then 'Interno' else 'Trial' end,
       case when c.is_default then null else (now() at time zone 'Europe/Belgrade')::date + 30 end
from public.clubs c
on conflict (club_id) do nothing;

-- New gyms (self-registration) get a 30-day trial automatically.
create or replace function public.platform_account_for_new_club()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.platform_club_accounts (club_id, trial_until)
  values (new.id, (now() at time zone 'Europe/Belgrade')::date + 30)
  on conflict (club_id) do nothing;
  return new;
end $$;
create trigger clubs_platform_account after insert on public.clubs
  for each row execute function public.platform_account_for_new_club();
