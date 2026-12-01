import type { PlatformGymDto } from '@grit/validation';
import { useQuery } from '@tanstack/react-query';
import {
  Building2,
  CheckCircle2,
  Download,
  PauseCircle,
  PlayCircle,
  Receipt,
  Search,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';
import { Button } from '@/components/ui/Button';
import { cn } from '@/components/ui/cn';
import { Input } from '@/components/ui/Field';
import { Card, EmptyState, ErrorState, PageHeader, TableSkeleton } from '@/components/ui/States';
import { Table, Td, Th } from '@/components/ui/Table';
import { api } from '@/lib/api';
import { useFormat } from '@/lib/format';
import {
  BillingBadge,
  downloadCsv,
  RecordPaymentModal,
  today,
  useDaysText,
  useGymStatus,
} from './shared';

const FILTERS = ['all', 'paid', 'trial', 'soon', 'expired', 'pending', 'suspended'] as const;
type Filter = (typeof FILTERS)[number];

const fold = (s: string) =>
  s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'dj');

const soon = (g: PlatformGymDto) =>
  (g.billingStatus === 'paid' || g.billingStatus === 'trial') &&
  g.daysLeft != null &&
  g.daysLeft <= 7;

/** Every gym: status, until when, plan, size and activity; search, filters, Excel export. */
export function GymsPage() {
  const { t } = useTranslation();
  const f = useFormat();
  const days = useDaysText();
  const [params, setParams] = useSearchParams();
  const filter = (FILTERS as readonly string[]).includes(params.get('f') ?? '')
    ? (params.get('f') as Filter)
    : 'all';
  const [query, setQuery] = useState('');
  const [paying, setPaying] = useState<PlatformGymDto | null>(null);
  const status = useGymStatus();
  const q = useQuery({
    queryKey: ['platform', 'gyms'],
    queryFn: () => api.get<PlatformGymDto[]>('/platform/gyms'),
  });

  const counts = useMemo(() => {
    const all = q.data ?? [];
    return Object.fromEntries(
      FILTERS.map((k) => [
        k,
        k === 'all'
          ? all.length
          : k === 'soon'
            ? all.filter(soon).length
            : all.filter((g) => g.billingStatus === k).length,
      ]),
    ) as Record<Filter, number>;
  }, [q.data]);

  const rows = useMemo(() => {
    const needle = fold(query.trim());
    return (q.data ?? []).filter(
      (g) =>
        (filter === 'all' || (filter === 'soon' ? soon(g) : g.billingStatus === filter)) &&
        (!needle ||
          fold(
            [g.name, g.city, g.slug, g.ownerName, g.ownerEmail, g.phone, g.email]
              .filter(Boolean)
              .join(' '),
          ).includes(needle)),
    );
  }, [q.data, filter, query]);

  const exportCsv = () =>
    downloadCsv(`metis-teretane-${today()}.csv`, [
      [
        t('admin.pf.col_gym'),
        t('admin.pf.col_city'),
        t('admin.pf.col_owner'),
        t('admin.fields.email'),
        t('admin.pf.col_status'),
        t('admin.pf.col_plan'),
        t('admin.pf.col_price'),
        t('admin.pf.trial_until'),
        t('admin.pf.paid_until'),
        t('admin.pf.col_members'),
        t('admin.pf.col_app'),
        t('admin.pf.col_visits'),
        t('admin.pf.col_created'),
      ],
      ...rows.map((g) => [
        g.name,
        g.city,
        g.ownerName,
        g.ownerEmail,
        t(`admin.pf.status.${g.billingStatus}`),
        g.plan,
        g.monthlyPrice / 100,
        g.trialUntil,
        g.paidUntil,
        g.members,
        g.appUsers,
        g.visits30,
        g.createdAt.slice(0, 10),
      ]),
    ]);

  return (
    <>
      <PageHeader
        title={t('admin.pf.gyms_title')}
        subtitle={t('admin.pf.gyms_subtitle')}
        actions={
          <Button
            variant="secondary"
            icon={<Download className="size-4" aria-hidden />}
            onClick={exportCsv}
            disabled={!rows.length}
          >
            {t('admin.pf.export')}
          </Button>
        }
      />

      <div className="mb-3 flex flex-col gap-3">
        <div className="relative">
          <Search
            className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-text-muted"
            aria-hidden
          />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('admin.pf.search')}
            aria-label={t('admin.pf.search')}
            className="ps-9"
          />
        </div>
        <div className="flex flex-wrap gap-2" role="tablist">
          {FILTERS.map((k) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={filter === k}
              onClick={() => setParams(k === 'all' ? {} : { f: k }, { replace: true })}
              className={cn(
                'rounded-full border px-3 py-1.5 text-sm font-semibold',
                filter === k
                  ? 'border-accent-500 bg-accent-500 text-on-accent'
                  : 'border-border-strong text-text-secondary hover:text-text-primary',
              )}
            >
              {t(`admin.pf.filter.${k}`)}{' '}
              <span className="tabular opacity-70">{counts[k] ?? 0}</span>
            </button>
          ))}
        </div>
      </div>

      <Card>
        {q.isPending ? (
          <TableSkeleton />
        ) : q.isError ? (
          <ErrorState error={q.error} onRetry={() => void q.refetch()} />
        ) : rows.length === 0 ? (
          <EmptyState icon={Building2} title={t('admin.pf.no_gyms')} />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>{t('admin.pf.col_gym')}</Th>
                <Th>{t('admin.pf.col_status')}</Th>
                <Th>{t('admin.pf.col_until')}</Th>
                <Th>{t('admin.pf.col_plan')}</Th>
                <Th className="text-end">{t('admin.pf.col_members')}</Th>
                <Th className="text-end">{t('admin.pf.col_visits')}</Th>
                <Th className="text-end">{t('admin.pf.col_actions')}</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((g) => (
                <tr key={g.id} className="hover:bg-bg-surface2/50">
                  <Td>
                    <Link
                      to={`/platform/gyms/${g.id}`}
                      className="font-semibold hover:text-accent-400"
                    >
                      {g.name}
                    </Link>
                    <span className="block text-xs text-text-secondary">
                      {[g.city, g.ownerName, g.ownerEmail].filter(Boolean).join(' · ') || g.slug}
                    </span>
                  </Td>
                  <Td>
                    <BillingBadge status={g.billingStatus} />
                  </Td>
                  <Td>
                    {g.activeUntil ? (
                      <>
                        <span className="tabular font-semibold">{f.date(g.activeUntil)}</span>
                        <span
                          className={cn(
                            'block text-xs',
                            g.daysLeft != null && g.daysLeft <= 7
                              ? 'text-status-warning'
                              : 'text-text-secondary',
                          )}
                        >
                          {days(g.daysLeft)}
                        </span>
                      </>
                    ) : (
                      <span className="text-text-muted">
                        {g.isDefault ? t('admin.pf.no_end') : '-'}
                      </span>
                    )}
                  </Td>
                  <Td>
                    <span className="font-semibold">{g.plan}</span>
                    {g.monthlyPrice > 0 && (
                      <span className="block text-xs text-text-secondary">
                        {t('admin.pf.per_month', { price: f.money(g.monthlyPrice, g.currency) })}
                      </span>
                    )}
                  </Td>
                  <Td className="tabular text-end">
                    {g.members}
                    <span className="block text-xs text-text-secondary">
                      {t('admin.pf.with_app', { count: g.appUsers })}
                    </span>
                  </Td>
                  <Td className="tabular text-end">{g.visits30}</Td>
                  <Td>
                    <div className="flex flex-wrap justify-end gap-2">
                      {g.billingStatus === 'pending' ? (
                        <Button
                          size="sm"
                          icon={<CheckCircle2 className="size-4" aria-hidden />}
                          loading={status.pendingId === g.id}
                          onClick={() => status.approve(g.id)}
                        >
                          {t('admin.pf.approve')}
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          icon={<Receipt className="size-4" aria-hidden />}
                          onClick={() => setPaying(g)}
                        >
                          {t('admin.pf.payment')}
                        </Button>
                      )}
                      <Link
                        to={`/platform/gyms/${g.id}`}
                        className="inline-flex h-8 items-center rounded-sm border border-border-strong px-3 text-sm font-semibold hover:bg-bg-surface2"
                      >
                        {t('admin.pf.edit')}
                      </Link>
                      {g.billingStatus === 'suspended' ? (
                        <Button
                          size="sm"
                          variant="secondary"
                          icon={<PlayCircle className="size-4" aria-hidden />}
                          loading={status.pendingId === g.id}
                          onClick={() => status.reactivate(g.id)}
                        >
                          {t('admin.pf.reactivate')}
                        </Button>
                      ) : (
                        !g.isDefault && (
                          <Button
                            size="sm"
                            variant="danger"
                            icon={<PauseCircle className="size-4" aria-hidden />}
                            onClick={() => status.suspend(g)}
                          >
                            {t('admin.pf.suspend')}
                          </Button>
                        )
                      )}
                    </div>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
      {paying && <RecordPaymentModal gym={paying} onClose={() => setPaying(null)} />}
      {status.dialog}
    </>
  );
}
