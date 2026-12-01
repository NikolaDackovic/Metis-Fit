import type { PlatformSystemDto } from '@grit/validation';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/Badge';
import { Card, CardHeader, ErrorState, PageHeader, Skeleton } from '@/components/ui/States';
import { api } from '@/lib/api';
import { useFormat } from '@/lib/format';
import { ClientErrorsList } from '../clubs/ClientErrorsList';

/** Debug: server version, background jobs, database size, emails that failed, app crashes. */
export function SystemPage() {
  const { t } = useTranslation();
  const f = useFormat();
  const q = useQuery({
    queryKey: ['platform', 'system'],
    queryFn: () => api.get<PlatformSystemDto>('/platform/system'),
    refetchInterval: 60_000,
  });
  return (
    <>
      <PageHeader title={t('admin.pf.system_title')} subtitle={t('admin.pf.system_subtitle')} />
      {q.isPending ? (
        <Skeleton className="h-40" />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => void q.refetch()} />
      ) : (
        <>
          <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              [t('admin.pf.version'), q.data.version ?? 'dev'],
              [t('admin.pf.started'), f.dateTime(q.data.startedAt)],
              [t('admin.pf.db_size'), `${q.data.dbSizeMb} MB`],
              [
                t('admin.pf.last_job'),
                q.data.lastNotificationAt ? f.dateTime(q.data.lastNotificationAt) : '-',
              ],
            ].map(([label, value]) => (
              <div key={label} className="rounded-lg border border-border-subtle bg-bg-surface p-4">
                <p className="tabular truncate font-semibold">{value}</p>
                <p className="text-xs text-text-secondary">{label}</p>
              </div>
            ))}
          </div>
          <Card className="mb-4">
            <CardHeader
              title={t('admin.pf.emails_title')}
              action={
                <Badge tone={q.data.emailReady ? 'success' : 'warning'}>
                  {t(q.data.emailReady ? 'admin.pf.email_on' : 'admin.pf.email_off')}
                </Badge>
              }
            />
            {q.data.emailProblems.length === 0 ? (
              <p className="p-4 text-sm text-text-secondary">{t('admin.pf.no_email_problems')}</p>
            ) : (
              <ul className="divide-y divide-border-subtle">
                {q.data.emailProblems.map((e) => (
                  <li key={e.id} className="flex flex-wrap gap-x-3 gap-y-1 px-4 py-2 text-sm">
                    <span className="tabular text-xs text-text-muted">{f.dateTime(e.at)}</span>
                    <span className="font-semibold">{e.gym}</span>
                    <span className="text-xs text-text-secondary">
                      {t(`admin.email.kind.${e.kind}`)} · {t(`admin.email.status.${e.status}`)}
                    </span>
                    {e.error && (
                      <span className="w-full break-all font-mono text-xs text-status-danger">
                        {e.error}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </>
      )}
      <h2 className="mb-2 text-sm font-semibold tracking-wider text-text-secondary uppercase">
        {t('admin.pf.client_errors')}
      </h2>
      <ClientErrorsList />
    </>
  );
}
