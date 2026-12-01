import type { PlatformOverviewDto } from '@grit/validation';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { cn } from '@/components/ui/cn';
import { Card, CardHeader, ErrorState, PageHeader, Skeleton } from '@/components/ui/States';
import { api } from '@/lib/api';
import { useFormat } from '@/lib/format';

function Stat({
  label,
  value,
  to,
  tone,
}: {
  label: string;
  value: ReactNode;
  to?: string;
  tone?: 'success' | 'info' | 'danger' | 'warning' | 'accent';
}) {
  const color = {
    success: 'text-status-success',
    info: 'text-status-info',
    danger: 'text-status-danger',
    warning: 'text-status-warning',
    accent: 'text-accent-400',
  }[tone ?? 'accent'];
  const body = (
    <>
      <span className={cn('tabular text-2xl font-bold sm:text-3xl', tone && color)}>{value}</span>
      <span className="text-xs text-text-secondary">{label}</span>
    </>
  );
  const cls =
    'flex flex-col gap-1 rounded-lg border border-border-subtle bg-bg-surface p-4 transition-colors';
  return to ? (
    <Link to={to} className={cn(cls, 'hover:border-accent-500/60')}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

/** Platform overview: gyms by status, money, usage across gyms, and anything that needs a look. */
export function OverviewPage() {
  const { t } = useTranslation();
  const f = useFormat();
  const q = useQuery({
    queryKey: ['platform', 'overview'],
    queryFn: () => api.get<PlatformOverviewDto>('/platform/overview'),
    refetchInterval: 60_000,
  });
  if (q.isPending) return <Skeleton className="h-96" />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  const d = q.data;
  const max = Math.max(1, ...d.revenueByMonth.map((m) => m.amount));
  const monthName = (m: string) =>
    new Intl.DateTimeFormat('sr-Latn-RS', { month: 'short', timeZone: 'UTC' }).format(
      new Date(`${m}-01T00:00:00Z`),
    );
  const warnings = [
    d.gyms.pending > 0 && t('admin.pf.warn_pending', { count: d.gyms.pending }),
    d.gyms.expiringSoon > 0 && t('admin.pf.warn_expiring', { count: d.gyms.expiringSoon }),
    d.health.emailsFailed24h > 0 && t('admin.pf.warn_emails', { count: d.health.emailsFailed24h }),
    d.health.clientErrors24h > 0 && t('admin.pf.warn_errors', { count: d.health.clientErrors24h }),
  ].filter(Boolean) as string[];

  return (
    <>
      <PageHeader title={t('admin.pf.overview_title')} subtitle={t('admin.pf.overview_subtitle')} />

      {warnings.length > 0 && (
        <div className="mb-4 flex flex-col gap-1 rounded-lg border border-status-warning/40 p-3 text-sm text-status-warning">
          {warnings.map((w) => (
            <p key={w} className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
              {w}
            </p>
          ))}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Stat label={t('admin.pf.stat_total')} value={d.gyms.total} to="/platform/gyms" />
        <Stat
          label={t('admin.pf.stat_paid')}
          value={d.gyms.paid}
          tone="success"
          to="/platform/gyms?f=paid"
        />
        <Stat
          label={t('admin.pf.stat_trial')}
          value={d.gyms.trial}
          tone="info"
          to="/platform/gyms?f=trial"
        />
        <Stat
          label={t('admin.pf.stat_expired')}
          value={d.gyms.expired}
          tone="danger"
          to="/platform/gyms?f=expired"
        />
        <Stat
          label={t('admin.pf.stat_expiring')}
          value={d.gyms.expiringSoon}
          tone="warning"
          to="/platform/gyms?f=soon"
        />
        <Stat label={t('admin.pf.stat_mrr')} value={f.money(d.mrr)} tone="accent" />
      </div>

      <div className="mt-4 grid items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Card>
          <CardHeader title={t('admin.pf.revenue_title')} />
          <div className="p-4">
            <p className="mb-3 text-sm text-text-secondary">
              {t('admin.pf.revenue_month')}:{' '}
              <span className="font-semibold text-text-primary">{f.money(d.revenueMonth)}</span>
            </p>
            <div
              className="flex h-40 items-end gap-1.5"
              role="img"
              aria-label={t('admin.pf.revenue_title')}
            >
              {d.revenueByMonth.map((m) => (
                <div
                  key={m.month}
                  className="flex h-full min-w-0 flex-1 flex-col items-center gap-1"
                >
                  {/* The bar grows from the bottom of a full-height column. */}
                  <div className="flex w-full flex-1 items-end">
                    <div
                      className="w-full rounded-t-sm bg-accent-500/80"
                      style={{ height: `${Math.max(2, (m.amount / max) * 100)}%` }}
                      title={`${m.month}: ${f.money(m.amount)}`}
                    />
                  </div>
                  <span className="text-[10px] text-text-muted">{monthName(m.month)}</span>
                </div>
              ))}
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader title={t('admin.pf.usage_title')} />
          <dl className="grid grid-cols-[1fr_auto_auto] gap-x-4 gap-y-2 p-4 text-sm">
            <span />
            <dt className="text-end text-xs text-text-muted">{t('admin.pf.today')}</dt>
            <dt className="text-end text-xs text-text-muted">{t('admin.pf.this_month')}</dt>
            <dt className="text-text-secondary">{t('admin.pf.u_visits')}</dt>
            <dd className="tabular text-end font-semibold">{d.usage.visitsToday}</dd>
            <dd className="tabular text-end">{d.usage.visitsMonth}</dd>
            <dt className="text-text-secondary">{t('admin.pf.u_bookings')}</dt>
            <dd className="tabular text-end font-semibold">{d.usage.bookingsToday}</dd>
            <dd className="tabular text-end">{d.usage.bookingsMonth}</dd>
            <dt className="text-text-secondary">{t('admin.pf.u_cafe')}</dt>
            <dd className="tabular text-end font-semibold">{d.usage.cafeOrdersToday}</dd>
            <dd className="tabular text-end text-text-muted">-</dd>
            <dt className="text-text-secondary">{t('admin.pf.u_new_members')}</dt>
            <dd className="tabular text-end text-text-muted">-</dd>
            <dd className="tabular text-end">{d.usage.newMembersMonth}</dd>
          </dl>
          <div className="grid grid-cols-2 gap-3 border-t border-border-subtle p-4 text-sm">
            <p>
              <span className="tabular block text-xl font-bold">{d.usage.members}</span>
              <span className="text-xs text-text-secondary">{t('admin.pf.u_members')}</span>
            </p>
            <p>
              <span className="tabular block text-xl font-bold">{d.usage.appAccounts}</span>
              <span className="text-xs text-text-secondary">{t('admin.pf.u_accounts')}</span>
            </p>
          </div>
          <div className="border-t border-border-subtle p-4 text-xs text-text-secondary">
            {t('admin.pf.health_line', {
              sent: d.health.emailsSent24h,
              failed: d.health.emailsFailed24h,
              errors: d.health.clientErrors24h,
            })}{' '}
            <Link to="/platform/system" className="font-semibold text-accent-400 hover:underline">
              {t('admin.pf.nav.system')}
            </Link>
          </div>
        </Card>
      </div>
    </>
  );
}
