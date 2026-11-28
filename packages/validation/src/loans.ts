import { z } from 'zod';

/** Something the desk lent a member (towel, lock...). */
export const loanDto = z.object({
  id: z.string(),
  memberId: z.string(),
  memberName: z.string(),
  memberNumber: z.string(),
  item: z.string(),
  note: z.string().nullable(),
  lentAt: z.string(),
  lentByName: z.string().nullable(),
  returnedAt: z.string().nullable(),
});
export type LoanDto = z.infer<typeof loanDto>;

export const unpaidOrderDto = z.object({
  id: z.string(),
  number: z.number(),
  total: z.number(),
  currency: z.string(),
  createdAt: z.string(),
  items: z.string(),
});
export type UnpaidOrderDto = z.infer<typeof unpaidOrderDto>;

/** A member's open tab: what they have borrowed and café orders not paid yet. */
export const memberTabDto = z.object({
  loans: z.array(loanDto),
  unpaidOrders: z.array(unpaidOrderDto),
  unpaidTotal: z.number(),
  currency: z.string(),
});
export type MemberTabDto = z.infer<typeof memberTabDto>;

/** The desk's overview: everything lent out now, and who owes for café orders. */
export const tabsOverviewDto = z.object({
  loans: z.array(loanDto),
  debts: z.array(
    z.object({
      memberId: z.string(),
      memberName: z.string(),
      memberNumber: z.string(),
      orders: z.number(),
      total: z.number(),
      currency: z.string(),
    }),
  ),
});
export type TabsOverviewDto = z.infer<typeof tabsOverviewDto>;

export const createLoanBody = z.object({
  item: z.string().trim().min(1).max(60),
  note: z.string().trim().max(200).optional(),
});
