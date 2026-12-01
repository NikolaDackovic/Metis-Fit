import type { PlatformPaymentDto } from '@grit/validation';
import { useQuery } from '@tanstack/react-query';
import { Download, Receipt } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Field';
import { Card, EmptyState, ErrorState, PageHeader, TableSkeleton } from '@/components/ui/States';
import { Table, Td, Th } from '@/components/ui/Table';
import { api } from '@/lib/api';
import { useFormat } from '@/lib/format';
import { downloadCsv, today } from './shared';

const firstOfYear = () => `${today().slice(0, 4)}-01-01`;

/** Payments from gyms to the platform, with totals and an Excel export. */
export function PaymentsPage() {
  const { t } = useTranslation();
  const f = useFormat();
  const [from, setFrom] = useState(firstOfYear());
  const [to, setTo] = useState(today());
  const q = useQuery({
    queryKey: ['platform', 'payments', from, to],
    queryFn: () => api.get<PlatformPaymentDto[]>('/platform/payments', { from, to }),
  });
  const valid = (q.data ?? []).filter((p) => !p.voidedAt);
  const total = valid.reduce((s, p) => s + (p.currency === 'RSD' ? p.amount : 0), 0);

  const exportCsv = () =>
    downloadCsv(`metis-uplate-${from}-${to}.csv`, [
      [
        t('admin.pf.paid_on'),
        t('admin.pf.col_gym'),
        t('admin.pf.amount_rsd'),
        t('admin.pf.months'),
        t('admin.pf.period_from'),
        t('admin.pf.period_to'),
        t('admin.fields.note'),
        t('admin.pf.voided'),
      ],
      ...(q.data ?? []).map((p) => [
        p.paidOn,
        p.clubName,
        p.amount / 100,
        p.months,
        p.periodFrom,
        p.periodTo,
        p.note,
        p.voidReason,
      ]),
    ]);

  return (
    <>
      <PageHeader
        title={t('admin.pf.payments_title')}
        subtitle={t('admin.pf.payments_subtitle')}
        actions={
          <Button
            variant="secondary"
            icon={<Download className="size-4" aria-hidden />}
            onClick={exportCsv}
            disabled={!q.data?.length}
          >
            {t('admin.pf.export')}
          </Button>
        }
      />
      <div className="mb-3 flex flex-wrap items-end gap-3">
        <Field label={t('admin.pf.from')}>
          {(p) => (
            <Input {...p} type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          )}
        </Field>
        <Field label={t('admin.pf.to')}>
          {(p) => <Input {...p} type="date" value={to} onChange={(e) => setTo(e.target.value)} />}
        </Field>
        <p className="pb-2 text-sm text-text-secondary">
          {t('admin.pf.total')}:{' '}
          <span className="tabular font-semibold text-text-primary">{f.money(total)}</span> ·{' '}
          {t('admin.pf.count', { count: valid.length })}
        </p>
      </div>
      <Card>
        {q.isPending ? (
          <TableSkeleton />
        ) : q.isError ? (
          <ErrorState error={q.error} onRetry={() => void q.refetch()} />
        ) : !q.data.length ? (
          <EmptyState
            icon={Receipt}
            title={t('admin.pf.no_payments')}
            description={t('admin.pf.no_payments_hint')}
          />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>{t('admin.pf.paid_on')}</Th>
                <Th>{t('admin.pf.col_gym')}</Th>
                <Th className="text-end">{t('admin.pf.amount_rsd')}</Th>
                <Th>{t('admin.pf.period_title')}</Th>
                <Th>{t('admin.fields.note')}</Th>
              </tr>
            </thead>
            <tbody>
              {q.data.map((p) => (
                <tr key={p.id} className={p.voidedAt ? 'opacity-50' : undefined}>
                  <Td className="tabular">{f.date(p.paidOn)}</Td>
                  <Td>
                    <Link
                      to={`/platform/gyms/${p.clubId}`}
                      className="font-semibold hover:text-accent-400"
                    >
                      {p.clubName}
                    </Link>
                  </Td>
                  <Td
                    className={
                      p.voidedAt
                        ? 'tabular text-end line-through'
                        : 'tabular text-end font-semibold'
                    }
                  >
                    {f.money(p.amount, p.currency)}
                  </Td>
                  <Td className="text-xs text-text-secondary">
                    {p.periodFrom && p.periodTo
                      ? `${f.date(p.periodFrom)} - ${f.date(p.periodTo)}`
                      : '-'}
                  </Td>
                  <Td className="text-xs text-text-secondary">
                    {p.voidedAt ? `${t('admin.pf.voided')}: ${p.voidReason}` : (p.note ?? '')}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </>
  );
}
