import { z } from 'zod';
import {
  idParams,
  platformGymDetailDto,
  platformGymDto,
  platformOverviewDto,
  platformPaymentDto,
  platformPaymentsQuery,
  platformSystemDto,
  recordPlatformPaymentBody,
  updatePlatformAccountBody,
  voidPlatformPaymentBody,
} from '@grit/validation';
import { access, defineRoute } from '../../shared/route';
import { emailReady } from '../email/email';
import { createPlatformService } from './platform.service';

const TAG = ['Platform'];
const svc = (deps: { db: Parameters<typeof createPlatformService>[0] }) =>
  createPlatformService(deps.db);
const ok = z.object({ ok: z.literal(true) });
const STARTED_AT = new Date().toISOString();

/** The platform owner's admin (only platform admins; MFA required, see app.ts). */
export const platformRoutes = [
  defineRoute({
    method: 'get',
    path: '/platform/overview',
    access: access.platform,
    summary: 'Gyms by status, monthly revenue, usage today and this month, system health',
    tags: TAG,
    response: platformOverviewDto,
    handler: async ({ deps }) => ({ data: await svc(deps).overview() }),
  }),
  defineRoute({
    method: 'get',
    path: '/platform/gyms',
    access: access.platform,
    summary: 'Every gym with its subscription and usage',
    tags: TAG,
    response: z.array(platformGymDto),
    handler: async ({ deps }) => ({ data: await svc(deps).gyms() }),
  }),
  defineRoute({
    method: 'get',
    path: '/platform/gyms/:id',
    access: access.platform,
    summary: 'One gym: subscription, billing data, usage and payments',
    tags: TAG,
    params: idParams,
    response: platformGymDetailDto,
    handler: async ({ params, deps }) => ({ data: await svc(deps).gym(params.id) }),
  }),
  defineRoute({
    method: 'put',
    path: '/platform/gyms/:id/account',
    access: access.platform,
    summary: 'Plan, price, trial and paid-until dates, billing data and a private note',
    tags: TAG,
    params: idParams,
    body: updatePlatformAccountBody,
    response: ok,
    handler: async ({ params, body, actor, req, deps }) => ({
      data: await svc(deps).updateAccount(actor!, req, params.id, body),
    }),
  }),
  defineRoute({
    method: 'post',
    path: '/platform/gyms/:id/payments',
    access: access.platform,
    summary: 'Record a payment from the gym; extends paid-until by the months paid',
    tags: TAG,
    params: idParams,
    body: recordPlatformPaymentBody,
    response: z.object({ id: z.string(), paidUntil: z.string().nullable() }),
    handler: async ({ params, body, actor, req, deps }) => ({
      status: 201,
      data: await svc(deps).recordPayment(actor!, req, params.id, body),
    }),
  }),
  defineRoute({
    method: 'get',
    path: '/platform/payments',
    access: access.platform,
    summary: 'Payments from gyms (newest first)',
    tags: TAG,
    query: platformPaymentsQuery,
    response: z.array(platformPaymentDto),
    handler: async ({ query, deps }) => ({ data: await svc(deps).payments(query) }),
  }),
  defineRoute({
    method: 'post',
    path: '/platform/payments/:id/void',
    access: access.platform,
    summary: 'Void a payment (the paid-until date goes back when it was the last extension)',
    tags: TAG,
    params: idParams,
    body: voidPlatformPaymentBody,
    response: ok,
    handler: async ({ params, body, actor, req, deps }) => ({
      data: await svc(deps).voidPayment(actor!, req, params.id, body.reason),
    }),
  }),
  defineRoute({
    method: 'get',
    path: '/platform/system',
    access: access.platform,
    summary: 'Server version, database size, background jobs and emails that did not go out',
    tags: TAG,
    response: platformSystemDto,
    handler: async ({ deps }) => ({
      data: {
        ...(await svc(deps).system()),
        version: process.env.RENDER_GIT_COMMIT?.slice(0, 7) ?? null,
        startedAt: STARTED_AT,
        nodeEnv: deps.env.NODE_ENV,
        emailReady: emailReady(),
      },
    }),
  }),
];
