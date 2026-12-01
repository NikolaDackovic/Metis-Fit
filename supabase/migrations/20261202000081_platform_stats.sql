-- METIS FIT - 081: numbers across all gyms for the platform owner's admin.
-- The API never bypasses the per-gym isolation (RLS); these read-only functions return only
-- counts (no personal data) and can be called only by the API role, which allows them only to
-- the platform owner.

-- Per gym: members, app users, visits, staff, trainers.
create or replace function public.platform_gym_stats(p_today date)
returns table (
  club_id uuid, members int, app_users int, visits30 int, visits_today int,
  last_visit timestamptz, bookings30 int, staff int, trainers int
)
language sql stable security definer set search_path = '' as $$
  select c.id,
    (select count(*)::int from public.members m
       where m.club_id = c.id and m.deactivated_at is null and m.anonymized_at is null),
    (select count(*)::int from public.members m
       where m.club_id = c.id and m.deactivated_at is null and m.user_id is not null),
    (select count(distinct (a.member_id, (a.occurred_at at time zone 'Europe/Belgrade')::date))::int
       from public.attendance_attempts a
       where a.club_id = c.id and a.result = 'granted' and a.occurred_at >= p_today - 30),
    (select count(distinct a.member_id)::int from public.attendance_attempts a
       where a.club_id = c.id and a.result = 'granted'
         and (a.occurred_at at time zone 'Europe/Belgrade')::date = p_today),
    (select max(a.occurred_at) from public.attendance_attempts a
       where a.club_id = c.id and a.result = 'granted'),
    (select count(*)::int from public.bookings b
       where b.club_id = c.id and b.created_at >= p_today - 30),
    (select count(distinct ur.user_id)::int from public.user_roles ur
       join public.roles r on r.id = ur.role_id
       where ur.club_id = c.id and r.key <> 'member'),
    (select count(*)::int from public.trainers t where t.club_id = c.id and t.archived_at is null)
  from public.clubs c;
$$;

-- All gyms together, for the overview.
create or replace function public.platform_usage(p_today date)
returns table (
  members int, app_accounts int, new_members_month int, visits_today int, visits_month int,
  bookings_today int, bookings_month int, cafe_orders_today int
)
language sql stable security definer set search_path = '' as $$
  select
    (select count(*)::int from public.members m where m.deactivated_at is null and m.anonymized_at is null),
    (select count(*)::int from public.profiles),
    (select count(*)::int from public.members m where m.created_at >= date_trunc('month', p_today)),
    (select count(distinct (a.club_id, a.member_id))::int from public.attendance_attempts a
       where a.result = 'granted' and (a.occurred_at at time zone 'Europe/Belgrade')::date = p_today),
    (select count(distinct (a.club_id, a.member_id, (a.occurred_at at time zone 'Europe/Belgrade')::date))::int
       from public.attendance_attempts a
       where a.result = 'granted' and a.occurred_at >= date_trunc('month', p_today)),
    (select count(*)::int from public.bookings b where (b.created_at at time zone 'Europe/Belgrade')::date = p_today),
    (select count(*)::int from public.bookings b where b.created_at >= date_trunc('month', p_today)),
    (select count(*)::int from public.cafe_orders o where (o.created_at at time zone 'Europe/Belgrade')::date = p_today);
$$;

-- System health: emails, crash reports, background jobs, database size.
create or replace function public.platform_health()
returns table (
  emails_sent_24h int, emails_failed_24h int, client_errors_24h int,
  last_notification_at timestamptz, db_size_mb int
)
language sql stable security definer set search_path = '' as $$
  select
    (select count(*)::int from public.email_outbox o where o.status = 'sent' and o.sent_at > now() - interval '24 hours'),
    (select count(*)::int from public.email_outbox o
       where o.status = 'failed' and o.created_at > now() - interval '24 hours'),
    (select count(*)::int from public.client_errors e where e.created_at > now() - interval '24 hours'),
    (select max(n.created_at) from public.notifications n),
    (pg_database_size(current_database()) / 1048576)::int;
$$;

-- Emails that did not go out (last 30 days), newest first: what, where and why.
create or replace function public.platform_email_problems(p_limit int)
returns table (id uuid, created_at timestamptz, gym text, kind text, status text, error text)
language sql stable security definer set search_path = '' as $$
  select o.id, o.created_at, c.name, o.kind, o.status, coalesce(o.last_error, o.skip_reason)
  from public.email_outbox o join public.clubs c on c.id = o.club_id
  where o.status in ('failed', 'expired')
     or (o.status = 'pending' and o.attempts > 0)
  order by o.created_at desc
  limit least(p_limit, 200);
$$;

do $$
declare f text;
begin
  foreach f in array array['platform_gym_stats(date)', 'platform_usage(date)', 'platform_health()',
                           'platform_email_problems(int)'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to grit_api', f);
  end loop;
end $$;
