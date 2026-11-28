import type { Request } from 'express';
import { sql, type Kysely } from 'kysely';
import type { DB } from '@grit/database';
import type { LoanDto, MemberTabDto, TabsOverviewDto, UnpaidOrderDto } from '@grit/validation';
import { withStaffTx, type Tx } from '../../database/tx';
import type { Actor } from '../../middleware/auth';
import { writeAudit } from '../../shared/audit';
import { notFound } from '../../shared/errors';

/**
 * Loans and open tabs. The desk lends things (towel, lock...) and marks them returned; unpaid
 * café orders show next to them, so the gym knows who has what and who owes, without having to
 * charge on the spot.
 */
interface LoanRow {
  id: string;
  member_id: string;
  member_name: string;
  member_number: string;
  item: string;
  note: string | null;
  lent_at: Date;
  lent_by_name: string | null;
  returned_at: Date | null;
}
const toLoan = (r: LoanRow): LoanDto => ({
  id: r.id,
  memberId: r.member_id,
  memberName: r.member_name,
  memberNumber: r.member_number,
  item: r.item,
  note: r.note,
  lentAt: new Date(r.lent_at).toISOString(),
  lentByName: r.lent_by_name,
  returnedAt: r.returned_at ? new Date(r.returned_at).toISOString() : null,
});

async function loans(tx: Tx, where: { memberId?: string; open?: boolean }): Promise<LoanDto[]> {
  const rows = await sql<LoanRow>`
    select l.id, l.member_id, m.first_name || ' ' || m.last_name as member_name, m.member_number,
           l.item, l.note, l.lent_at, l.returned_at,
           nullif(trim(p.first_name || ' ' || p.last_name), '') as lent_by_name
    from public.member_loans l
    join public.members m on m.id = l.member_id
    left join public.profiles p on p.id = l.lent_by
    where (${where.memberId ?? null}::uuid is null or l.member_id = ${where.memberId ?? null}::uuid)
      and (${where.open ?? false} = false or l.returned_at is null)
    order by l.returned_at is not null, l.lent_at desc
    limit 200`
    .execute(tx)
    .then((r) => r.rows);
  return rows.map(toLoan);
}

async function unpaidOrders(tx: Tx, memberId: string): Promise<UnpaidOrderDto[]> {
  const rows = await sql<{
    id: string;
    number: number;
    total_amount: number;
    currency: string;
    created_at: Date;
    items: string | null;
  }>`
    select o.id, o.number, o.total_amount, o.currency, o.created_at,
           (select string_agg(i.qty || '× ' || i.name, ', ' order by i.name)
              from public.cafe_order_items i where i.order_id = o.id) as items
    from public.cafe_orders o
    where o.member_id = ${memberId} and o.payment_status <> 'paid' and o.status <> 'cancelled'
    order by o.created_at desc`
    .execute(tx)
    .then((r) => r.rows);
  return rows.map((r) => ({
    id: r.id,
    number: r.number,
    total: r.total_amount,
    currency: r.currency,
    createdAt: new Date(r.created_at).toISOString(),
    items: r.items ?? '',
  }));
}

async function tab(tx: Tx, memberId: string, open: boolean): Promise<MemberTabDto> {
  const [l, o] = await Promise.all([loans(tx, { memberId, open }), unpaidOrders(tx, memberId)]);
  return {
    loans: l,
    unpaidOrders: o,
    unpaidTotal: o.reduce((s, x) => s + x.total, 0),
    currency: o[0]?.currency ?? 'RSD',
  };
}

export function createLoanService(db: Kysely<DB>) {
  return {
    /** Desk: one member's tab (open loans first, then the last returned ones). */
    memberTab: (memberId: string) =>
      withStaffTx(db, async (tx) => {
        const m = await tx
          .selectFrom('members')
          .select('id')
          .where('id', '=', memberId)
          .executeTakeFirst();
        if (!m) throw notFound('member');
        return tab(tx, memberId, false);
      }),

    /** Desk overview: everything lent out now, and members with unpaid café orders. */
    overview: (): Promise<TabsOverviewDto> =>
      withStaffTx(db, async (tx) => {
        const debts = await sql<{
          member_id: string;
          member_name: string;
          member_number: string;
          orders: number;
          total: number;
          currency: string;
        }>`
          select o.member_id, m.first_name || ' ' || m.last_name as member_name, m.member_number,
                 count(*)::int as orders, sum(o.total_amount)::int as total, min(o.currency) as currency
          from public.cafe_orders o join public.members m on m.id = o.member_id
          where o.payment_status <> 'paid' and o.status <> 'cancelled'
          group by o.member_id, m.first_name, m.last_name, m.member_number
          order by total desc`
          .execute(tx)
          .then((r) => r.rows);
        return {
          loans: await loans(tx, { open: true }),
          debts: debts.map((d) => ({
            memberId: d.member_id,
            memberName: d.member_name,
            memberNumber: d.member_number,
            orders: d.orders,
            total: d.total,
            currency: d.currency,
          })),
        };
      }),

    lend: (actor: Actor, req: Request, memberId: string, item: string, note?: string) =>
      withStaffTx(db, async (tx) => {
        const m = await tx
          .selectFrom('members')
          .select('id')
          .where('id', '=', memberId)
          .executeTakeFirst();
        if (!m) throw notFound('member');
        const row = await tx
          .insertInto('member_loans')
          .values({ member_id: memberId, item, note: note || null, lent_by: actor.userId })
          .returning('id')
          .executeTakeFirstOrThrow();
        await writeAudit(tx, actor, req, {
          action: 'loan.lend',
          entityType: 'member_loan',
          entityId: row.id,
          diff: { after: { memberId, item } },
        });
        return tab(tx, memberId, false);
      }),

    giveBack: (actor: Actor, req: Request, loanId: string) =>
      withStaffTx(db, async (tx) => {
        const l = await tx
          .updateTable('member_loans')
          .set({ returned_at: new Date(), returned_by: actor.userId })
          .where('id', '=', loanId)
          .where('returned_at', 'is', null)
          .returning(['id', 'member_id'])
          .executeTakeFirst();
        if (!l) throw notFound('loan');
        await writeAudit(tx, actor, req, {
          action: 'loan.return',
          entityType: 'member_loan',
          entityId: l.id,
          diff: null,
        });
        return tab(tx, l.member_id, false);
      }),

    /** Member app: what I have borrowed and what I have not paid yet, at my current gym. */
    mine: (actor: Actor) =>
      withStaffTx(db, async (tx) => {
        const m = await tx
          .selectFrom('members')
          .select('id')
          .where('user_id', '=', actor.userId)
          .where('deactivated_at', 'is', null)
          .executeTakeFirst();
        if (!m) return null;
        return tab(tx, m.id, true);
      }),
  };
}
