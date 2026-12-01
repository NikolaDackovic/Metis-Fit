import { z } from 'zod';

/**
 * The platform owner's admin (Metis Fit): every gym with its subscription, the gyms' payments to
 * the platform, usage across all gyms and system health. Money is in minor units (para).
 */
export const BILLING_STATUSES = ['paid', 'trial', 'expired', 'pending', 'suspended'] as const;
export type BillingStatus = (typeof BILLING_STATUSES)[number];

const uuid = z.uuid();
const isoDate = z.iso.date({ error: 'validation.invalid_date' });
const optText = (max: number) =>
  z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? null : v),
    z.string().trim().max(max, { error: 'validation.too_long' }).nullable().optional(),
  );

export const platformGymDto = z.object({
  id: uuid,
  slug: z.string(),
  name: z.string(),
  city: z.string().nullable(),
  isDefault: z.boolean(),
  /** pending / suspended (from the gym), else paid / trial / expired (from the dates). */
  billingStatus: z.enum(BILLING_STATUSES),
  suspendedReason: z.string().nullable(),
  plan: z.string(),
  monthlyPrice: z.number(),
  currency: z.string(),
  trialUntil: z.string().nullable(),
  paidUntil: z.string().nullable(),
  /** The later of paid/trial end; days left until it (negative = days since). */
  activeUntil: z.string().nullable(),
  daysLeft: z.number().nullable(),
  ownerName: z.string().nullable(),
  ownerEmail: z.string().nullable(),
  phone: z.string().nullable(),
  email: z.string().nullable(),
  members: z.number(),
  appUsers: z.number(),
  visits30: z.number(),
  lastVisitAt: z.string().nullable(),
  createdAt: z.string(),
});
export type PlatformGymDto = z.infer<typeof platformGymDto>;

export const platformPaymentDto = z.object({
  id: uuid,
  clubId: uuid,
  clubName: z.string(),
  amount: z.number(),
  currency: z.string(),
  paidOn: z.string(),
  months: z.number(),
  periodFrom: z.string().nullable(),
  periodTo: z.string().nullable(),
  note: z.string().nullable(),
  recordedByName: z.string().nullable(),
  voidedAt: z.string().nullable(),
  voidReason: z.string().nullable(),
  createdAt: z.string(),
});
export type PlatformPaymentDto = z.infer<typeof platformPaymentDto>;

export const platformAccountFields = {
  plan: z.string().trim().min(1, { error: 'validation.required' }).max(40),
  monthlyPrice: z.number().int().min(0).max(100_000_000),
  trialUntil: isoDate.nullable(),
  paidUntil: isoDate.nullable(),
  legalName: optText(160),
  pib: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? null : v),
    z
      .string()
      .regex(/^\d{9}$/, { error: 'validation.invalid_pib' })
      .nullable()
      .optional(),
  ),
  mb: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? null : v),
    z
      .string()
      .regex(/^\d{8}$/, { error: 'validation.invalid_mb' })
      .nullable()
      .optional(),
  ),
  billingAddress: optText(200),
  contactName: optText(120),
  contactPhone: optText(30),
  contactEmail: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? null : v),
    z.email({ error: 'validation.invalid_email' }).nullable().optional(),
  ),
  note: optText(2000),
};
export const updatePlatformAccountBody = z.object(platformAccountFields).strict();
export type UpdatePlatformAccountBody = z.infer<typeof updatePlatformAccountBody>;

export const platformGymDetailDto = platformGymDto.extend({
  address: z.string().nullable(),
  legalName: z.string().nullable(),
  pib: z.string().nullable(),
  mb: z.string().nullable(),
  billingAddress: z.string().nullable(),
  contactName: z.string().nullable(),
  contactPhone: z.string().nullable(),
  contactEmail: z.string().nullable(),
  note: z.string().nullable(),
  staff: z.number(),
  trainers: z.number(),
  visitsToday: z.number(),
  bookings30: z.number(),
  payments: z.array(platformPaymentDto),
});
export type PlatformGymDetailDto = z.infer<typeof platformGymDetailDto>;

/** A gym paid the platform: extends paid_until by `months` (0 = only recorded). */
export const recordPlatformPaymentBody = z
  .object({
    amount: z.number().int().min(1, { error: 'validation.min' }).max(100_000_000),
    paidOn: isoDate,
    months: z.number().int().min(0).max(36),
    note: optText(500),
  })
  .strict();
export type RecordPlatformPaymentBody = z.infer<typeof recordPlatformPaymentBody>;
export const voidPlatformPaymentBody = z.object({
  reason: z.string().trim().min(3, { error: 'validation.required' }).max(300),
});

export const platformPaymentsQuery = z.object({
  from: isoDate.optional(),
  to: isoDate.optional(),
  clubId: uuid.optional(),
});

export const platformOverviewDto = z.object({
  gyms: z.object({
    total: z.number(),
    paid: z.number(),
    trial: z.number(),
    expired: z.number(),
    expiringSoon: z.number(),
    pending: z.number(),
    suspended: z.number(),
  }),
  /** Sum of monthly prices of paid gyms (RSD, minor units). */
  mrr: z.number(),
  revenueMonth: z.number(),
  revenueByMonth: z.array(z.object({ month: z.string(), amount: z.number() })),
  usage: z.object({
    members: z.number(),
    appAccounts: z.number(),
    newMembersMonth: z.number(),
    visitsToday: z.number(),
    visitsMonth: z.number(),
    bookingsToday: z.number(),
    bookingsMonth: z.number(),
    cafeOrdersToday: z.number(),
  }),
  health: z.object({
    emailsSent24h: z.number(),
    emailsFailed24h: z.number(),
    clientErrors24h: z.number(),
    lastNotificationAt: z.string().nullable(),
  }),
});
export type PlatformOverviewDto = z.infer<typeof platformOverviewDto>;

export const platformSystemDto = z.object({
  version: z.string().nullable(),
  startedAt: z.string(),
  nodeEnv: z.string(),
  emailReady: z.boolean(),
  dbSizeMb: z.number(),
  lastNotificationAt: z.string().nullable(),
  emailProblems: z.array(
    z.object({
      id: z.string(),
      at: z.string(),
      gym: z.string(),
      kind: z.string(),
      status: z.string(),
      error: z.string().nullable(),
    }),
  ),
});
export type PlatformSystemDto = z.infer<typeof platformSystemDto>;
