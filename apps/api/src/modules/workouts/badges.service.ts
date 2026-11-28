import { sql, type Kysely } from 'kysely';
import type { DB } from '@grit/database';
import { BADGE_LEVELS, type BadgesDto } from '@grit/validation';
import { withStaffTx } from '../../database/tx';
import type { Actor } from '../../middleware/auth';

const TZ = 'Europe/Belgrade';

/**
 * Badges are computed from what is already recorded (nothing is stored): workouts logged, best
 * run of weeks in a row with a workout, and, for gym members, entry days and classes attended.
 */
export async function myBadges(db: Kysely<DB>, actor: Actor): Promise<BadgesDto> {
  return withStaffTx(db, async (tx) => {
    const r = await sql<{
      workouts: number;
      streak: number;
      visits: number | null;
      classes: number | null;
      is_member: boolean;
    }>`
      with w as (
        select distinct date_trunc('week', started_at at time zone ${TZ})::date as wk
        from public.workout_sessions where user_id = ${actor.userId} and deleted_at is null
      ), g as (
        select wk - (row_number() over (order by wk))::int * 7 as grp from w
      ), m as (
        select id from public.members
        where user_id = ${actor.userId} and deactivated_at is null limit 1
      )
      select
        (select count(*)::int from public.workout_sessions
          where user_id = ${actor.userId} and deleted_at is null) as workouts,
        coalesce((select max(n)::int from (select count(*) n from g group by grp) x), 0) as streak,
        (select count(distinct (a.occurred_at at time zone ${TZ})::date)::int
          from public.attendance_attempts a join m on m.id = a.member_id
          where a.result = 'granted') as visits,
        (select count(*)::int from public.bookings b join m on m.id = b.member_id
          where b.status = 'attended') as classes,
        exists (select 1 from m) as is_member`
      .execute(tx)
      .then((x) => x.rows[0]!);
    const out: BadgesDto = [
      { kind: 'workouts', value: r.workouts, levels: BADGE_LEVELS.workouts },
      { kind: 'streak', value: r.streak, levels: BADGE_LEVELS.streak },
    ];
    if (r.is_member)
      out.push(
        { kind: 'visits', value: r.visits ?? 0, levels: BADGE_LEVELS.visits },
        { kind: 'classes', value: r.classes ?? 0, levels: BADGE_LEVELS.classes },
      );
    return out;
  });
}
