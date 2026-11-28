import { createLoanBody, idParams, memberTabDto, tabsOverviewDto } from '@grit/validation';
import { access, defineRoute } from '../../shared/route';
import { createLoanService } from './loans.service';

const TAG = ['Loans'];
const svc = (deps: { db: Parameters<typeof createLoanService>[0] }) => createLoanService(deps.db);

export const loanRoutes = [
  defineRoute({
    method: 'get',
    path: '/admin/loans',
    access: access.can('loans.manage'),
    summary: 'Open tabs: everything lent out now and members with unpaid café orders',
    tags: TAG,
    response: tabsOverviewDto,
    handler: async ({ deps }) => ({ data: await svc(deps).overview() }),
  }),
  defineRoute({
    method: 'get',
    path: '/admin/members/:id/tab',
    access: access.can('loans.manage'),
    summary: "A member's tab: loans and unpaid café orders",
    tags: TAG,
    params: idParams,
    response: memberTabDto,
    handler: async ({ params, deps }) => ({ data: await svc(deps).memberTab(params.id) }),
  }),
  defineRoute({
    method: 'post',
    path: '/admin/members/:id/loans',
    access: access.can('loans.manage'),
    summary: 'Lend something to a member (towel, lock...)',
    tags: TAG,
    params: idParams,
    body: createLoanBody,
    response: memberTabDto,
    handler: async ({ actor, req, params, body, deps }) => ({
      status: 201,
      data: await svc(deps).lend(actor!, req, params.id, body.item, body.note),
    }),
  }),
  defineRoute({
    method: 'post',
    path: '/admin/loans/:id/return',
    access: access.can('loans.manage'),
    summary: 'Mark a lent item as returned',
    tags: TAG,
    params: idParams,
    response: memberTabDto,
    handler: async ({ actor, req, params, deps }) => ({
      data: await svc(deps).giveBack(actor!, req, params.id),
    }),
  }),
  defineRoute({
    method: 'get',
    path: '/me/tab',
    access: access.self,
    summary: 'What I have borrowed and café orders I have not paid yet',
    tags: TAG,
    response: memberTabDto.nullable(),
    handler: async ({ actor, deps }) => ({ data: await svc(deps).mine(actor!) }),
  }),
];
