import type { EmailSettingsBody, EmailSettingsDto } from '@grit/validation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/Badge';
import { Card, CardHeader, ErrorState, Skeleton } from '@/components/ui/States';
import { toast } from '@/components/ui/Toast';
import { api, ApiError } from '@/lib/api';
import { useFormat } from '@/lib/format';
import { useCan } from '@/lib/me';

const TONE = {
  sent: 'success',
  pending: 'info',
  failed: 'danger',
  skipped: 'neutral',
  expired: 'neutral',
} as const;

/**
 * The gym's automatic emails (membership ending, payment receipt): on/off, and a short log of
 * what went out. Shown under the announcements, the other way the gym writes to members.
 */
export function EmailSettingsCard() {
  const { t } = useTranslation();
  const f = useFormat();
  const can = useCan();
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ['email-settings'],
    queryFn: () => api.get<EmailSettingsDto>('/admin/email-settings'),
  });
  const save = useMutation({
    mutationFn: (b: EmailSettingsBody) => api.put('/admin/email-settings', b),
    onSuccess: () => {
      toast.success(t('admin.email.saved'));
      void qc.invalidateQueries({ queryKey: ['email-settings'] });
    },
    onError: (e) => toast.error(t(e instanceof ApiError ? e.message : 'errors.internal')),
  });

  if (q.isPending) return <Skeleton className="mt-4 h-40" />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  const d = q.data;
  const editable = can('settings.manage');
  const toggle = (k: keyof EmailSettingsBody, label: string, hint: string) => (
    <label className="flex items-start gap-2 text-sm">
      <input
        type="checkbox"
        className="mt-0.5 size-4 shrink-0 accent-[var(--color-accent-500)]"
        checked={d[k]}
        disabled={!editable || save.isPending}
        onChange={(e) =>
          save.mutate({
            membershipExpiring: d.membershipExpiring,
            paymentReceipt: d.paymentReceipt,
            [k]: e.target.checked,
          })
        }
      />
      <span>
        <span className="font-semibold">{label}</span>
        <span className="block text-xs text-text-secondary">{hint}</span>
      </span>
    </label>
  );

  return (
    <Card className="mt-4">
      <CardHeader title={t('admin.email.title')} />
      <div className="flex flex-col gap-4 p-4">
        {!d.sendingReady && (
          <p className="flex items-start gap-2 rounded-md border border-status-warning/40 p-3 text-sm text-status-warning">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
            {t('admin.email.not_ready')}
          </p>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          {toggle('membershipExpiring', t('admin.email.expiring'), t('admin.email.expiring_hint'))}
          {toggle('paymentReceipt', t('admin.email.receipt'), t('admin.email.receipt_hint'))}
        </div>
        <div className="flex flex-wrap gap-2">
          <Badge tone="success">{t('admin.email.stat_sent', { count: d.stats.sent })}</Badge>
          {d.stats.pending > 0 && (
            <Badge tone="info">{t('admin.email.stat_pending', { count: d.stats.pending })}</Badge>
          )}
          {d.stats.failed > 0 && (
            <Badge tone="danger">{t('admin.email.stat_failed', { count: d.stats.failed })}</Badge>
          )}
          {d.stats.skipped > 0 && (
            <Badge tone="neutral">
              {t('admin.email.stat_skipped', { count: d.stats.skipped })}
            </Badge>
          )}
          <span className="self-center text-xs text-text-muted">{t('admin.email.last_30')}</span>
        </div>
      </div>
      {d.recent.length > 0 && (
        <ul className="divide-y divide-border-subtle border-t border-border-subtle">
          {d.recent.map((r) => (
            <li
              key={r.id}
              className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 text-sm"
            >
              <span className="min-w-0 flex-1 truncate font-semibold">{r.memberName}</span>
              <span className="text-xs text-text-secondary">{t(`admin.email.kind.${r.kind}`)}</span>
              <span className="tabular text-xs text-text-muted">{f.dateTime(r.createdAt)}</span>
              <Badge tone={TONE[r.status]}>
                {t(
                  r.skipReason
                    ? `admin.email.skip.${r.skipReason}`
                    : `admin.email.status.${r.status}`,
                )}
              </Badge>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
