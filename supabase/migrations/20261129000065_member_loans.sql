-- Loans ("zaduženja"): things the desk lends a member (towel, lock, gloves...), so the gym knows
-- who has what. Together with unpaid café orders this is the member's open tab, shown when the
-- desk scans the member's code and in the member's own app.
create table public.member_loans (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null default public.current_club_id() references public.clubs (id) on delete cascade,
  member_id uuid not null references public.members (id) on delete cascade,
  item text not null check (length(trim(item)) between 1 and 60),
  note text check (note is null or length(note) <= 200),
  lent_at timestamptz not null default now(),
  lent_by uuid references public.profiles (id) on delete set null,
  returned_at timestamptz,
  returned_by uuid references public.profiles (id) on delete set null
);
create index member_loans_open_idx on public.member_loans (club_id, lent_at desc) where returned_at is null;
create index member_loans_member_idx on public.member_loans (member_id, lent_at desc);

alter table public.member_loans enable row level security;
create policy member_loans_api on public.member_loans for all to grit_api using (true) with check (true);
create policy member_loans_club on public.member_loans as restrictive for all to grit_api, anon, authenticated
  using (club_id = public.current_club_id()) with check (club_id = public.current_club_id());

insert into public.permissions (key, description) values
  ('loans.manage', 'Lend items to members, mark them returned, and see open tabs (loans and unpaid café orders)')
on conflict (key) do nothing;
insert into public.role_permissions (club_id, role_id, permission_key)
select r.club_id, r.id, 'loans.manage' from public.roles r
where r.key in ('owner', 'manager', 'reception', 'cafe_staff')
on conflict do nothing;
