import { Navigate } from 'react-router';
import { useCan, useMe } from '@/lib/me';

const PLATFORM_SEEN = 'metis.platform.landed';

/** Where "/" goes: the platform owner lands on the platform once per session, staff on their work. */
export function HomeRedirect() {
  const can = useCan();
  const { data: me } = useMe();
  if (me?.isPlatformAdmin) {
    let first = true;
    try {
      first = !sessionStorage.getItem(PLATFORM_SEEN);
      sessionStorage.setItem(PLATFORM_SEEN, '1');
    } catch {
      /* storage blocked: always the platform first */
    }
    if (first || me.permissions.length === 0) return <Navigate to="/platform" replace />;
  }
  const to = can('reports.read')
    ? '/dashboard'
    : can('attendance.checkin')
      ? '/reception'
      : '/members';
  return <Navigate to={to} replace />;
}
