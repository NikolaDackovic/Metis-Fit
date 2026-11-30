-- METIS FIT - 076: the nutrition calculator belongs to the account, like workouts and the food
-- log (036). Anyone can make a plan, also before joining a gym, and it stays when changing gym.
-- Deleting the account deletes the plans (profiles cascade).

alter table public.nutrition_plans
  add column user_id uuid references public.profiles (id) on delete cascade;
update public.nutrition_plans n set user_id = m.user_id
  from public.members m where m.id = n.member_id;
-- A plan whose membership has no account any more (erased member) has no owner.
delete from public.nutrition_plans where user_id is null;
alter table public.nutrition_plans alter column user_id set not null;

-- No gym any more: drop the per-gym rule and the membership link.
drop policy if exists nutrition_plans_club on public.nutrition_plans;
drop policy if exists nutrition_plans_self on public.nutrition_plans;
drop index if exists public.nutrition_plans_member_idx;
alter table public.nutrition_plans drop column member_id;
alter table public.nutrition_plans drop column club_id;
create index nutrition_plans_user_idx on public.nutrition_plans (user_id, created_at desc);
create policy nutrition_plans_self on public.nutrition_plans for select to authenticated
  using (user_id = auth.uid());
