import { createDb, createPool } from '@grit/database';
import { pino } from 'pino';
import { createApp } from './app';
import { loadEnv } from './config/env';
import { createTokenVerifier } from './middleware/auth';
import { createWebhookSender, deliverFiscal } from './modules/cafe/pos';
import { createAuthAdmin } from './modules/staff/auth-admin';
import { startNotificationScheduler } from './modules/notifications/jobs';
import { createExpoPushSender, deliverPending, setPushNow } from './modules/notifications/push';
import {
  configureEmail,
  createResendSender,
  deliverEmails,
  setEmailNow,
} from './modules/email/email';
import { queueReceiptEmails } from './modules/email/email.jobs';
import {
  combineSenders,
  createWebPushSender,
  loadWebPushKeys,
} from './modules/notifications/web-push';
import { createMealPlanner } from './modules/nutrition/meal-planner';
import {
  createLocalMediaStore,
  createSupabaseMediaStore,
  installDefaultClubMedia,
  seedDefaultClubMedia,
  createDbMediaStore,
} from './shared/media';

const env = loadEnv();
const logger = pino({ level: env.LOG_LEVEL });
const pool = createPool(env.DATABASE_URL);
const db = createDb(pool);

// Local disk in development; the database or Supabase Storage on staging/production.
const dbMedia = env.MEDIA_STORE === 'db' ? createDbMediaStore(db, env.MEDIA_PUBLIC_URL) : null;
const remoteMedia =
  dbMedia ??
  (env.MEDIA_STORE === 'supabase'
    ? createSupabaseMediaStore({
        supabaseUrl: env.SUPABASE_URL!,
        serviceRoleKey: env.SUPABASE_SERVICE_ROLE_KEY!,
        bucket: env.MEDIA_BUCKET,
      })
    : null);
const media = remoteMedia ?? createLocalMediaStore(env.MEDIA_DIR, env.MEDIA_PUBLIC_URL);
await (
  remoteMedia ? seedDefaultClubMedia(remoteMedia) : installDefaultClubMedia(env.MEDIA_DIR)
).catch((err: unknown) => logger.warn({ err }, 'could not install default club photos'));

const posSender = createWebhookSender(env.CAFE_POS_SECRET, logger);
// Web push keys live in the database (made on first start); without them only the inbox works.
const webPushKeys = await loadWebPushKeys(db).catch((err: unknown) => {
  logger.warn({ err }, 'web push disabled: keys unavailable');
  return null;
});

const app = createApp({
  webPushPublicKey: webPushKeys?.publicKey ?? null,
  authAdmin: createAuthAdmin({
    db,
    supabaseUrl: env.SUPABASE_URL,
    serviceRoleKey: env.SUPABASE_SERVICE_ROLE_KEY,
    // Local accounts only for local development (the dev database emulates auth.users).
    allowLocal: env.NODE_ENV !== 'production' && !env.SUPABASE_SERVICE_ROLE_KEY,
    redirectTo: env.STAFF_INVITE_REDIRECT_URL,
  }),
  posSender,
  posSecretConfigured: Boolean(env.CAFE_POS_SECRET),
  db,
  logger,
  env,
  accessTokenSecret: env.QR_TOKEN_SECRET,
  media,
  localMediaDir: remoteMedia ? undefined : env.MEDIA_DIR,
  mediaReader: dbMedia ?? undefined,
  mealPlanner: createMealPlanner({
    apiKey: env.ANTHROPIC_API_KEY,
    model: env.AI_NUTRITION_MODEL,
    logger,
  }),
  devLogin:
    env.DEV_LOGIN && env.SUPABASE_JWT_SECRET ? { jwtSecret: env.SUPABASE_JWT_SECRET } : undefined,
  verifyToken: createTokenVerifier({
    supabaseUrl: env.SUPABASE_URL,
    jwtSecret: env.SUPABASE_JWT_SECRET,
  }),
});

const expoPush =
  env.PUSH_PROVIDER === 'expo'
    ? createExpoPushSender({ accessToken: env.EXPO_ACCESS_TOKEN, logger })
    : null;
const push = webPushKeys
  ? combineSenders(createWebPushSender(db, webPushKeys, logger), expoPush)
  : expoPush;
// Chat messages and similar: deliver right away instead of at the next 5-minute run.
setPushNow(() => {
  void deliverPending(db, push).catch((err: unknown) => logger.warn({ err }, 'push now failed'));
});
// One line at start-up that says whether member emails go out (never the key itself).
logger.info(
  {
    provider: env.EMAIL_PROVIDER,
    keySet: Boolean(env.RESEND_API_KEY),
    from: env.EMAIL_FROM,
    appUrl: env.APP_PUBLIC_URL,
  },
  env.EMAIL_PROVIDER === 'resend' && env.RESEND_API_KEY
    ? 'member emails: ON'
    : 'member emails: OFF (set EMAIL_PROVIDER=resend and RESEND_API_KEY)',
);
// Emails to members (Resend). Without a key they stay queued and expire after two days.
configureEmail({
  sender:
    env.EMAIL_PROVIDER === 'resend' && env.RESEND_API_KEY
      ? createResendSender(env.RESEND_API_KEY, logger)
      : null,
  fromAddress: env.EMAIL_FROM,
  appUrl: env.APP_PUBLIC_URL.replace(/\/$/, ''),
  apiUrl: env.API_PUBLIC_URL.replace(/\/$/, ''),
  secret: env.QR_TOKEN_SECRET,
  mediaUrl: (path) => media.url(path),
});
// After a payment or an announcement: queue the receipt and send right away.
setEmailNow(() => {
  void queueReceiptEmails(db)
    .then(() => deliverEmails(db))
    .catch((err: unknown) => logger.warn({ err }, 'email now failed'));
});
const stopJobs = env.NOTIFICATION_JOBS ? startNotificationScheduler(db, push, logger) : () => {};
// Café: retry POS hand-overs that failed (the POS may have been offline).
const fiscalTimer = setInterval(() => {
  void deliverFiscal(db, posSender).catch((err: unknown) =>
    logger.warn({ err }, 'fiscal retry failed'),
  );
}, 5 * 60_000);
fiscalTimer.unref();

const server = app.listen(env.PORT, () =>
  logger.info({ port: env.PORT, env: env.NODE_ENV }, 'GRIT API listening'),
);

async function shutdown(signal: string) {
  logger.info({ signal }, 'shutting down');
  stopJobs();
  clearInterval(fiscalTimer);
  server.close();
  await db.destroy();
  process.exit(0);
}
process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
