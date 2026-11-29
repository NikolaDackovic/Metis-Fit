import type { AccessResultDto, AttendanceRowDto, MemberDto } from '@grit/validation';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, XCircle } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { MemberAvatar } from '@/components/MemberAvatar';
import { cn } from '@/components/ui/cn';
import { api } from '@/lib/api';
import { clubToday, useFormat } from '@/lib/format';

/** What the big entry screen shows: one scan (desk, camera, or the member's own scan at the door). */
export interface Flash {
  key: string;
  granted: boolean;
  memberId: string | null;
  firstName: string;
  lastName: string;
  memberNumber: string | null;
  photoUrl?: string | null;
  reasonCode: string | null;
  planName?: string | null;
  selfScan?: boolean;
  /** Checked on this computer without the server (spare QR); sent when back online. */
  offline?: boolean;
  validUntil?: string | null;
}

const SHOW_MS = 4500;

export function flashFromResult(r: AccessResultDto): Flash {
  return {
    key: r.attemptId,
    granted: r.result === 'granted',
    memberId: r.member?.id ?? null,
    firstName: r.member?.firstName ?? '',
    lastName: r.member?.lastName ?? '',
    memberNumber: r.member?.memberNumber ?? null,
    photoUrl: r.member?.photoUrl ?? null,
    reasonCode: r.reasonCode,
    planName: r.membership?.planName ?? null,
  };
}

/**
 * Members who scan the door code with their own phone: the desk sees each new one in the big
 * entry screen too (checked every few seconds while the page is open).
 */
export function useSelfScanFlashes(onFlash: (f: Flash) => void) {
  const seen = useRef<Set<string> | null>(null);
  const today = clubToday();
  const q = useQuery({
    queryKey: ['checkin', 'self-scans', today],
    queryFn: () =>
      api.page<AttendanceRowDto[]>('/admin/attendance', { from: today, to: today, pageSize: 5 }),
    refetchInterval: 4000,
  });
  useEffect(() => {
    const items = q.data?.items;
    if (!items) return;
    if (!seen.current) {
      // First load: what happened before the page opened is not shown again.
      seen.current = new Set(items.map((a) => a.id));
      return;
    }
    const fresh = items.filter((a) => !seen.current!.has(a.id));
    for (const a of fresh) seen.current.add(a.id);
    const last = fresh.filter((a) => a.source === 'self_scan')[0];
    if (!last) return;
    const [firstName = '', ...rest] = (last.memberName ?? '').split(' ');
    onFlash({
      key: last.id,
      granted: last.result === 'granted',
      memberId: last.memberId,
      firstName,
      lastName: rest.join(' '),
      memberNumber: last.memberNumber,
      reasonCode: last.reasonCode,
      selfScan: true,
    });
  }, [q.data, onFlash]);
}

/**
 * The scan result over the whole screen for a few seconds: big photo, name and green/red, so the
 * desk can see from afar who is coming in and that it is really them. A tap or Esc closes it, and
 * the next scan replaces it at once.
 */
export function EntryFlash({ flash, onClose }: { flash: Flash | null; onClose: () => void }) {
  const { t } = useTranslation();
  const f = useFormat();
  // A scan from the member's own phone has no photo in it: load it.
  const photo = useQuery({
    queryKey: ['member', flash?.memberId, 'photo'],
    queryFn: () =>
      api.get<MemberDto & { photoUrl?: string | null }>(`/admin/members/${flash!.memberId}`),
    enabled: Boolean(flash?.memberId) && flash?.photoUrl === undefined,
    staleTime: 5 * 60_000,
  });
  useEffect(() => {
    if (!flash) return;
    const timer = setTimeout(onClose, SHOW_MS);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', esc);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', esc);
    };
  }, [flash, onClose]);
  if (!flash) return null;
  const photoUrl = flash.photoUrl !== undefined ? flash.photoUrl : photo.data?.photoUrl;
  const known = Boolean(flash.memberId);

  return (
    <div
      role="alertdialog"
      aria-live="assertive"
      aria-label={t(flash.granted ? 'admin.checkin.granted' : 'admin.checkin.denied')}
      onClick={onClose}
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
    >
      <div
        key={flash.key}
        className={cn(
          'w-full max-w-xl overflow-hidden rounded-2xl border-4 bg-bg-surface shadow-2xl',
          flash.granted ? 'border-status-success' : 'border-status-danger',
        )}
      >
        <div
          className={cn(
            'flex items-center justify-center gap-3 px-6 py-5 text-on-accent',
            flash.granted ? 'bg-status-success' : 'bg-status-danger',
          )}
        >
          {flash.granted ? (
            <CheckCircle2 className="size-10 shrink-0" aria-hidden />
          ) : (
            <XCircle className="size-10 shrink-0" aria-hidden />
          )}
          <p className="font-display text-2xl tracking-tight uppercase sm:text-3xl">
            {t(flash.granted ? 'admin.checkin.granted' : 'admin.checkin.denied')}
          </p>
        </div>
        <div className="flex flex-col items-center gap-4 px-6 py-7 text-center">
          {known ? (
            <>
              <MemberAvatar
                url={photoUrl}
                firstName={flash.firstName || '?'}
                lastName={flash.lastName}
                className="size-44 rounded-2xl text-5xl sm:size-56"
              />
              <div className="min-w-0">
                <p className="break-words text-3xl font-bold sm:text-4xl">
                  {flash.firstName} {flash.lastName}
                </p>
                {flash.memberNumber && (
                  <p className="tabular mt-1 text-text-secondary">{flash.memberNumber}</p>
                )}
              </div>
            </>
          ) : (
            <p className="text-2xl font-bold">{t('admin.checkin.unknown_member')}</p>
          )}
          {flash.planName && <p className="text-lg font-semibold">{flash.planName}</p>}
          {flash.reasonCode && flash.reasonCode !== 'OK' && (
            <p
              className={cn(
                'text-lg font-semibold',
                flash.granted ? 'text-text-primary' : 'text-status-danger',
              )}
            >
              {t(`admin.attendance.reasons.${flash.reasonCode}`, {
                defaultValue: flash.reasonCode,
              })}
            </p>
          )}
          {flash.offline && flash.validUntil && (
            <p className="text-sm text-text-secondary">
              {t('admin.reception.offline_valid_until', { date: f.date(flash.validUntil) })}
            </p>
          )}
          {flash.offline && flash.granted && (
            <p className="rounded-lg bg-status-warning/15 px-3 py-1.5 text-sm font-semibold text-status-warning">
              {t('admin.reception.offline_flash')}
            </p>
          )}
          {flash.selfScan && (
            <p className="text-xs text-text-secondary">{t('admin.checkin.self_scan')}</p>
          )}
        </div>
        {/* Time left before it closes by itself. */}
        <div className="h-1.5 bg-border-subtle">
          <div
            className={cn(
              'h-full origin-left',
              flash.granted ? 'bg-status-success' : 'bg-status-danger',
            )}
            style={{ animation: `entry-flash-countdown ${SHOW_MS}ms linear forwards` }}
          />
        </div>
        <p className="py-2 text-center text-xs text-text-muted">{t('admin.checkin.tap_close')}</p>
      </div>
      <style>
        {'@keyframes entry-flash-countdown{from{transform:scaleX(1)}to{transform:scaleX(0)}}'}
      </style>
    </div>
  );
}
