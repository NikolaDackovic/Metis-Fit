-- METIS FIT - 079: emails to members (Resend).
-- Every email is first written here (one row per member and reason, a dedupe key keeps it to
-- one), then a background step renders it in the member's language and sends it. Rows are kept
-- as the gym's sending log. The address is read at sending time (member email, else the email of
-- the member's account), so an email always goes to the current address.
-- Three sources: an announcement from the admin ("also by email"), membership ending in 7 and 3
-- days, and a payment receipt. A member can unsubscribe with the link in every email; receipts
-- are still sent (they confirm a payment the member made).

create table public.email_outbox (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null default public.current_club_id() references public.clubs (id) on delete cascade,
  member_id uuid not null references public.members (id) on delete cascade,
  kind text not null check (kind in ('announcement', 'membership_expiring', 'payment_receipt')),
  params jsonb not null default '{}'::jsonb,
  dedupe_key text not null,
  status text not null default 'pending'
    check (status in ('pending', 'sent', 'failed', 'skipped', 'expired')),
  attempts integer not null default 0,
  last_error text check (last_error is null or length(last_error) <= 500),
  -- Why a row was not sent: 'no_email' or 'unsubscribed'.
  skip_reason text,
  provider_id text,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  unique (member_id, dedupe_key)
);
create index email_outbox_pending_idx on public.email_outbox (created_at) where status = 'pending';
create index email_outbox_club_idx on public.email_outbox (club_id, created_at desc);

alter table public.email_outbox enable row level security;
revoke all on public.email_outbox from anon, authenticated;
create policy email_outbox_api on public.email_outbox for all to grit_api using (true) with check (true);
create policy email_outbox_club on public.email_outbox as restrictive for all to grit_api, anon, authenticated
  using (club_id = public.current_club_id()) with check (club_id = public.current_club_id());

-- The member asked not to get emails from the gym (link in the email). Receipts still go out.
alter table public.members add column email_opt_out_at timestamptz;

-- Announcements can also go out by email (to members without the app too).
alter table public.announcements
  add column send_email boolean not null default false,
  add column email_recipients integer not null default 0;
