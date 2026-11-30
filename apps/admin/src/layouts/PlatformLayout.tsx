import { Suspense } from 'react';
import { ArrowLeft, Globe } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, Outlet } from 'react-router';
import { Skeleton } from '@/components/ui/States';
import { useMe } from '@/lib/me';
import { BrandMark } from './BrandMark';

/**
 * Metis Fit platform (all gyms): its own screen with its own header, outside any gym's admin, so
 * nobody confuses it with managing one gym. Only the platform owner gets in.
 */
export function PlatformLayout() {
  const { t } = useTranslation();
  const me = useMe();
  if (me.isPending) return <Skeleton className="m-6 h-40" />;
  if (!me.data?.isPlatformAdmin) return <Navigate to="/" replace />;
  return (
    <div className="min-h-dvh bg-bg-base">
      <header className="sticky top-0 z-30 border-b border-border-subtle bg-bg-base/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4 sm:px-6">
          <BrandMark className="h-6" />
          <span className="hidden items-center gap-1.5 rounded-full border border-accent-500/50 px-2.5 py-0.5 text-xs font-semibold text-accent-400 sm:inline-flex">
            <Globe className="size-3.5" aria-hidden />
            {t('admin.nav.group.platform')}
          </span>
          <Link
            to="/"
            className="ms-auto inline-flex h-9 items-center gap-1.5 rounded-sm border border-border-strong px-3 text-sm font-semibold hover:bg-bg-surface2"
          >
            <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden />
            <span className="hidden sm:inline">{t('admin.platform.back')}</span>
            <span className="sm:hidden">{t('admin.platform.back_short')}</span>
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        <Suspense fallback={<Skeleton className="h-96" />}>
          <Outlet />
        </Suspense>
      </main>
    </div>
  );
}
