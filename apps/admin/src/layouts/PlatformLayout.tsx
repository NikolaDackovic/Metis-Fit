import { Suspense } from 'react';
import { Building2, Globe, LayoutDashboard, LogOut, Receipt, Server, Store } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, NavLink, Outlet } from 'react-router';
import { cn } from '@/components/ui/cn';
import { Skeleton } from '@/components/ui/States';
import { signOut } from '@/lib/auth';
import { useMe } from '@/lib/me';
import { BrandMark } from './BrandMark';

const NAV = [
  { to: '/platform', end: true, icon: LayoutDashboard, key: 'overview' },
  { to: '/platform/gyms', end: false, icon: Building2, key: 'gyms' },
  { to: '/platform/payments', end: false, icon: Receipt, key: 'payments' },
  { to: '/platform/system', end: false, icon: Server, key: 'system' },
] as const;

/**
 * Metis Fit platform (the owner of the platform, all gyms): its own screen with its own menu,
 * separate from any gym's admin and from the member app. Only the platform owner gets in, and
 * the API asks for a second factor (authenticator code) on every platform call.
 */
export function PlatformLayout() {
  const { t } = useTranslation();
  const me = useMe();
  if (me.isPending) return <Skeleton className="m-6 h-40" />;
  if (!me.data?.isPlatformAdmin) return <Navigate to="/" replace />;
  return (
    <div className="min-h-dvh bg-bg-base">
      <header className="sticky top-0 z-30 border-b border-border-subtle bg-bg-base/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-7xl items-center gap-3 px-4 sm:px-6">
          <BrandMark className="h-6" />
          <span className="hidden items-center gap-1.5 rounded-full border border-accent-500/50 px-2.5 py-0.5 text-xs font-semibold text-accent-400 sm:inline-flex">
            <Globe className="size-3.5" aria-hidden />
            {t('admin.pf.badge')}
          </span>
          <div className="ms-auto flex items-center gap-2">
            {me.data.permissions.length > 0 && (
              <Link
                to="/dashboard"
                className="inline-flex h-9 items-center gap-1.5 rounded-sm border border-border-strong px-3 text-sm font-semibold hover:bg-bg-surface2"
              >
                <Store className="size-4" aria-hidden />
                <span className="hidden sm:inline">{t('admin.pf.open_gym')}</span>
              </Link>
            )}
            <button
              type="button"
              onClick={() => void signOut()}
              aria-label={t('admin.nav.sign_out')}
              className="inline-flex size-9 items-center justify-center rounded-sm text-text-secondary hover:bg-bg-surface2 hover:text-text-primary"
            >
              <LogOut className="size-4" aria-hidden />
            </button>
          </div>
        </div>
        <nav
          aria-label={t('admin.pf.badge')}
          className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-2 sm:px-4"
        >
          {NAV.map(({ to, end, icon: Icon, key }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                cn(
                  'inline-flex shrink-0 items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-semibold whitespace-nowrap',
                  isActive
                    ? 'border-accent-500 text-text-primary'
                    : 'border-transparent text-text-secondary hover:text-text-primary',
                )
              }
            >
              <Icon className="size-4" aria-hidden />
              {t(`admin.pf.nav.${key}`)}
            </NavLink>
          ))}
        </nav>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        <Suspense fallback={<Skeleton className="h-96" />}>
          <Outlet />
        </Suspense>
      </main>
    </div>
  );
}
