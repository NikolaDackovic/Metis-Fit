import { useQuery } from '@tanstack/react-query';
import { Bug } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/Badge';
import { Card, EmptyState, ErrorState, Skeleton } from '@/components/ui/States';
import { api } from '@/lib/api';
import { useFormat } from '@/lib/format';

interface ClientError {
  id: string;
  app: 'member' | 'admin';
  message: string;
  stack: string | null;
  path: string | null;
  userAgent: string | null;
  createdAt: string;
}

/** Crashes people hit in the member app or the admin (last 30 days), newest first. */
export function ClientErrorsList() {
  const { t } = useTranslation();
  const f = useFormat();
  const q = useQuery({
    queryKey: ['platform', 'client-errors'],
    queryFn: () => api.get<ClientError[]>('/platform/client-errors'),
  });
  if (q.isPending) return <Skeleton className="h-60" />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  if (q.data.length === 0)
    return (
      <Card>
        <EmptyState icon={Bug} title={t('admin.platform.errors_empty')} />
      </Card>
    );
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-text-secondary">{t('admin.platform.errors_hint')}</p>
      {q.data.map((e) => (
        <Card key={e.id} className="flex min-w-0 flex-col gap-2 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={e.app === 'admin' ? 'warning' : 'danger'}>
              {t(`admin.platform.errors_app.${e.app}`)}
            </Badge>
            <span className="text-xs text-text-secondary">{f.dateTime(e.createdAt)}</span>
            {e.path && <span className="break-all font-mono text-xs">{e.path}</span>}
          </div>
          <p className="break-words font-medium">{e.message}</p>
          {e.stack && (
            <details>
              <summary className="cursor-pointer text-xs text-text-secondary">
                {t('admin.platform.errors_details')}
              </summary>
              <pre className="mt-2 max-h-60 overflow-auto whitespace-pre-wrap break-all rounded bg-bg-base p-2 text-[11px]">
                {e.stack}
                {e.userAgent ? `\n\n${e.userAgent}` : ''}
              </pre>
            </details>
          )}
        </Card>
      ))}
    </div>
  );
}
