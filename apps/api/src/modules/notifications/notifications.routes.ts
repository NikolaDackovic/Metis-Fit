import { z } from 'zod';
import {
  alertsDto,
  alertDismissBody,
  announcementDto,
  createAnnouncementBody,
  markReadBody,
  normalizeLocaleParam,
  notificationListDto,
  notificationPreferencesDto,
  pushTokenBody,
  updateNotificationPreferencesBody,
  webPushBody,
  webPushRemoveBody,
} from '@grit/validation';
import { withStaffTx } from '../../database/tx';
import { AppError } from '../../shared/errors';
import { access, defineRoute } from '../../shared/route';
import { emailNow } from '../email/email';
import { createNotificationService } from './notifications.service';
import { isPushEndpoint, webToken } from './web-push';

const TAG = ['Notifications'];
const ok = z.object({ ok: z.literal(true) });

export const notificationsRoutes = [
  defineRoute({
    method: 'get',
    path: '/me/notifications',
    access: access.self,
    summary: 'My notifications (latest 100) and the unread count',
    tags: TAG,
    response: notificationListDto,
    handler: async ({ actor, deps }) => ({
      data: await createNotificationService(deps.db).list(actor!),
    }),
  }),
  defineRoute({
    method: 'post',
    path: '/me/notifications/read',
    access: access.self,
    summary: 'Mark notifications as read (all when no IDs are given)',
    tags: TAG,
    body: markReadBody,
    response: notificationListDto,
    handler: async ({ actor, body, deps }) => ({
      data: await createNotificationService(deps.db).markRead(actor!, body.ids),
    }),
  }),
  defineRoute({
    method: 'get',
    path: '/me/notification-preferences',
    access: access.self,
    summary: 'Which notifications I want (per category) and whether push is on',
    tags: TAG,
    response: notificationPreferencesDto,
    handler: async ({ actor, deps }) => ({
      data: await createNotificationService(deps.db).preferences(actor!),
    }),
  }),
  defineRoute({
    method: 'put',
    path: '/me/notification-preferences',
    access: access.self,
    summary: 'Update notification preferences',
    tags: TAG,
    body: updateNotificationPreferencesBody,
    response: notificationPreferencesDto,
    handler: async ({ actor, body, deps }) => ({
      data: await createNotificationService(deps.db).updatePreferences(actor!, body),
    }),
  }),
  defineRoute({
    method: 'post',
    path: '/me/push-tokens',
    access: access.self,
    summary: 'Register this device for push notifications',
    tags: TAG,
    body: pushTokenBody,
    response: ok,
    handler: async ({ actor, body, deps }) => ({
      data: await createNotificationService(deps.db).registerToken(
        actor!,
        body.token,
        body.platform,
      ),
    }),
  }),
  defineRoute({
    method: 'post',
    path: '/me/push-tokens/remove',
    access: access.self,
    summary: 'Unregister this device (on sign-out)',
    tags: TAG,
    body: pushTokenBody.pick({ token: true }),
    response: ok,
    handler: async ({ actor, body, deps }) => ({
      data: await createNotificationService(deps.db).removeToken(actor!, body.token),
    }),
  }),

  defineRoute({
    method: 'get',
    path: '/public/push-key',
    access: access.public,
    summary: 'Public key the app uses to turn on web push (null when off)',
    tags: TAG,
    response: z.object({ key: z.string().nullable() }),
    handler: async ({ deps }) => ({ data: { key: deps.webPushPublicKey ?? null } }),
  }),
  defineRoute({
    method: 'post',
    path: '/me/push-web',
    access: access.self,
    summary: 'Turn on push on this phone or browser (web push subscription)',
    tags: TAG,
    body: webPushBody,
    response: ok,
    handler: async ({ actor, body, deps }) => {
      if (!isPushEndpoint(body.endpoint))
        throw new AppError('VALIDATION_ERROR', 'errors.validation.failed');
      const token = webToken(body.endpoint);
      await withStaffTx(deps.db, async (tx) => {
        // A device belongs to whoever signed in on it last.
        await tx
          .insertInto('push_tokens')
          .values({ token, user_id: actor!.userId, platform: 'web' })
          .onConflict((oc) =>
            oc.column('token').doUpdateSet({ user_id: actor!.userId, last_seen_at: new Date() }),
          )
          .execute();
        await tx
          .insertInto('web_push_subscriptions')
          .values({ token, endpoint: body.endpoint, ...body.keys })
          .onConflict((oc) => oc.column('token').doUpdateSet({ ...body.keys }))
          .execute();
      });
      return { data: { ok: true as const } };
    },
  }),
  defineRoute({
    method: 'post',
    path: '/me/push-web/remove',
    access: access.self,
    summary: 'Turn off push on this phone or browser',
    tags: TAG,
    body: webPushRemoveBody,
    response: ok,
    handler: async ({ actor, body, deps }) => {
      await withStaffTx(deps.db, (tx) =>
        tx
          .deleteFrom('push_tokens')
          .where('token', '=', webToken(body.endpoint))
          .where('user_id', '=', actor!.userId)
          .execute(),
      );
      return { data: { ok: true as const } };
    },
  }),

  // ── Staff ───────────────────────────────────────────────────────────────────
  defineRoute({
    method: 'post',
    path: '/admin/alerts/dismiss',
    access: access.can('alerts.read'),
    summary: 'Hide an alert row for some days (it comes back if the reason is still there)',
    tags: TAG,
    body: alertDismissBody,
    response: z.object({ ok: z.boolean() }),
    handler: async ({ actor, req, body, deps }) => ({
      data: await createNotificationService(deps.db).dismissAlert(actor!, req, body),
    }),
  }),
  defineRoute({
    method: 'get',
    path: '/admin/alerts',
    access: access.can('alerts.read'),
    summary:
      'Alert center: memberships ending soon, debts, passive members, birthdays and new sign-ups',
    tags: TAG,
    query: z.object({ locale: normalizeLocaleParam }),
    response: alertsDto,
    handler: async ({ actor, query, deps }) => ({
      data: await createNotificationService(deps.db).alerts(actor!, query.locale),
    }),
  }),
  defineRoute({
    method: 'get',
    path: '/admin/announcements',
    access: access.can('notifications.send'),
    summary: 'Sent announcements (latest 50)',
    tags: TAG,
    response: z.array(announcementDto),
    handler: async ({ deps }) => ({
      data: await createNotificationService(deps.db).announcements(),
    }),
  }),
  defineRoute({
    method: 'post',
    path: '/admin/announcements',
    access: access.can('notifications.send'),
    summary:
      'Send an announcement to all members with the app (or only those with an active membership)',
    tags: TAG,
    body: createAnnouncementBody,
    response: z.object({ id: z.string(), recipients: z.number(), emailRecipients: z.number() }),
    handler: async ({ actor, body, req, deps }) => ({
      status: 201,
      data: await createNotificationService(deps.db).announce(actor!, req, body).finally(emailNow),
    }),
  }),
];
