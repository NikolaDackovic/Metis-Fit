import type { TabsOverviewDto } from '@grit/validation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Coffee, PackageCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Button } from '@/components/ui/Button';
import {
  Card,
  CardHeader,
  EmptyState,
  ErrorState,
  PageHeader,
  Skeleton,
} from '@/components/ui/States';
import { toast } from '@/components/ui/Toast';
import { api, ApiError } from '@/lib/api';
import { useFormat } from '@/lib/format';

/** Who has what and who owes: everything lent out now, and unpaid café orders per member. */
export function LoansPage() {
  const { t } = useTranslation();
  const f = useFormat();
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ['loans'],
    queryFn: () => api.get<TabsOverviewDto>('/admin/loans'),
    refetchInterval: 30_000,
  });
  const giveBack = useMutation({
    mutationFn: (id: string) => api.post(`/admin/loans/${id}/return`),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['loans'] }),
    onError: (e) => toast.error(t(e instanceof ApiError ? e.message : 'errors.internal')),
  });

  return (
    <>
      <PageHeader title={t('admin.loans.page_title')} subtitle={t('admin.loans.page_subtitle')} />
      {q.isPending ? (
        <Skeleton className="h-60" />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => void q.refetch()} />
      ) : (
        <div className="grid gap-5 xl:grid-cols-2">
          <Card>
            <CardHeader title={t('admin.loans.out_now', { count: q.data.loans.length })} />
            {q.data.loans.length === 0 ? (
              <EmptyState icon={PackageCheck} title={t('admin.loans.none_out')} />
            ) : (
              <ul className="divide-y divide-border-subtle">
                {q.data.loans.map((l) => (
                  <li key={l.id} className="flex flex-wrap items-center gap-3 px-5 py-3 text-sm">
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold">
                        {l.item} ·{' '}
                        <Link to={`/members/${l.memberId}`} className="hover:text-accent-400">
                          {l.memberName}
                        </Link>
                      </p>
                      <p className="text-xs text-text-secondary">
                        {l.memberNumber} · {f.dateTime(l.lentAt)}
                        {l.lentByName ? ` · ${l.lentByName}` : ''}
                        {l.note ? ` · ${l.note}` : ''}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="secondary"
                      loading={giveBack.isPending && giveBack.variables === l.id}
                      onClick={() => giveBack.mutate(l.id)}
                    >
                      {t('admin.loans.returned')}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card>
            <CardHeader title={t('admin.loans.debts', { count: q.data.debts.length })} />
            {q.data.debts.length === 0 ? (
              <EmptyState icon={Coffee} title={t('admin.loans.none_owed')} />
            ) : (
              <ul className="divide-y divide-border-subtle">
                {q.data.debts.map((d) => (
                  <li
                    key={d.memberId}
                    className="flex flex-wrap items-center gap-3 px-5 py-3 text-sm"
                  >
                    <div className="min-w-0 flex-1">
                      <Link
                        to={`/members/${d.memberId}`}
                        className="font-semibold hover:text-accent-400"
                      >
                        {d.memberName}
                      </Link>
                      <p className="text-xs text-text-secondary">
                        {d.memberNumber} · {t('admin.loans.orders', { count: d.orders })}
                      </p>
                    </div>
                    <span className="tabular font-semibold text-status-warning">
                      {f.money(d.total, d.currency)}
                    </span>
                    {/* Charged on the member's card (Tab: cash or card), one tap away. */}
                    <Link
                      to={'/members/' + d.memberId}
                      className="rounded-md bg-accent-500 px-3 py-1.5 text-xs font-semibold text-on-accent hover:bg-accent-400"
                    >
                      {t('admin.loans.charge')}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}
    </>
  );
}
