import type { BillingStatus, PlatformGymDto } from '@grit/validation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Field';
import { Modal } from '@/components/ui/Modal';
import { ReasonDialog } from '@/components/ui/ReasonDialog';
import { toast } from '@/components/ui/Toast';
import { api, ApiError } from '@/lib/api';

export const STATUS_TONE: Record<
  BillingStatus,
  'success' | 'info' | 'danger' | 'warning' | 'neutral'
> = {
  paid: 'success',
  trial: 'info',
  expired: 'danger',
  pending: 'warning',
  suspended: 'neutral',
};

export function BillingBadge({ status }: { status: BillingStatus }) {
  const { t } = useTranslation();
  return <Badge tone={STATUS_TONE[status]}>{t(`admin.pf.status.${status}`)}</Badge>;
}

/** "još 12 dana", "danas ističe", "pre 3 dana". */
export function useDaysText() {
  const { t } = useTranslation();
  return (days: number | null) =>
    days == null
      ? ''
      : days > 0
        ? t('admin.pf.days_left', { count: days })
        : days === 0
          ? t('admin.pf.ends_today')
          : t('admin.pf.days_ago', { count: -days });
}

export const today = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Belgrade' }).format(new Date());

/** A table as a CSV file that Excel opens directly (UTF-8 BOM, semicolons). */
export function downloadCsv(name: string, rows: Array<Array<string | number | null | undefined>>) {
  const cell = (v: string | number | null | undefined) => {
    const s = v == null ? '' : String(v);
    return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const text = rows.map((r) => r.map(cell).join(';')).join('\r\n');
  const blob = new Blob(['﻿' + text], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}

/** Money typed in dinars ("5.900" or "5900,50") → minor units; null when not a number. */
export function parseRsd(v: string): number | null {
  const n = Number(
    v
      .replace(/\s/g, '')
      .replace(/\.(?=\d{3}(\D|$))/g, '')
      .replace(',', '.'),
  );
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : null;
}

/** Record a gym's payment to the platform (extends the subscription by the months paid). */
export function RecordPaymentModal({
  gym,
  onClose,
}: {
  gym: Pick<PlatformGymDto, 'id' | 'name' | 'monthlyPrice'>;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [months, setMonths] = useState('1');
  const [amount, setAmount] = useState(gym.monthlyPrice ? String(gym.monthlyPrice / 100) : '');
  const [paidOn, setPaidOn] = useState(today());
  const [note, setNote] = useState('');
  const minor = parseRsd(amount);
  const m = Number(months);
  const save = useMutation({
    mutationFn: () =>
      api.post<{ paidUntil: string | null }>(`/platform/gyms/${gym.id}/payments`, {
        amount: minor,
        paidOn,
        months: m,
        note,
      }),
    onSuccess: () => {
      toast.success(t('admin.pf.payment_saved'));
      void qc.invalidateQueries({ queryKey: ['platform'] });
      onClose();
    },
  });
  return (
    <Modal
      open
      onClose={onClose}
      title={`${t('admin.pf.record_payment')}: ${gym.name}`}
      description={t('admin.pf.record_payment_hint')}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button
            loading={save.isPending}
            disabled={!minor || !Number.isInteger(m) || m < 0 || m > 36 || !paidOn}
            onClick={() => save.mutate()}
          >
            {t('common.save')}
          </Button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t('admin.pf.amount_rsd')} required>
          {(p) => (
            <Input
              {...p}
              inputMode="decimal"
              value={amount}
              placeholder="5900"
              onChange={(e) => setAmount(e.target.value)}
            />
          )}
        </Field>
        <Field label={t('admin.pf.paid_on')} required>
          {(p) => (
            <Input {...p} type="date" value={paidOn} onChange={(e) => setPaidOn(e.target.value)} />
          )}
        </Field>
        <Field label={t('admin.pf.months')} hint={t('admin.pf.months_hint')}>
          {(p) => (
            <Input
              {...p}
              type="number"
              min={0}
              max={36}
              value={months}
              onChange={(e) => {
                setMonths(e.target.value);
                const n = Number(e.target.value);
                if (gym.monthlyPrice && n > 0) setAmount(String((gym.monthlyPrice * n) / 100));
              }}
            />
          )}
        </Field>
        <Field label={t('admin.fields.note')}>
          {(p) => (
            <Input {...p} value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
          )}
        </Field>
      </div>
      {save.error && (
        <p role="alert" className="mt-3 text-sm text-status-danger">
          {t(save.error instanceof ApiError ? save.error.message : 'errors.internal')}
        </p>
      )}
    </Modal>
  );
}

/** Approve a pending gym, suspend (with a reason) or reactivate. */
export function useGymStatus() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [suspending, setSuspending] = useState<Pick<PlatformGymDto, 'id' | 'name'> | null>(null);
  const act = useMutation({
    mutationFn: ({ id, action, reason }: { id: string; action: string; reason?: string }) =>
      api.post(`/platform/clubs/${id}/${action}`, reason ? { reason } : undefined),
    onSuccess: (_d, v) => {
      void qc.invalidateQueries({ queryKey: ['platform'] });
      toast.success(t(`admin.pf.done_${v.action}`));
      setSuspending(null);
    },
    onError: (e) => toast.error(t(e instanceof ApiError ? e.message : 'errors.internal')),
  });
  const dialog = (
    <ReasonDialog
      open={Boolean(suspending)}
      title={`${t('admin.pf.suspend')}: ${suspending?.name ?? ''}`}
      consequence={t('admin.pf.suspend_consequence')}
      confirmLabel={t('admin.pf.suspend')}
      onCancel={() => setSuspending(null)}
      onConfirm={(reason) =>
        suspending && act.mutate({ id: suspending.id, action: 'suspend', reason })
      }
      loading={act.isPending}
    />
  );
  return {
    approve: (id: string) => act.mutate({ id, action: 'approve' }),
    reactivate: (id: string) => act.mutate({ id, action: 'reactivate' }),
    suspend: (g: Pick<PlatformGymDto, 'id' | 'name'>) => setSuspending(g),
    pendingId: act.isPending ? act.variables?.id : undefined,
    dialog,
  };
}
