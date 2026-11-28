import type { MemberTabDto } from '@grit/validation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Coffee, PackageCheck, Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Field';
import { Card, CardHeader } from '@/components/ui/States';
import { toast } from '@/components/ui/Toast';
import { api, ApiError } from '@/lib/api';
import { useFormat } from '@/lib/format';

/** Things a desk lends most often: one tap each. */
const QUICK = ['towel', 'lock', 'key', 'gloves', 'belt'] as const;

/**
 * The member's open tab at the desk: what they have borrowed (mark returned) and café orders not
 * paid yet (charge here). Lending something new is one tap on a common item, or type anything.
 */
export function MemberTabCard({ memberId }: { memberId: string }) {
  const { t } = useTranslation();
  const f = useFormat();
  const qc = useQueryClient();
  const key = ['member', memberId, 'tab'];
  const [item, setItem] = useState('');
  const q = useQuery({
    queryKey: key,
    queryFn: () => api.get<MemberTabDto>(`/admin/members/${memberId}/tab`),
  });
  const done = (d: MemberTabDto) => {
    qc.setQueryData(key, d);
    void qc.invalidateQueries({ queryKey: ['loans'] });
  };
  const fail = (e: unknown) =>
    toast.error(t(e instanceof ApiError ? e.message : 'errors.internal'));
  const lend = useMutation({
    mutationFn: (name: string) =>
      api.post<MemberTabDto>(`/admin/members/${memberId}/loans`, { item: name }),
    onSuccess: (d) => {
      setItem('');
      done(d);
      toast.success(t('admin.loans.lent'));
    },
    onError: fail,
  });
  const giveBack = useMutation({
    mutationFn: (id: string) => api.post<MemberTabDto>(`/admin/loans/${id}/return`),
    onSuccess: done,
    onError: fail,
  });
  const pay = useMutation({
    mutationFn: (v: { id: string; method: 'cash' | 'card' }) =>
      api.post(`/admin/cafe/orders/${v.id}/pay`, { method: v.method }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: key });
      void qc.invalidateQueries({ queryKey: ['loans'] });
      toast.success(t('admin.loans.paid'));
    },
    onError: fail,
  });
  const d = q.data;
  const open = d?.loans.filter((l) => !l.returnedAt) ?? [];

  return (
    <Card>
      <CardHeader
        title={t('admin.loans.title')}
        action={
          d && d.unpaidTotal > 0 ? (
            <span className="text-sm font-semibold text-status-warning">
              {t('admin.loans.owes', { amount: f.money(d.unpaidTotal, d.currency) })}
            </span>
          ) : undefined
        }
      />
      <div className="flex flex-col gap-4 p-4 text-sm">
        {!d ? (
          <p className="text-text-secondary">…</p>
        ) : (
          <>
            {open.length === 0 && d.unpaidOrders.length === 0 && (
              <p className="text-text-secondary">{t('admin.loans.nothing')}</p>
            )}
            {open.map((l) => (
              <div key={l.id} className="flex flex-wrap items-center gap-3">
                <PackageCheck className="size-4 shrink-0 text-accent-400" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{l.item}</p>
                  <p className="text-xs text-text-secondary">
                    {f.dateTime(l.lentAt)}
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
              </div>
            ))}
            {d.unpaidOrders.map((o) => (
              <div key={o.id} className="flex flex-wrap items-center gap-3">
                <Coffee className="size-4 shrink-0 text-status-warning" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">
                    #{o.number} · {f.money(o.total, o.currency)}
                  </p>
                  <p className="truncate text-xs text-text-secondary">
                    {f.dateTime(o.createdAt)} · {o.items}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    loading={pay.isPending && pay.variables?.id === o.id}
                    onClick={() => pay.mutate({ id: o.id, method: 'cash' })}
                  >
                    {t('admin.loans.pay_cash')}
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => pay.mutate({ id: o.id, method: 'card' })}
                  >
                    {t('admin.loans.pay_card')}
                  </Button>
                </div>
              </div>
            ))}
          </>
        )}

        <div className="flex flex-col gap-2 border-t border-border-subtle pt-3">
          <p className="text-xs font-semibold tracking-wider text-text-secondary uppercase">
            {t('admin.loans.lend')}
          </p>
          <div className="flex flex-wrap gap-2">
            {QUICK.map((k) => (
              <Button
                key={k}
                size="sm"
                variant="secondary"
                disabled={lend.isPending}
                onClick={() => lend.mutate(t(`admin.loans.quick.${k}`))}
              >
                {t(`admin.loans.quick.${k}`)}
              </Button>
            ))}
          </div>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (item.trim()) lend.mutate(item.trim());
            }}
          >
            <Input
              value={item}
              onChange={(e) => setItem(e.target.value)}
              maxLength={60}
              placeholder={t('admin.loans.other')}
              aria-label={t('admin.loans.other')}
              className="min-w-0 flex-1"
            />
            <Button
              type="submit"
              size="md"
              className="shrink-0 whitespace-nowrap"
              disabled={!item.trim()}
              loading={lend.isPending}
            >
              <Plus className="size-4" aria-hidden />
              {t('admin.loans.lend_button')}
            </Button>
          </form>
        </div>
      </div>
    </Card>
  );
}
