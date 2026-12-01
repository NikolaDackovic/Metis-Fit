import { z } from 'zod';

/**
 * Bringing a gym's existing members in from Excel/CSV. The admin reads the file and maps its
 * columns; the API first checks every row without saving (dryRun), then saves the good rows in
 * one go. Each row is loose text here: the API validates it and reports per row.
 */
const cell = (max: number) => z.string().trim().max(max).optional();

export const importMemberRow = z
  .object({
    firstName: cell(80),
    lastName: cell(80),
    email: cell(200),
    phone: cell(40),
    /** YYYY-MM-DD (the admin converts Excel dates and "15.04.1995"). */
    dateOfBirth: cell(10),
    /** Package name as in the admin (in any language); optional. */
    plan: cell(120),
    /** Last day of the membership, YYYY-MM-DD; with a plan it is brought in as already paid. */
    validUntil: cell(10),
    note: cell(500),
  })
  .strict();
export type ImportMemberRow = z.infer<typeof importMemberRow>;

export const importMembersBody = z
  .object({
    rows: z.array(importMemberRow).min(1).max(2000),
    /** true: only check and report, nothing is saved. */
    dryRun: z.boolean(),
  })
  .strict();
export type ImportMembersBody = z.infer<typeof importMembersBody>;

export const IMPORT_ROW_STATUSES = ['ok', 'duplicate', 'error'] as const;
export const importRowResult = z.object({
  /** Position in the rows sent (1 = first data row). */
  row: z.number(),
  status: z.enum(IMPORT_ROW_STATUSES),
  /** Translation key of the problem (error/duplicate) or of a warning on an ok row. */
  reason: z.string().nullable(),
  /** A membership is created for this row. */
  membership: z.boolean(),
});
export type ImportRowResult = z.infer<typeof importRowResult>;

export const importReportDto = z.object({
  total: z.number(),
  ok: z.number(),
  duplicates: z.number(),
  errors: z.number(),
  memberships: z.number(),
  /** Saved (0 on a dry run). */
  created: z.number(),
  rows: z.array(importRowResult),
  /** Package names in the file that match no package of the gym. */
  unknownPlans: z.array(z.string()),
});
export type ImportReportDto = z.infer<typeof importReportDto>;
