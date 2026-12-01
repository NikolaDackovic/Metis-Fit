import type { PlatformGymDetailDto, UpdatePlatformAccountBody } from '@grit/validation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, CheckCircle2, PauseCircle, PlayCircle, Receipt, Undo2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';
import { Badge } from '@/components/ui/Badge';
import { Button, IconButton } from '@/components/ui/Button';
import { Field, Input, Textarea } from '@/components/ui/Field';
import { ReasonDialog } from '@/components/ui/ReasonDialog';
import { Card, CardHeader, ErrorState, PageHeader, Skeleton } from '@/components/ui/States';
import { toast } from '@/components/ui/Toast';
import { api, ApiError } from '@/lib/api';
import { useFormat } from '@/lib/format';
import { BillingBadge, parseRsd, RecordPaymentModal, useDaysText, useGymStatus } from './shared';

type Form = Omit<UpdatePlatformAccountBody, 'monthlyPrice'> & { price: string };

const toForm = (g: PlatformGymDetailDto): Form => ({
  plan: g.plan,
  price: g.monthlyPrice ? String(g.monthlyPrice / 100) : '',
  trialUntil: g.trialUntil,
  paidUntil: g.paidUntil,
  legalName: g.legalName,
  pib: g.pib,
  mb: g.mb,
  billingAddress: g.billingAddress,
  contactName: g.contactName,
  contactPhone: g.contactPhone,
  contactEmail: g.contactEmail,
  note: g.note,
});

/** One gym for the platform owner: subscription, billing data, private note, payments. */
export function GymPage() {
  const { id = '' } = useParams();
  const { t } = useTranslation();
  const f = useFormat();
  const days = useDaysText();
  const qc = useQueryClient();
  const status = useGymStatus();
  const [paying, setPaying] = useState(false);
  const [voiding, setVoiding] = useState<string | null>(null);
  const q = useQuery({
    queryKey: ['platform', 'gym', id],
    queryFn: () => api.get<PlatformGymDetailDto>(`/platform/gyms/${id}`),
  });
  const [form, setForm] = useState<Form | null>(null);
  useEffect(() => {
    if (q.data) setForm(toForm(q.data));
  }, [q.data]);

  const save = useMutation({
    mutationFn: (v: Form) => {
      const { price, ...rest } = v;
      return api.put(`/platform/gyms/${id}/account`, {
        ...rest,
        monthlyPrice: price.trim() ? (parseRsd(price) ?? 0) : 0,
        trialUntil: rest.trialUntil || null,
        paidUntil: rest.paidUntil || null,
      });
    },
    onSuccess: () => {
      toast.success(t('admin.pf.saved'));
      void qc.invalidateQueries({ queryKey: ['platform'] });
    },
  });
  const voidPay = useMutation({
    mutationFn: ({ pid, reason }: { pid: string; reason: string }) =>
      api.post(`/platform/payments/${pid}/void`, { reason }),
    onSuccess: () => {
      toast.success(t('admin.pf.voided'));
      setVoiding(null);
      void qc.invalidateQueries({ queryKey: ['platform'] });
    },
  });

  if (q.isPending || !form) return <Skeleton className="h-96" />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  const g = q.data;
  const err = save.error instanceof ApiError ? save.error : null;
  const fieldErr = (path: string) => {
    const m = err?.details?.find((d) => d.path === path)?.message;
    return m ? t(m) : undefined;
  };
  const text = (k: keyof Form, label: string, opts: { type?: string; max?: number } = {}) => (
    <Field label={label} error={fieldErr(k)}>
      {(p) => (
        <Input
          {...p}
          type={opts.type}
          maxLength={opts.max}
          value={(form[k] as string | null | undefined) ?? ''}
          onChange={(e) => setForm({ ...form, [k]: e.target.value })}
        />
      )}
    </Field>
  );

  return (
    <>
      <Link
        to="/platform/gyms"
        className="mb-3 inline-flex items-center gap-1.5 text-sm text-text-secondary hover:text-text-primary"
      >
        <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden />
        {t('admin.pf.nav.gyms')}
      </Link>
      <PageHeader
        title={g.name}
        subtitle={[g.city, g.address, g.slug].filter(Boolean).join(' · ')}
        actions={
          <>
            {g.billingStatus === 'pending' ? (
              <Button
                icon={<CheckCircle2 className="size-4" />}
                onClick={() => status.approve(g.id)}
              >
                {t('admin.pf.approve')}
              </Button>
            ) : (
              <Button icon={<Receipt className="size-4" />} onClick={() => setPaying(true)}>
                {t('admin.pf.record_payment')}
              </Button>
            )}
            {g.billingStatus === 'suspended' ? (
              <Button
                variant="secondary"
                icon={<PlayCircle className="size-4" />}
                onClick={() => status.reactivate(g.id)}
              >
                {t('admin.pf.reactivate')}
              </Button>
            ) : (
              !g.isDefault && (
                <Button
                  variant="danger"
                  icon={<PauseCircle className="size-4" />}
                  onClick={() => status.suspend(g)}
                >
                  {t('admin.pf.suspend')}
                </Button>
              )
            )}
          </>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-lg border border-border-subtle bg-bg-surface p-4">
          <BillingBadge status={g.billingStatus} />
          <p className="mt-2 text-sm font-semibold">
            {g.activeUntil ? f.date(g.activeUntil) : g.isDefault ? t('admin.pf.no_end') : '-'}
          </p>
          <p className="text-xs text-text-secondary">{days(g.daysLeft)}</p>
          {g.suspendedReason && (
            <p className="mt-1 text-xs text-status-danger">{g.suspendedReason}</p>
          )}
        </div>
        <div className="rounded-lg border border-border-subtle bg-bg-surface p-4">
          <p className="tabular text-2xl font-bold">{g.members}</p>
          <p className="text-xs text-text-secondary">
            {t('admin.pf.col_members')} · {t('admin.pf.with_app', { count: g.appUsers })}
          </p>
        </div>
        <div className="rounded-lg border border-border-subtle bg-bg-surface p-4">
          <p className="tabular text-2xl font-bold">{g.visits30}</p>
          <p className="text-xs text-text-secondary">
            {t('admin.pf.col_visits')} · {t('admin.pf.today')}: {g.visitsToday}
          </p>
        </div>
        <div className="rounded-lg border border-border-subtle bg-bg-surface p-4">
          <p className="tabular text-2xl font-bold">{g.staff}</p>
          <p className="text-xs text-text-secondary">
            {t('admin.pf.staff')} · {t('admin.pf.trainers', { count: g.trainers })}
          </p>
        </div>
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate(form);
          }}
        >
          <Card>
            <CardHeader title={t('admin.pf.subscription')} />
            <div className="grid gap-3 p-4 sm:grid-cols-2">
              {text('plan', t('admin.pf.col_plan'), { max: 40 })}
              <Field label={t('admin.pf.price_rsd')} error={fieldErr('monthlyPrice')}>
                {(p) => (
                  <Input
                    {...p}
                    inputMode="decimal"
                    value={form.price}
                    placeholder="5900"
                    onChange={(e) => setForm({ ...form, price: e.target.value })}
                  />
                )}
              </Field>
              {text('trialUntil', t('admin.pf.trial_until'), { type: 'date' })}
              {text('paidUntil', t('admin.pf.paid_until'), { type: 'date' })}
            </div>
            <CardHeader title={t('admin.pf.billing')} />
            <div className="grid gap-3 p-4 sm:grid-cols-2">
              {text('legalName', t('admin.pf.legal_name'), { max: 160 })}
              {text('billingAddress', t('admin.pf.billing_address'), { max: 200 })}
              {text('pib', t('admin.pf.pib'), { max: 9 })}
              {text('mb', t('admin.pf.mb'), { max: 8 })}
              {text('contactName', t('admin.pf.contact_name'), { max: 120 })}
              {text('contactPhone', t('admin.pf.contact_phone'), { max: 30 })}
              {text('contactEmail', t('admin.pf.contact_email'), { type: 'email', max: 160 })}
            </div>
            <div className="p-4 pt-0">
              <Field label={t('admin.pf.note')} hint={t('admin.pf.note_hint')}>
                {(p) => (
                  <Textarea
                    {...p}
                    rows={3}
                    maxLength={2000}
                    value={form.note ?? ''}
                    onChange={(e) => setForm({ ...form, note: e.target.value })}
                  />
                )}
              </Field>
            </div>
            <div className="flex flex-wrap items-center gap-3 border-t border-border-subtle p-4">
              <Button type="submit" loading={save.isPending}>
                {t('common.save')}
              </Button>
              {err && !err.details?.length && (
                <p role="alert" className="text-sm text-status-danger">
                  {t(err.message)}
                </p>
              )}
            </div>
          </Card>
        </form>

        <Card>
          <CardHeader title={t('admin.pf.payments_of_gym')} />
          {g.payments.length === 0 ? (
            <p className="p-4 text-sm text-text-secondary">{t('admin.pf.no_payments')}</p>
          ) : (
            <ul className="divide-y divide-border-subtle">
              {g.payments.map((p) => (
                <li key={p.id} className="flex items-start gap-3 px-4 py-3 text-sm">
                  <div className="min-w-0 flex-1">
                    <p
                      className={
                        p.voidedAt ? 'font-semibold line-through opacity-60' : 'font-semibold'
                      }
                    >
                      {f.money(p.amount, p.currency)}
                      <span className="ms-2 text-xs font-normal text-text-secondary">
                        {f.date(p.paidOn)}
                      </span>
                    </p>
                    {p.periodFrom && p.periodTo && (
                      <p className="text-xs text-text-secondary">
                        {t('admin.pf.period', {
                          from: f.date(p.periodFrom),
                          to: f.date(p.periodTo),
                        })}
                      </p>
                    )}
                    {p.note && <p className="text-xs text-text-secondary">{p.note}</p>}
                    {p.voidedAt && (
                      <Badge tone="neutral">
                        {t('admin.pf.voided')}: {p.voidReason}
                      </Badge>
                    )}
                  </div>
                  {!p.voidedAt && (
                    <IconButton label={t('admin.pf.void')} onClick={() => setVoiding(p.id)}>
                      <Undo2 className="size-4" aria-hidden />
                    </IconButton>
                  )}
                </li>
              ))}
            </ul>
          )}
          <div className="border-t border-border-subtle p-4 text-xs text-text-secondary">
            {t('admin.pf.owner')}: {[g.ownerName, g.ownerEmail].filter(Boolean).join(' · ') || '-'}
            <br />
            {t('admin.pf.registered')}: {f.dateTime(g.createdAt)}
          </div>
        </Card>
      </div>

      {paying && <RecordPaymentModal gym={g} onClose={() => setPaying(false)} />}
      <ReasonDialog
        open={Boolean(voiding)}
        title={t('admin.pf.void')}
        consequence={t('admin.pf.void_consequence')}
        confirmLabel={t('admin.pf.void')}
        onCancel={() => setVoiding(null)}
        onConfirm={(reason) => voiding && voidPay.mutate({ pid: voiding, reason })}
        loading={voidPay.isPending}
      />
      {status.dialog}
    </>
  );
}
