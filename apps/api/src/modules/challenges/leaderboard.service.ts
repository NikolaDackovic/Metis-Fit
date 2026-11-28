import { sql, type Kysely } from 'kysely';
import type { DB } from '@grit/database';
import type { LeaderboardDto } from '@grit/validation';
import { withStaffTx } from '../../database/tx';
import type { Actor } from '../../middleware/auth';

const TZ = 'Europe/Belgrade';
const TOP = 20;

/** "Nikola D." - others never see a full last name. */
const shortName = (first: string, last: string) =>
  `${first.trim()}${last.trim() ? ` ${last.trim()[0]!.toUpperCase()}.` : ''}`;

export function createLeaderboardService(db: Kysely<DB>) {
  const myMember = (tx: Parameters<Parameters<typeof withStaffTx>[1]>[0], actor: Actor) =>
    tx
      .selectFrom('members')
      .select(['id', 'leaderboard_visible'])
      .where('user_id', '=', actor.userId)
      .where('deactivated_at', 'is', null)
      .executeTakeFirst();

  return {
    /** This month's ranking of days with a gym entry, plus my own count and place. */
    get: (actor: Actor): Promise<LeaderboardDto | null> =>
      withStaffTx(db, async (tx) => {
        const me = await myMember(tx, actor);
        if (!me) return null;
        const rows = await sql<{
          id: string;
          first_name: string;
          last_name: string;
          visible: boolean;
          days: number;
        }>`
          with v as (
            select m.id, m.first_name, m.last_name, m.leaderboard_visible as visible,
                   count(distinct (a.occurred_at at time zone ${TZ})::date)::int as days
            from public.members m
            join public.attendance_attempts a on a.member_id = m.id and a.result = 'granted'
             and (a.occurred_at at time zone ${TZ})::date >= date_trunc('month', public.club_today())::date
            where m.deactivated_at is null and m.anonymized_at is null
              and (m.leaderboard_visible or m.id = ${me.id})
            group by m.id
          )
          select v.* from v
          order by days desc, first_name, id`
          .execute(tx)
          .then((x) => x.rows);
        const month = await sql<{ m: string }>`select to_char(public.club_today(), 'YYYY-MM') as m`
          .execute(tx)
          .then((x) => x.rows[0]!.m);
        const listed = rows.filter((r) => r.visible);
        // Standard competition ranking: equal days share a place (1, 2, 2, 4).
        const rankOf = (days: number) => 1 + listed.filter((r) => r.days > days).length;
        const mine = rows.find((r) => r.id === me.id);
        const myDays = mine?.days ?? 0;
        return {
          month,
          visible: me.leaderboard_visible,
          me: { days: myDays, rank: myDays > 0 ? rankOf(myDays) : null },
          top: listed.slice(0, TOP).map((r) => ({
            rank: rankOf(r.days),
            name: shortName(r.first_name, r.last_name),
            days: r.days,
            isMe: r.id === me.id,
          })),
        };
      }),

    setVisible: (actor: Actor, visible: boolean) =>
      withStaffTx(db, async (tx) => {
        await tx
          .updateTable('members')
          .set({ leaderboard_visible: visible })
          .where('user_id', '=', actor.userId)
          .where('deactivated_at', 'is', null)
          .execute();
      }),
  };
}
