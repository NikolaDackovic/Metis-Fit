import { z } from 'zod';
import { withStaffTx } from '../../database/tx';
import { createAttemptLimiter } from '../../shared/attempt-limiter';
import { access, defineRoute } from '../../shared/route';

const TAG = ['Platform'];
/** Per IP: a page stuck in a crash loop must not flood the table. */
export const clientErrorLimiter = createAttemptLimiter({ max: 10, windowMs: 60_000 });

const clip = (n: number) =>
  z
    .string()
    .transform((v) => v.slice(0, n))
    .optional();

const reportBody = z.object({
  app: z.enum(['member', 'admin']),
  message: z
    .string()
    .min(1)
    .transform((v) => v.slice(0, 500)),
  stack: clip(4000),
  // Path only: query strings and hashes can carry tokens, so they are dropped.
  path: clip(300).transform((v) => v?.split(/[?#]/)[0]),
  release: clip(40),
});

const clientErrorDto = z.object({
  id: z.string(),
  app: z.string(),
  message: z.string(),
  stack: z.string().nullable(),
  path: z.string().nullable(),
  userAgent: z.string().nullable(),
  release: z.string().nullable(),
  createdAt: z.string(),
});

export const clientErrorRoutes = [
  defineRoute({
    method: 'post',
    path: '/public/client-errors',
    access: access.public,
    summary: 'A page reports a crash it hit (no personal data)',
    tags: TAG,
    body: reportBody,
    response: z.object({ ok: z.literal(true) }),
    handler: async ({ body, req, deps }) => {
      if (deps.env.NODE_ENV !== 'test') clientErrorLimiter.hit(req.ip ?? 'unknown');
      await withStaffTx(deps.db, (tx) =>
        tx
          .insertInto('client_errors')
          .values({
            app: body.app,
            message: body.message,
            stack: body.stack ?? null,
            path: body.path ?? null,
            release: body.release ?? null,
            user_agent: (req.get('user-agent') ?? '').slice(0, 300) || null,
          })
          .execute(),
      );
      deps.logger.warn({ app: body.app, path: body.path, msg: body.message }, 'client error');
      return { status: 201, data: { ok: true as const } };
    },
  }),
  defineRoute({
    method: 'get',
    path: '/platform/client-errors',
    access: access.platform,
    summary: 'Latest crashes from the app and the admin (last 30 days)',
    tags: TAG,
    response: z.array(clientErrorDto),
    handler: async ({ deps }) => {
      const rows = await withStaffTx(deps.db, (tx) =>
        tx
          .selectFrom('client_errors')
          .selectAll()
          .orderBy('created_at', 'desc')
          .limit(200)
          .execute(),
      );
      return {
        data: rows.map((r) => ({
          id: String(r.id),
          app: r.app,
          message: r.message,
          stack: r.stack,
          path: r.path,
          userAgent: r.user_agent,
          release: r.release,
          createdAt: new Date(r.created_at).toISOString(),
        })),
      };
    },
  }),
];
